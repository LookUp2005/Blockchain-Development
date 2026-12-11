"use client";

// Withdrawal Request Management, Voting and Approval
// - Request a withdrawal (amount, recipient, reason) from one of my groups
// - Approve / reject open requests (one vote per member, recorded on-chain)
// - Execute a request once the majority approved, or cancel my own request
// Data comes from the SavingsGroup contract; member names come from PostgreSQL.

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isAddress, parseEther } from "ethers";
import { connectWallet, getSavingsGroupContract } from "@/lib/contract";
import { loadSavingsDashboard, subscribeToChainUpdates } from "@/lib/savings";
import GroupSelector from "@/components/savings/GroupSelector";
import WithdrawalList from "@/components/savings/WithdrawalList";
import ThemeToggle, { useTheme } from "@/components/savings/ThemeToggle";
import { formatEth, shortAddress } from "@/components/savings/format";

const MAX_REASON_LENGTH = 200; // same limit as the contract

const FILTERS = [
  { id: "open", label: "Open", match: (w) => w.status === "pending" || w.status === "ready" },
  { id: "mine", label: "Needs my vote", match: (w) => w.canVote },
  { id: "closed", label: "Closed", match: (w) => ["executed", "rejected", "cancelled"].includes(w.status) },
  { id: "all", label: "All", match: () => true },
];

const ACTION_TEXT = {
  approve: "approved",
  reject: "rejected",
  execute: "executed — the ETH was sent to the recipient",
  cancel: "cancelled",
};

function Panel({ title, children, className = "" }) {
  return (
    <section className={`rounded-xl bg-white dark:bg-gray-900 p-5 shadow-sm dark:ring-1 dark:ring-gray-800 ${className}`}>
      <h2 className="mb-4 text-lg font-bold text-gray-900 dark:text-gray-100">{title}</h2>
      {children}
    </section>
  );
}

function Notice({ tone = "info", children }) {
  const tones = {
    info: "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 dark:ring-1 dark:ring-gray-800",
    error: "bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 ring-1 ring-red-200 dark:ring-red-900",
    success: "bg-green-50 dark:bg-green-950/40 text-green-800 dark:text-green-300 ring-1 ring-green-200 dark:ring-green-900",
  };
  return <div className={`rounded-xl p-4 text-sm shadow-sm ${tones[tone]}`}>{children}</div>;
}

const input =
  "w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 p-2.5 text-sm text-gray-900 dark:text-gray-100";

// Readable message from an ethers / MetaMask error
function errorMessage(err, fallback) {
  if (err?.code === "ACTION_REJECTED") return "Transaction cancelled in MetaMask.";
  return err?.reason || err?.shortMessage || err?.message || fallback;
}

