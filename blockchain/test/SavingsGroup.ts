
import { expect } from "chai";
import hre from "hardhat";

const { ethers } = await hre.network.create();

async function expectRevert(
  action: Promise<unknown>,
  reason: string
) {
  try {
    await action;
    expect.fail("Expected transaction to revert");
  } catch (error) {
    expect(String(error)).to.include(reason);
  }
}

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

    await savingsGroup.contribute(1n, { value: contribution });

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

  it("Should prevent non-members from contributing", async function () {
    await savingsGroup.createGroup("Family Savings");

    await expectRevert(
      savingsGroup.connect(member2).contribute(1n, {
        value: ethers.parseEther("1")
      }),
      "Not a group member"
    );
  });

  it("Should prevent non-members from approving withdrawals", async function () {
    await savingsGroup.createGroup("Family Savings");

    await savingsGroup.contribute(1n, {
      value: ethers.parseEther("1")
    });

    await savingsGroup.requestWithdrawal(
      1n,
      ethers.parseEther("0.5"),
      member2.address
    );

    await expectRevert(
      savingsGroup.connect(member2).approveWithdrawal(1n, 1n),
      "Not a group member"
    );
  });

  it("Should prevent a member from approving the same request twice", async function () {
    await savingsGroup.createGroup("Family Savings");

    await savingsGroup.contribute(1n, {
      value: ethers.parseEther("1")
    });

    await savingsGroup.requestWithdrawal(
      1n,
      ethers.parseEther("0.5"),
      member2.address
    );

    await savingsGroup.approveWithdrawal(1n, 1n);

    await expectRevert(
      savingsGroup.approveWithdrawal(1n, 1n),
      "Already approved"
    );
  });

  it("Should prevent withdrawal execution without majority approval", async function () {
    await savingsGroup.createGroup("Family Savings");
    await savingsGroup.connect(member2).joinGroup(1n);

    await savingsGroup.contribute(1n, {
      value: ethers.parseEther("1")
    });

    await savingsGroup.requestWithdrawal(
      1n,
      ethers.parseEther("0.5"),
      member2.address
    );

    await expectRevert(
      savingsGroup.executeWithdrawal(1n, 1n),
      "Majority approval required"
    );
  });

  it("Should reject zero-value contributions", async function () {
    await savingsGroup.createGroup("Family Savings");

    await expectRevert(
      savingsGroup.contribute(1n, { value: 0n }),
      "Contribution must be greater than zero"
    );
  });

  it("Should prevent a member from joining the same group twice", async function () {
    await savingsGroup.createGroup("Family Savings");
    await savingsGroup.connect(member2).joinGroup(1n);

    await expectRevert(
      savingsGroup.connect(member2).joinGroup(1n),
      "Already a member"
    );
  });

  it("Should reject withdrawal requests exceeding group savings", async function () {
    await savingsGroup.createGroup("Family Savings");

    await savingsGroup.contribute(1n, {
      value: ethers.parseEther("1")
    });

    await expectRevert(
      savingsGroup.requestWithdrawal(
        1n,
        ethers.parseEther("2"),
        member2.address
      ),
      "Insufficient group savings"
    );
  });

  it("Should reject an invalid withdrawal recipient", async function () {
    await savingsGroup.createGroup("Family Savings");

    await savingsGroup.contribute(1n, {
      value: ethers.parseEther("1")
    });

    await expectRevert(
      savingsGroup.requestWithdrawal(
        1n,
        ethers.parseEther("0.5"),
        ethers.ZeroAddress
      ),
      "Invalid recipient"
    );
  });

  it("Should prevent an already-executed withdrawal from executing again", async function () {
    await savingsGroup.createGroup("Family Savings");

    await savingsGroup.contribute(1n, {
      value: ethers.parseEther("1")
    });

    await savingsGroup.requestWithdrawal(
      1n,
      ethers.parseEther("0.5"),
      member2.address
    );

    await savingsGroup.approveWithdrawal(1n, 1n);
    await savingsGroup.executeWithdrawal(1n, 1n);

    await expectRevert(
      savingsGroup.executeWithdrawal(1n, 1n),
      "Already executed"
    );
  });
});
