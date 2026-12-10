// Savings dashboard data layer.
// Everything here is read from the SavingsGroup contract (view calls + events),
// so it is always in sync with the chain. If the team later indexes events in
// the backend, only this file needs to change.
import {
  CONTRACT_ADDRESS,
  getReadOnlyContract,
  getReadProvider,
} from "./contract";

export class SavingsDataError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const sameAddress = (a, b) => a.toLowerCase() === b.toLowerCase();

// Throws a SavingsDataError if the node is down or the contract is missing.
async function assertChainReady() {
  const provider = getReadProvider();

  try {
    await provider.getBlockNumber();
  } catch {
    throw new SavingsDataError(
      "NODE_DOWN",
      "Can't reach the local blockchain. Start it with `npx hardhat node` in the blockchain folder."
    );
  }

  const code = await provider.getCode(CONTRACT_ADDRESS);
  if (code === "0x") {
    throw new SavingsDataError(
      "NO_CONTRACT",
      "The SavingsGroup contract isn't deployed at the configured address. If you restarted the Hardhat node, deploy the contract again."
    );
  }
}

// Block timestamps keyed by block hash (survives node restarts safely).
const timestampCache = new Map();

async function getTimestamps(events) {
  const provider = getReadProvider();
  const missing = [
    ...new Set(
      events.map((e) => e.blockHash).filter((h) => !timestampCache.has(h))
    ),
  ];

  await Promise.all(
    missing.map(async (hash) => {
      const block = await provider.getBlock(hash);
      timestampCache.set(hash, block ? block.timestamp * 1000 : null);
    })
  );
}

const timeOf = (event) => timestampCache.get(event.blockHash) ?? null;

// Chronological order within the chain.
const byChainOrder = (a, b) =>
  a.blockNumber - b.blockNumber || a.index - b.index;

function sumAmounts(items) {
  return items.reduce((total, item) => total + item.amount, 0n);
}

// Percentage (0-100, two decimals) of part / whole for bigints.
function percent(part, whole) {
  if (whole === 0n) return 0;
  return Number((part * 10000n) / whole) / 100;
}

async function buildGroup(contract, groupId, events, me) {
  const [details, members] = await Promise.all([
    contract.getGroupDetails(groupId),
    contract.getGroupMembers(groupId),
  ]);

  const inGroup = (e) => e.args.groupId === groupId;
  const createdEvent = events.created.find(inGroup);

  const contributions = events.contributed
    .filter(inGroup)
    .sort(byChainOrder)
    .map((e) => ({
      member: e.args.member,
      amount: e.args.amount,
      timestamp: timeOf(e),
      txHash: e.transactionHash,
      isMe: sameAddress(e.args.member, me),
    }));

  const totalContributed = sumAmounts(contributions);
  const memberCount = Number(details.memberCount);
  const neededApprovals = Math.floor(memberCount / 2) + 1;

  const memberBreakdown = members
    .map((address) => {
      const total = sumAmounts(
        contributions.filter((c) => sameAddress(c.member, address))
      );
      return {
        address,
        total,
        share: percent(total, totalContributed),
        isMe: sameAddress(address, me),
        isCreator: sameAddress(address, details.creator),
      };
    })
    .sort((a, b) => (b.total > a.total ? 1 : b.total < a.total ? -1 : 0));

  const groupApprovals = events.approved.filter(inGroup);
  const groupExecutions = events.executed.filter(inGroup);

  const withdrawals = events.requested
    .filter(inGroup)
    .sort(byChainOrder)
    .map((e) => {
      const requestId = e.args.requestId;
      const approvals = groupApprovals.filter(
        (a) => a.args.requestId === requestId
      );
      const execution = groupExecutions.find(
        (x) => x.args.requestId === requestId
      );
      const approvedByMe = approvals.some((a) =>
        sameAddress(a.args.approver, me)
      );

      let status = "pending";
      if (execution) status = "executed";
      else if (approvals.length >= neededApprovals) status = "ready";

      return {
        requestId,
        requester: e.args.requester,
        recipient: e.args.recipient,
        amount: e.args.amount,
        requestedAt: timeOf(e),
        executedAt: execution ? timeOf(execution) : null,
        approvals: approvals.length,
        neededApprovals,
        approvedByMe,
        status,
      };
    })
    .reverse(); // newest first

  // Running balance: contributions in, executed withdrawals out.
  const movements = [
    ...events.contributed
      .filter(inGroup)
      .map((e) => ({ event: e, delta: e.args.amount })),
    ...groupExecutions.map((e) => ({ event: e, delta: -e.args.amount })),
  ].sort((a, b) => byChainOrder(a.event, b.event));

  let running = 0n;
  const balanceHistory = [];
  if (createdEvent) {
    balanceHistory.push({ timestamp: timeOf(createdEvent), balance: 0n });
  }
  for (const { event, delta } of movements) {
    running += delta;
    balanceHistory.push({ timestamp: timeOf(event), balance: running });
  }

  const myContributed = sumAmounts(contributions.filter((c) => c.isMe));

  return {
    id: groupId,
    name: details.name,
    creator: details.creator,
    createdAt: createdEvent ? timeOf(createdEvent) : null,
    totalSavings: details.totalSavings,
    totalContributed,
    memberCount,
    neededApprovals,
    members: memberBreakdown,
    contributions: [...contributions].reverse(), // newest first
    withdrawals,
    balanceHistory,
    myContributed,
    myShare: percent(myContributed, totalContributed),
    awaitingMyVote: withdrawals.filter(
      (w) => w.status === "pending" && !w.approvedByMe
    ).length,
  };
}

// Loads every savings group the given address belongs to, plus totals.
export async function loadSavingsDashboard(myAddress) {
  await assertChainReady();

  const contract = getReadOnlyContract();
  const f = contract.filters;

  const [created, joined, contributed, requested, approved, executed] =
    await Promise.all([
      contract.queryFilter(f.GroupCreated(), 0),
      contract.queryFilter(f.MemberJoined(), 0),
      contract.queryFilter(f.ContributionMade(), 0),
      contract.queryFilter(f.WithdrawalRequested(), 0),
      contract.queryFilter(f.WithdrawalApproved(), 0),
      contract.queryFilter(f.WithdrawalExecuted(), 0),
    ]);

  const events = { created, joined, contributed, requested, approved, executed };

  const myGroupIds = [
    ...new Set([
      ...created
        .filter((e) => sameAddress(e.args.creator, myAddress))
        .map((e) => e.args.groupId),
      ...joined
        .filter((e) => sameAddress(e.args.member, myAddress))
        .map((e) => e.args.groupId),
    ]),
  ].sort((a, b) => (a < b ? -1 : 1));

  const relevant = Object.values(events)
    .flat()
    .filter((e) => myGroupIds.includes(e.args.groupId));
  await getTimestamps(relevant);

  const groups = await Promise.all(
    myGroupIds.map((id) => buildGroup(contract, id, events, myAddress))
  );

  return {
    groups,
    summary: {
      totalSavings: groups.reduce((t, g) => t + g.totalSavings, 0n),
      myContributed: groups.reduce((t, g) => t + g.myContributed, 0n),
      groupCount: groups.length,
      awaitingMyVote: groups.reduce((t, g) => t + g.awaitingMyVote, 0),
    },
  };
}

// Calls onChange whenever a new block is mined (Hardhat mines one per tx).
// Returns an unsubscribe function.
export function subscribeToChainUpdates(onChange) {
  const provider = getReadProvider();
  const listener = () => onChange();
  provider.on("block", listener);
  return () => {
    provider.off("block", listener);
  };
}
