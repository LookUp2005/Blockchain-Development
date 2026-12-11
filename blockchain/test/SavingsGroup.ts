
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
      member3.address,
      "Group trip deposit"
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
      member2.address,
      "Group trip deposit"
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
      member2.address,
      "Group trip deposit"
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
      member2.address,
      "Group trip deposit"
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
        member2.address,
      "Group trip deposit"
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
        ethers.ZeroAddress,
      "Group trip deposit"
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
      member2.address,
      "Group trip deposit"
    );

    await savingsGroup.approveWithdrawal(1n, 1n);
    await savingsGroup.executeWithdrawal(1n, 1n);

    await expectRevert(
      savingsGroup.executeWithdrawal(1n, 1n),
      "Already executed"
    );
  });
  // ---------------------------------------------------------------
  // Withdrawal request management, voting and approval (Ziad)
  // ---------------------------------------------------------------
  describe("Withdrawal voting", function () {
    let member4: any;

    // Group 1 with owner, member2, member3 and 3 ETH saved
    beforeEach(async function () {
      [, , , member4] = await ethers.getSigners();
      await savingsGroup.createGroup("Trip Fund");
      await savingsGroup.connect(member2).joinGroup(1n);
      await savingsGroup.connect(member3).joinGroup(1n);
      await savingsGroup.contribute(1n, { value: ethers.parseEther("3") });
    });

    async function request(signer = owner, eth = "1", reason = "Hotel booking") {
      await savingsGroup
        .connect(signer)
        .requestWithdrawal(1n, ethers.parseEther(eth), signer.address, reason);
    }

    it("Should store the reason and fix the majority when requested", async function () {
      await request();

      const voting = await savingsGroup.getWithdrawalVoting(1n, 1n);
      expect(voting.reason).to.equal("Hotel booking");
      expect(voting.eligibleVoters).to.equal(3n);
      expect(voting.requiredApprovals).to.equal(2n);
      expect(voting.status).to.equal(0n); // Pending
      expect(await savingsGroup.getWithdrawalCount(1n)).to.equal(1n);
    });

    it("Should require a reason", async function () {
      await expectRevert(
        savingsGroup.requestWithdrawal(1n, ethers.parseEther("1"), owner.address, ""),
        "Reason is required"
      );
    });

    it("Should reject a reason longer than 200 characters", async function () {
      await expectRevert(
        savingsGroup.requestWithdrawal(1n, ethers.parseEther("1"), owner.address, "x".repeat(201)),
        "Reason is too long"
      );
    });

    it("Should mark a request as Approved once the majority approves", async function () {
      await request();
      await savingsGroup.approveWithdrawal(1n, 1n);
      await savingsGroup.connect(member2).approveWithdrawal(1n, 1n);

      const voting = await savingsGroup.getWithdrawalVoting(1n, 1n);
      expect(voting.status).to.equal(1n); // Approved
    });

    it("Should mark a request as Rejected once the majority is impossible", async function () {
      await request();
      await savingsGroup.connect(member2).rejectWithdrawal(1n, 1n);
      await savingsGroup.connect(member3).rejectWithdrawal(1n, 1n);

      const voting = await savingsGroup.getWithdrawalVoting(1n, 1n);
      expect(voting.rejections).to.equal(2n);
      expect(voting.status).to.equal(2n); // Rejected

      await expectRevert(
        savingsGroup.approveWithdrawal(1n, 1n),
        "Voting is closed"
      );
      await expectRevert(
        savingsGroup.executeWithdrawal(1n, 1n),
        "Majority approval required"
      );
    });

    it("Should allow only one vote per member (approve or reject)", async function () {
      await request();
      await savingsGroup.connect(member2).approveWithdrawal(1n, 1n);

      await expectRevert(
        savingsGroup.connect(member2).rejectWithdrawal(1n, 1n),
        "Already approved"
      );

      await savingsGroup.connect(member3).rejectWithdrawal(1n, 1n);
      await expectRevert(
        savingsGroup.connect(member3).approveWithdrawal(1n, 1n),
        "Already rejected"
      );
    });

    it("Should not let members who joined later vote or change the majority", async function () {
      await request();
      await savingsGroup.connect(member4).joinGroup(1n);

      await expectRevert(
        savingsGroup.connect(member4).approveWithdrawal(1n, 1n),
        "Joined after the request was made"
      );

      // 2 of the original 3 is still enough, even though the group now has 4
      await savingsGroup.approveWithdrawal(1n, 1n);
      await savingsGroup.connect(member2).approveWithdrawal(1n, 1n);
      await savingsGroup.executeWithdrawal(1n, 1n);

      const details = await savingsGroup.getWithdrawalRequest(1n, 1n);
      expect(details.executed).to.equal(true);
    });

    it("Should let the requester cancel an open request", async function () {
      await request(member2);
      await savingsGroup.connect(member2).cancelWithdrawal(1n, 1n);

      const voting = await savingsGroup.getWithdrawalVoting(1n, 1n);
      expect(voting.status).to.equal(4n); // Cancelled

      await expectRevert(
        savingsGroup.approveWithdrawal(1n, 1n),
        "Request was cancelled"
      );
      await expectRevert(
        savingsGroup.executeWithdrawal(1n, 1n),
        "Request was cancelled"
      );
    });

    it("Should only let the requester cancel", async function () {
      await request(member2);

      await expectRevert(
        savingsGroup.cancelWithdrawal(1n, 1n),
        "Only the requester can cancel"
      );
    });

    it("Should not cancel an executed request", async function () {
      await request();
      await savingsGroup.approveWithdrawal(1n, 1n);
      await savingsGroup.connect(member2).approveWithdrawal(1n, 1n);
      await savingsGroup.executeWithdrawal(1n, 1n);

      await expectRevert(
        savingsGroup.cancelWithdrawal(1n, 1n),
        "Already executed"
      );

      const voting = await savingsGroup.getWithdrawalVoting(1n, 1n);
      expect(voting.status).to.equal(3n); // Executed
    });

    it("Should emit events for reject and cancel", async function () {
      await request();
      await savingsGroup.connect(member2).rejectWithdrawal(1n, 1n);
      await savingsGroup.cancelWithdrawal(1n, 1n);

      const rejected = await savingsGroup.queryFilter(
        savingsGroup.filters.WithdrawalRejected()
      );
      const cancelled = await savingsGroup.queryFilter(
        savingsGroup.filters.WithdrawalCancelled()
      );
      expect(rejected.length).to.equal(1);
      expect(rejected[0].args.rejecter).to.equal(member2.address);
      expect(cancelled.length).to.equal(1);
    });
  });
});
