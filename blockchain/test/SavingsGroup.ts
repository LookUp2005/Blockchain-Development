
import { expect } from "chai";
import hre from "hardhat";

const { ethers } = await hre.network.create();

describe("SavingsGroup", function () {
  let savingsGroup: any;
  let owner: any;
  let member2: any;
  let member3: any;

  beforeEach(async function () {
    [owner, member2, member3] = await ethers.getSigners();

    savingsGroup = await ethers.deployContract("SavingsGroup");
  });

  it("Should create a savings group", async function () {
    await savingsGroup.createGroup("Family Savings");

    const details = await savingsGroup.getGroupDetails(1n);

    expect(details.name).to.equal("Family Savings");
    expect(details.creator).to.equal(owner.address);
    expect(details.memberCount).to.equal(1n);
  });

  it("Should allow another user to join a group", async function () {
    await savingsGroup.createGroup("Family Savings");

    await savingsGroup.connect(member2).joinGroup(1n);

    expect(
      await savingsGroup.isMember(1n, member2.address)
    ).to.equal(true);
  });

  it("Should record member contributions", async function () {
    await savingsGroup.createGroup("Family Savings");

    const amount = ethers.parseEther("1");

    await savingsGroup.contribute(1n, { value: amount });

    const details = await savingsGroup.getGroupDetails(1n);

    expect(details.totalSavings).to.equal(amount);
  });

  it("Should execute a withdrawal after majority approval", async function () {
    await savingsGroup.createGroup("Family Savings");

    await savingsGroup.connect(member2).joinGroup(1n);
    await savingsGroup.connect(member3).joinGroup(1n);

    const contribution = ethers.parseEther("3");
    const withdrawal = ethers.parseEther("1");

    await savingsGroup.contribute(1n, {
      value: contribution
    });

    await savingsGroup.requestWithdrawal(
      1n,
      withdrawal,
      member3.address
    );

    await savingsGroup.approveWithdrawal(1n, 1n);

    await savingsGroup.connect(member2).approveWithdrawal(1n, 1n);

    const balanceBefore = await ethers.provider.getBalance(
      member3.address
    );

    await savingsGroup.executeWithdrawal(1n, 1n);

    const balanceAfter = await ethers.provider.getBalance(
      member3.address
    );

    expect(balanceAfter - balanceBefore).to.equal(withdrawal);

    const details = await savingsGroup.getGroupDetails(1n);

    expect(details.totalSavings).to.equal(
      ethers.parseEther("2")
    );
  });
});