export default function WithdrawalsPage() {
  const router = useRouter();
  const [theme, setTheme] = useTheme();
  const [walletAddress, setWalletAddress] = useState(null);
  const [status, setStatus] = useState("checking"); // checking | no-wallet | loading | ready | error
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [filter, setFilter] = useState("open");
  const [names, setNames] = useState({});
  const loadingRef = useRef(false);

  // Request form
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Shared feedback for all transactions
  const [busy, setBusy] = useState(""); // e.g. "approve-3"
  const [message, setMessage] = useState(null); // { tone, text }

  // 1. Login + linked wallet
  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch("/api/me");
        if (!response.ok) {
          router.replace("/login");
          return;
        }
        const result = await response.json();
        if (!result.user.walletAddress) {
          setStatus("no-wallet");
          return;
        }
        setWalletAddress(result.user.walletAddress);
        setStatus("loading");
      } catch {
        router.replace("/login");
      }
    }
    checkSession();
  }, [router]);

  // 2. Read groups and withdrawal requests from the chain
  const load = useCallback(() => {
    if (!walletAddress || loadingRef.current) return Promise.resolve();
    loadingRef.current = true;

    return loadSavingsDashboard(walletAddress)
      .then(
        (result) => {
          setData(result);
          setLoadError("");
          setStatus("ready");
          setSelectedId((current) =>
            result.groups.some((g) => g.id === current)
              ? current
              : result.groups[0]?.id ?? null
          );
        },
        (err) => {
          console.error("Withdrawal data load failed:", err);
          setLoadError(err.message || "Unable to load withdrawal data.");
          setStatus("error");
        }
      )
      .finally(() => {
        loadingRef.current = false;
      });
  }, [walletAddress]);

  useEffect(() => {
    if (walletAddress) load();
  }, [walletAddress, load]);

  // 3. Live updates when a block is mined (votes from other members appear)
  useEffect(() => {
    if (status !== "ready") return;
    let timer;
    const unsubscribe = subscribeToChainUpdates(() => {
      clearTimeout(timer);
      timer = setTimeout(load, 500);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [status, load]);

  // 4. Member names from the database (off-chain profile data)
  useEffect(() => {
    if (!data) return;
    const addresses = new Set();
    for (const g of data.groups) {
      g.members.forEach((m) => addresses.add(m.address));
      g.withdrawals.forEach((w) => {
        addresses.add(w.requester);
        addresses.add(w.recipient);
      });
    }
    if (addresses.size === 0) return;

    fetch("/api/members/names", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addresses: [...addresses].slice(0, 100) }),
    })
      .then((r) => (r.ok ? r.json() : { names: {} }))
      .then((r) => setNames(r.names || {}))
      .catch(() => {}); // names are optional; addresses still show
  }, [data]);

  const group = data?.groups.find((g) => g.id === selectedId);

  // MetaMask must use the same wallet that is linked to this account,
  // otherwise votes would be cast from a different address.
  async function getContractForLinkedWallet() {
    const { address } = await connectWallet();
    if (address.toLowerCase() !== walletAddress.toLowerCase()) {
      throw new Error(
        `MetaMask is on ${shortAddress(address)}, but your linked wallet is ${shortAddress(walletAddress)}. Switch account in MetaMask.`
      );
    }
    return getSavingsGroupContract();
  }

  async function handleRequest(e) {
    e.preventDefault();
    setMessage(null);

    const to = recipient.trim() || walletAddress;
    const text = reason.trim();

    if (!/^\d+(\.\d+)?$/.test(amount.trim()) || Number(amount) <= 0) {
      setMessage({ tone: "error", text: "Enter a withdrawal amount in ETH greater than 0." });
      return;
    }
    let amountWei;
    try {
      amountWei = parseEther(amount.trim());
    } catch {
      setMessage({ tone: "error", text: "Amount has too many decimal places." });
      return;
    }
    if (amountWei > group.totalSavings) {
      setMessage({
        tone: "error",
        text: `The group only has ${formatEth(group.totalSavings)} saved.`,
      });
      return;
    }
    if (!isAddress(to)) {
      setMessage({ tone: "error", text: "Enter a valid recipient wallet address." });
      return;
    }
    if (!text) {
      setMessage({ tone: "error", text: "Please explain what the money is for." });
      return;
    }
    if (new TextEncoder().encode(text).length > MAX_REASON_LENGTH) {
      setMessage({ tone: "error", text: `Reason must be at most ${MAX_REASON_LENGTH} characters.` });
      return;
    }

    setSubmitting(true);
    try {
      const contract = await getContractForLinkedWallet();
      const tx = await contract.requestWithdrawal(group.id, amountWei, to, text);
      const receipt = await tx.wait();

      let requestId = "";
      for (const log of receipt.logs) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed?.name === "WithdrawalRequested") {
            requestId = parsed.args.requestId.toString();
            break;
          }
        } catch {}
      }

      setMessage({
        tone: "success",
        text: `Withdrawal request${requestId ? ` #${requestId}` : ""} submitted. It needs ${group.neededApprovals} of ${group.memberCount} approvals.`,
      });
      setAmount("");
      setRecipient("");
      setReason("");
      setFilter("open");
      await load();
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err, "Failed to submit withdrawal request.") });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAction(action, requestId) {
    if (action === "cancel" && !window.confirm(`Cancel withdrawal request #${requestId}?`)) {
      return;
    }

    setMessage(null);
    setBusy(`${action}-${requestId}`);
    try {
      const contract = await getContractForLinkedWallet();
      const functionName = {
        approve: "approveWithdrawal",
        reject: "rejectWithdrawal",
        execute: "executeWithdrawal",
        cancel: "cancelWithdrawal",
      }[action];

      const tx = await contract[functionName](group.id, requestId);
      await tx.wait();

      setMessage({ tone: "success", text: `Request #${requestId} ${ACTION_TEXT[action]}.` });
      await load();
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err, `Failed to ${action} the request.`) });
    } finally {
      setBusy("");
    }
  }

  const activeFilter = FILTERS.find((f) => f.id === filter);
  const shown = group ? group.withdrawals.filter(activeFilter.match) : [];

  return (
    <main
      data-theme={theme}
      className="min-h-screen bg-gray-100 px-4 py-8 sm:px-8 dark:bg-gray-950 dark:[color-scheme:dark]"
    >
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex gap-4 text-sm">
              <Link href="/" className="text-blue-600 dark:text-blue-400 hover:underline">
                ← Home
              </Link>
              <Link href="/savings" className="text-blue-600 dark:text-blue-400 hover:underline">
                Savings dashboard
              </Link>
            </div>
            <h1 className="mt-1 text-3xl font-bold text-gray-900 dark:text-gray-100">
              Withdrawals &amp; Voting
            </h1>
            {walletAddress && (
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Voting as{" "}
                <span className="font-mono" title={walletAddress}>
                  {names[walletAddress.toLowerCase()] || shortAddress(walletAddress)}
                </span>
              </p>
            )}
          </div>
          <ThemeToggle theme={theme} onChange={setTheme} />
        </header>

        {(status === "checking" || status === "loading") && <Notice>Loading withdrawal requests...</Notice>}

        {status === "no-wallet" && (
          <Notice>
            No wallet linked yet. Link your MetaMask wallet on the{" "}
            <Link href="/" className="text-blue-600 dark:text-blue-400 hover:underline">
              home page
            </Link>{" "}
            first.
          </Notice>
        )}

        {status === "error" && (
          <Notice tone="error">
            <p className="font-semibold">Couldn&apos;t load withdrawal data</p>
            <p className="mt-1">{loadError}</p>
          </Notice>
        )}

        {status === "ready" && data && data.groups.length === 0 && (
          <Notice>
            You&apos;re not in any savings group yet. Create or join one on the{" "}
            <Link href="/" className="text-blue-600 dark:text-blue-400 hover:underline">
              home page
            </Link>
            .
          </Notice>
        )}

        {status === "ready" && group && (
          <>
            <GroupSelector groups={data.groups} selectedId={selectedId} onSelect={setSelectedId} />

            {message && <Notice tone={message.tone}>{message.text}</Notice>}

            <div className="grid gap-6 lg:grid-cols-3">
              <Panel title="New withdrawal request">
                <form onSubmit={handleRequest} className="space-y-3">
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {group.name} has <strong>{formatEth(group.totalSavings)}</strong>. A request
                    needs <strong>{group.neededApprovals} of {group.memberCount}</strong> members to
                    approve before it can be paid out.
                  </p>

                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Amount (ETH)
                    <input
                      type="number"
                      min="0"
                      step="0.001"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.5"
                      className={`${input} mt-1`}
                      disabled={submitting}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Recipient wallet
                    <input
                      type="text"
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                      placeholder={`${shortAddress(walletAddress)} (you) if empty`}
                      className={`${input} mt-1 font-mono`}
                      disabled={submitting}
                    />
                  </label>

                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Reason
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      maxLength={MAX_REASON_LENGTH}
                      rows={3}
                      placeholder="e.g. Deposit for the group trip hotel"
                      className={`${input} mt-1`}
                      disabled={submitting}
                    />
                    <span className="block text-right font-normal text-gray-400">
                      {reason.length}/{MAX_REASON_LENGTH}
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting || Boolean(busy)}
                    className="w-full rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:bg-orange-300"
                  >
                    {submitting ? "Submitting..." : "Request withdrawal"}
                  </button>
                </form>
              </Panel>

              <Panel title="Withdrawal requests" className="lg:col-span-2">
                <div className="mb-4 flex flex-wrap gap-2">
                  {FILTERS.map((f) => {
                    const count = group.withdrawals.filter(f.match).length;
                    return (
                      <button
                        key={f.id}
                        onClick={() => setFilter(f.id)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          filter === f.id
                            ? "bg-blue-600 text-white"
                            : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                        }`}
                      >
                        {f.label} ({count})
                      </button>
                    );
                  })}
                </div>

                <WithdrawalList
                  withdrawals={shown}
                  names={names}
                  onAction={handleAction}
                  busy={busy}
                />

                <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">
                  Voting rules: one vote per member; only members who were in the group when
                  the request was made can vote; a request is <em>rejected</em> once enough
                  members reject that a majority is no longer possible. Anyone can execute an
                  approved request, and only the requester can cancel it.
                </p>
              </Panel>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
