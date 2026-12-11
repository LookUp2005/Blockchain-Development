// Dev-only: fills a local Hardhat chain with demo data for the savings dashboard.
// Usage (with `npx hardhat node` running and the contract deployed):
//   npx hardhat run scripts/seed.ts --network localhost
// Set SAVINGS_GROUP_ADDRESS to use a contract address other than the default.
import hre from "hardhat";

const DEFAULT_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const DAY = 24 * 60 * 60;

async function main() {
  const { ethers } = await hre.network.create();
  const address = process.env.SAVINGS_GROUP_ADDRESS ?? DEFAULT_ADDRESS;

  if ((await ethers.provider.getCode(address)) === "0x") {
    throw new Error(
      `No contract at ${address}. Run scripts/deploy.ts first (or set SAVINGS_GROUP_ADDRESS).`
    );
  }

  const [alice, bob, carol, dave] = await ethers.getSigners();
  const contract = await ethers.getContractAt("SavingsGroup", address);

  // Spread activity over several days so the balance chart has a shape.
  async function passDays(days: number) {
    await ethers.provider.send("evm_increaseTime", [days * DAY]);
    await ethers.provider.send("evm_mine", []);
  }

  async function createGroup(signer: typeof alice, name: string) {
    const tx = await contract.connect(signer).createGroup(name);
    const receipt = await tx.wait();
    for (const log of receipt!.logs) {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === "GroupCreated") return parsed.args.groupId as bigint;
    }
    throw new Error("GroupCreated event not found");
  }

  async function contribute(signer: typeof alice, groupId: bigint, eth: string) {
    await (
      await contract.connect(signer).contribute(groupId, {
        value: ethers.parseEther(eth),
      })
    ).wait();
  }

  async function requestWithdrawal(
    signer: typeof alice,
    groupId: bigint,
    eth: string,
    recipient: string,
    reason: string
  ) {
    const tx = await contract
      .connect(signer)
      .requestWithdrawal(groupId, ethers.parseEther(eth), recipient, reason);
    const receipt = await tx.wait();
    for (const log of receipt!.logs) {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === "WithdrawalRequested") return parsed.args.requestId as bigint;
    }
    throw new Error("WithdrawalRequested event not found");
  }

  // Group A: Family Savings (alice, bob, carol)
  const family = await createGroup(alice, "Family Savings");
  await (await contract.connect(bob).joinGroup(family)).wait();
  await (await contract.connect(carol).joinGroup(family)).wait();

  await contribute(alice, family, "2");
  await passDays(3);
  await contribute(bob, family, "1.5");
  await passDays(2);
  await contribute(carol, family, "0.75");
  await passDays(4);
  await contribute(alice, family, "1");

  // Executed withdrawal (2 of 3 approvals)
  await passDays(2);
  const paid = await requestWithdrawal(bob, family, "1.2", carol.address, "Grandma's birthday dinner");
  await (await contract.connect(alice).approveWithdrawal(family, paid)).wait();
  await (await contract.connect(bob).approveWithdrawal(family, paid)).wait();
  await (await contract.connect(dave).executeWithdrawal(family, paid)).wait();

  await passDays(3);
  await contribute(bob, family, "0.8");

  // Pending withdrawal (1 of 2 needed approvals)
  await passDays(1);
  const pending = await requestWithdrawal(carol, family, "0.5", carol.address, "New school books");
  await (await contract.connect(carol).approveWithdrawal(family, pending)).wait();

  // Rejected withdrawal (2 of 3 members rejected, majority impossible)
  const rejected = await requestWithdrawal(bob, family, "2", bob.address, "New gaming console");
  await (await contract.connect(alice).rejectWithdrawal(family, rejected)).wait();
  await (await contract.connect(carol).rejectWithdrawal(family, rejected)).wait();

  // Group B: Trip Fund (bob creates, alice and dave join)
  const trip = await createGroup(bob, "Trip Fund");
  await (await contract.connect(alice).joinGroup(trip)).wait();
  await (await contract.connect(dave).joinGroup(trip)).wait();
  await contribute(bob, trip, "0.5");
  await passDays(2);
  await contribute(alice, trip, "0.6");
  await passDays(2);
  await contribute(dave, trip, "0.4");

  // Cancelled withdrawal (requester changed their mind)
  await passDays(1);
  const cancelled = await requestWithdrawal(dave, trip, "0.3", dave.address, "Train tickets");
  await (await contract.connect(dave).cancelWithdrawal(trip, cancelled)).wait();

  console.log("Seeded SavingsGroup at", address);
  console.log(`  Group ${family}: Family Savings (alice, bob, carol)`);
  console.log(`  Group ${trip}: Trip Fund (bob, alice, dave)`);
  console.log("  alice =", alice.address, "(Hardhat account #0)");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
