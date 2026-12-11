
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatEther, parseEther, isAddress } from "ethers";
import {
  connectWallet,
  getSavingsGroupContract,
} from "@/lib/contract";

export default function Home() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const router = useRouter();
  const [walletAddress, setWalletAddress] = useState("");
  const [walletSuccess, setWalletSuccess] = useState("");

  useEffect(() => {
    async function verifySession() {
      try {
        const response = await fetch("/api/me");

        if (!response.ok) {
          router.replace("/login");
          return;
        }

        const result = await response.json();
        setUser(result.user);
        setWalletAddress(result.user.walletAddress || "");
      } catch (error) {
        console.error("Session verification failed:", error);
        router.replace("/login");
      } finally {
        setCheckingSession(false);
      }
    }

    verifySession();
  }, [router]);

  async function handleLogout() {
    setLoggingOut(true);

    try {
      const response = await fetch("/api/logout", {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error("Unable to log out.");
      }

      router.replace("/login");
    } catch (error) {
      setError(error.message);
      setLoggingOut(false);
    }
  }
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [groupName, setGroupName] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupId, setGroupId] = useState("");
  const [success, setSuccess] = useState("");

  const [searchGroupId, setSearchGroupId] = useState("1");
  const [groupDetails, setGroupDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [joinGroupId, setJoinGroupId] = useState("");
  const [joiningGroup, setJoiningGroup] = useState(false);
  const [joinSuccess, setJoinSuccess] = useState("");

  const [contributionAmount, setContributionAmount] = useState("");
  const [contributionGroupId, setContributionGroupId] = useState("1");
  const [contributing, setContributing] = useState(false);
  const [contributionSuccess, setContributionSuccess] = useState("");

  const [withdrawalGroupId, setWithdrawalGroupId] = useState("1");
  const [withdrawalAmount, setWithdrawalAmount] = useState("");
  const [recipientAddress, setRecipientAddress] = useState("");
  const [withdrawalReason, setWithdrawalReason] = useState("");
  const [requestingWithdrawal, setRequestingWithdrawal] = useState(false);
  const [withdrawalSuccess, setWithdrawalSuccess] = useState("");

  const [approvalGroupId, setApprovalGroupId] = useState("1");
  const [approvalRequestId, setApprovalRequestId] = useState("1");
  const [approvingWithdrawal, setApprovingWithdrawal] = useState(false);
  const [approvalSuccess, setApprovalSuccess] = useState("");

  const [executionGroupId, setExecutionGroupId] = useState("1");
  const [executionRequestId, setExecutionRequestId] = useState("1");
  const [executingWithdrawal, setExecutingWithdrawal] = useState(false);
  const [executionSuccess, setExecutionSuccess] = useState("");

  // View withdrawal request state
  const [viewRequestGroupId, setViewRequestGroupId] = useState("1");
  const [viewRequestId, setViewRequestId] = useState("1");
  const [withdrawalRequestDetails, setWithdrawalRequestDetails] = useState(null);
  const [loadingRequestDetails, setLoadingRequestDetails] = useState(false);

  async function handleConnectWallet() {
    setLoading(true);
    setError("");
    setWalletSuccess("");

    try {
      const { address, signer } = await connectWallet();

        // Request a wallet verification challenge
        const challengeResponse = await fetch("/api/wallet/challenge", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ address }),
        });

        const challengeResult = await challengeResponse.json();

        if (!challengeResponse.ok) {
          throw new Error(
            challengeResult.message || "Unable to create verification challenge."
          );
        }

        // Sign the verification message (no blockchain transaction)
        const signature = await signer.signMessage(
          challengeResult.message
        );

        // Verify the signature and link the wallet
        const linkResponse = await fetch("/api/wallet/link", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            address,
            nonce: challengeResult.nonce,
            signature,
          }),
        });

        const linkResult = await linkResponse.json();

        if (!linkResponse.ok) {
          throw new Error(
            linkResult.message || "Unable to link wallet."
          );
        }

        setWalletAddress(linkResult.user.walletAddress);
        setUser(linkResult.user);
        setWalletSuccess("Wallet linked successfully!");
      } catch (err) {
        setError(err.message || "Failed to connect and link wallet.");
      } finally {
        setLoading(false);
      }
    

  }


  async function handleUnlinkWallet() {
    const confirmed = window.confirm(
      "Are you sure you want to unlink this wallet from your account?"
    );

    if (!confirmed) return;

    setLoading(true);
    setError("");
    setWalletSuccess("");

    try {
      const response = await fetch("/api/wallet/unlink", {
        method: "POST",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to unlink wallet.");
      }

      setWalletAddress("");
      setUser((current) =>
        current ? { ...current, walletAddress: null } : current
      );
      setWalletSuccess("Wallet unlinked successfully!");
    } catch (err) {
      setError(err.message || "Failed to unlink wallet.");
    } finally {
      setLoading(false);
    }
  }


  async function handleCreateGroup() {
    if (!groupName.trim()) {
      setError("Please enter a savings group name.");
      return;
    }

    setCreatingGroup(true);
    setError("");
    setSuccess("");
    setGroupId("");
    setGroupDetails(null);

    try {
      const contract = await getSavingsGroupContract();
      const transaction = await contract.createGroup(groupName.trim());
      const receipt = await transaction.wait();

      let newGroupId = "";

      for (const log of receipt.logs) {
        try {
          const parsedLog = contract.interface.parseLog(log);
          if (parsedLog && parsedLog.name === "GroupCreated") {
            newGroupId = parsedLog.args[0].toString();
            break;
          }
        } catch {}
      }

      if (!newGroupId) {
        throw new Error("Group created, but its ID could not be retrieved.");
      }

      setGroupId(newGroupId);
      setSearchGroupId(newGroupId);
      setContributionGroupId(newGroupId);
      setWithdrawalGroupId(newGroupId);
      setApprovalGroupId(newGroupId);
      setExecutionGroupId(newGroupId);
      setViewRequestGroupId(newGroupId);
      setSuccess("Savings group created successfully!");
      setGroupName("");
    } catch (err) {
      setError(
        err.reason || err.shortMessage || err.message ||
        "Failed to create savings group."
      );
    } finally {
      setCreatingGroup(false);
    }
  }

  async function handleViewGroupDetails() {
    if (!searchGroupId.trim() || !/^\d+$/.test(searchGroupId)) {
      setError("Please enter a valid numeric Group ID.");
      return;
    }

    setLoadingDetails(true);
    setError("");
    setGroupDetails(null);

    try {
      const contract = await getSavingsGroupContract();
      const details = await contract.getGroupDetails(BigInt(searchGroupId));

      setGroupDetails({
        name: details.name,
        creator: details.creator,
        totalSavings: formatEther(details.totalSavings),
        memberCount: details.memberCount.toString(),
      });
    } catch (err) {
      setError(
        err.reason || err.shortMessage || err.message ||
        "Unable to retrieve group details."
      );
    } finally {
      setLoadingDetails(false);
    }
  }

  async function handleJoinGroup() {
    if (!joinGroupId.trim() || !/^\d+$/.test(joinGroupId)) {
      setError("Please enter a valid numeric Group ID.");
      return;
    }

    setJoiningGroup(true);
    setError("");
    setJoinSuccess("");

    try {
      const contract = await getSavingsGroupContract();
      const transaction = await contract.joinGroup(BigInt(joinGroupId));
      await transaction.wait();

      setJoinSuccess(`Successfully joined savings group ${joinGroupId}!`);
      setSearchGroupId(joinGroupId);
      setContributionGroupId(joinGroupId);
      setWithdrawalGroupId(joinGroupId);
      setApprovalGroupId(joinGroupId);
      setExecutionGroupId(joinGroupId);
      setViewRequestGroupId(joinGroupId);
      setJoinGroupId("");
    } catch (err) {
      setError(
        err.reason || err.shortMessage || err.message ||
        "Failed to join savings group."
      );
    } finally {
      setJoiningGroup(false);
    }
  }

  async function handleContribute() {
    if (!contributionGroupId.trim() || !/^\d+$/.test(contributionGroupId)) {
      setError("Please enter a valid numeric Group ID.");
      return;
    }

    if (
      !contributionAmount.trim() ||
      !/^\d+(\.\d+)?$/.test(contributionAmount) ||
      Number(contributionAmount) <= 0
    ) {
      setError("Please enter a valid contribution amount in ETH.");
      return;
    }

    setContributing(true);
    setError("");
    setContributionSuccess("");

    try {
      const contract = await getSavingsGroupContract();
      const amountInWei = parseEther(contributionAmount);

      const transaction = await contract.contribute(
        BigInt(contributionGroupId),
        { value: amountInWei }
      );

      await transaction.wait();

      setContributionSuccess(
        `Successfully contributed ${contributionAmount} ETH to Group ${contributionGroupId}!`
      );
      setContributionAmount("");
    } catch (err) {
      setError(
        err.reason || err.shortMessage || err.message ||
        "Failed to make contribution."
      );
    } finally {
      setContributing(false);
    }
  }

  async function handleRequestWithdrawal() {
    if (!withdrawalGroupId.trim() || !/^\d+$/.test(withdrawalGroupId)) {
      setError("Please enter a valid numeric Group ID.");
      return;
    }

    if (
      !withdrawalAmount.trim() ||
      !/^\d+(\.\d+)?$/.test(withdrawalAmount) ||
      Number(withdrawalAmount) <= 0
    ) {
      setError("Please enter a valid withdrawal amount in ETH.");
      return;
    }

    if (!isAddress(recipientAddress.trim())) {
      setError("Please enter a valid recipient wallet address.");
      return;
    }

    if (!withdrawalReason.trim()) {
      setError("Please enter the reason for this withdrawal.");
      return;
    }

    setRequestingWithdrawal(true);
    setError("");
    setWithdrawalSuccess("");

    try {
      const contract = await getSavingsGroupContract();
      const amountInWei = parseEther(withdrawalAmount);

      const transaction = await contract.requestWithdrawal(
        BigInt(withdrawalGroupId),
        amountInWei,
        recipientAddress.trim(),
        withdrawalReason.trim()
      );

      const receipt = await transaction.wait();
      let newRequestId = "";

      for (const log of receipt.logs) {
        try {
          const parsedLog = contract.interface.parseLog(log);
          if (parsedLog && parsedLog.name === "WithdrawalRequested") {
            newRequestId = parsedLog.args[1].toString();
            break;
          }
        } catch {}
      }

      setWithdrawalSuccess(
        newRequestId
          ? `Withdrawal request submitted successfully! Request ID: ${newRequestId}`
          : "Withdrawal request submitted successfully!"
      );

      if (newRequestId) {
        setApprovalGroupId(withdrawalGroupId);
        setApprovalRequestId(newRequestId);
        setExecutionGroupId(withdrawalGroupId);
        setExecutionRequestId(newRequestId);
        setViewRequestGroupId(withdrawalGroupId);
        setViewRequestId(newRequestId);
      }

      setWithdrawalAmount("");
      setRecipientAddress("");
      setWithdrawalReason("");
    } catch (err) {
      setError(
        err.reason || err.shortMessage || err.message ||
        "Failed to submit withdrawal request."
      );
    } finally {
      setRequestingWithdrawal(false);
    }
  }

  async function handleApproveWithdrawal() {
    if (
      !approvalGroupId.trim() ||
      !/^\d+$/.test(approvalGroupId) ||
      !approvalRequestId.trim() ||
      !/^\d+$/.test(approvalRequestId)
    ) {
      setError("Please enter valid numeric Group ID and Request ID values.");
      return;
    }

    setApprovingWithdrawal(true);
    setError("");
    setApprovalSuccess("");

    try {
      const contract = await getSavingsGroupContract();

      const transaction = await contract.approveWithdrawal(
        BigInt(approvalGroupId),
        BigInt(approvalRequestId)
      );

      await transaction.wait();

      setApprovalSuccess(
        `Successfully approved withdrawal request ${approvalRequestId} for Group ${approvalGroupId}!`
      );
    } catch (err) {
      setError(
        err.reason || err.shortMessage || err.message ||
        "Failed to approve withdrawal."
      );
    } finally {
      setApprovingWithdrawal(false);
    }
  }

  async function handleExecuteWithdrawal() {
    if (
      !executionGroupId.trim() ||
      !/^\d+$/.test(executionGroupId) ||
      !executionRequestId.trim() ||
      !/^\d+$/.test(executionRequestId)
    ) {
      setError("Please enter valid numeric Group ID and Request ID values.");
      return;
    }

    setExecutingWithdrawal(true);
    setError("");
    setExecutionSuccess("");

    try {
      const contract = await getSavingsGroupContract();

      const transaction = await contract.executeWithdrawal(
        BigInt(executionGroupId),
        BigInt(executionRequestId)
      );

      await transaction.wait();

      setExecutionSuccess(
        `Withdrawal request ${executionRequestId} for Group ${executionGroupId} executed successfully!`
      );

      setSearchGroupId(executionGroupId);
      setGroupDetails(null);
    } catch (err) {
      setError(
        err.reason || err.shortMessage || err.message ||
        "Failed to execute withdrawal."
      );
    } finally {
      setExecutingWithdrawal(false);
    }
  }

  // Retrieve withdrawal request information from the smart contract
  async function handleViewWithdrawalRequest() {
    if (
      !viewRequestGroupId.trim() ||
      !/^\d+$/.test(viewRequestGroupId) ||
      !viewRequestId.trim() ||
      !/^\d+$/.test(viewRequestId)
    ) {
      setError("Please enter valid numeric Group ID and Request ID values.");
      return;
    }

    setLoadingRequestDetails(true);
    setError("");
    setWithdrawalRequestDetails(null);

    try {
      const contract = await getSavingsGroupContract();

      const details = await contract.getWithdrawalRequest(
        BigInt(viewRequestGroupId),
        BigInt(viewRequestId)
      );

      setWithdrawalRequestDetails({
        requester: details.requester,
        recipient: details.recipient,
        amount: formatEther(details.amount),
        approvals: details.approvals.toString(),
        executed: details.executed,
      });
    } catch (err) {
      setError(
        err.reason || err.shortMessage || err.message ||
        "Unable to retrieve withdrawal request details."
      );
    } finally {
      setLoadingRequestDetails(false);
    }
  }
  if (checkingSession || !user) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-100">
        <p className="text-gray-700 font-semibold">
          Checking login session...
        </p>
      </main>
    );
  }
  return (
    <main className="min-h-screen bg-gray-100 flex flex-col items-center p-8">
      <div className="bg-white rounded-xl shadow-md p-8 w-full max-w-lg text-center">

        <div className="flex justify-between items-center mb-6 gap-3">
          <p className="text-sm text-gray-700">
            Welcome, <strong>{user.name}</strong>
          </p>

          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="bg-red-600 hover:bg-red-700 disabled:bg-red-300 text-white text-sm font-semibold px-4 py-2 rounded-lg"
          >
            {loggingOut ? "Logging Out..." : "Log Out"}
          </button>
        </div>

        <h1 className="text-3xl font-bold text-gray-900 mb-3">
          Group Savings Tracker
        </h1>

        <p className="text-gray-600 mb-4">
          Manage group savings and contributions using blockchain technology.
        </p>

        <Link
          href="/savings"
          className="inline-block mb-8 text-blue-600 font-semibold hover:underline"
        >
          View savings dashboard →
        </Link>
        <br />
        <Link
          href="/withdrawals"
          className="inline-block -mt-6 mb-8 text-orange-600 font-semibold hover:underline"
        >
          Manage withdrawals &amp; voting →
        </Link>

        <button
          onClick={handleConnectWallet}
          disabled={loading || !!walletAddress}
          className="bg-blue-600 hover:bg-blue-700 disabled:bg-green-600 text-white font-semibold px-6 py-3 rounded-lg"
        >
          {loading
            ? "Connecting..."
            : walletAddress
              ? "Wallet Connected"
              : "Connect Wallet"}
        </button>

        {walletSuccess && (
          <p className="mt-4 p-3 bg-green-50 text-green-700 rounded-lg">
            {walletSuccess}
          </p>
        )}
        
        {walletAddress && (
          <div className="mt-6 p-4 bg-green-50 rounded-lg">
            <p className="text-green-700 font-semibold">Wallet Connected!</p>
            <p className="text-sm text-gray-700 mt-2 break-all">
              {walletAddress}
            </p>

            <button
              onClick={handleUnlinkWallet}
              disabled={loading}
              className="mt-4 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-semibold px-5 py-2 rounded-lg"
            >
              {loading ? "Unlinking..." : "Unlink Wallet"}
            </button>
          </div>
        )}

        

        {walletAddress && (
          <>
            <div className="mt-8 border-t pt-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                Create Savings Group
              </h2>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Enter savings group name"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={creatingGroup}
              />
              <button
                onClick={handleCreateGroup}
                disabled={creatingGroup}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-semibold px-6 py-3 rounded-lg"
              >
                {creatingGroup ? "Creating Group..." : "Create Group"}
              </button>
            </div>

            {groupId && (
              <div className="mt-6 p-4 bg-green-50 rounded-lg">
                <p className="text-green-700 font-semibold">{success}</p>
                <p className="text-gray-700 mt-2">Group ID: {groupId}</p>
              </div>
            )}

            <div className="mt-8 border-t pt-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                Join Savings Group
              </h2>
              <input
                type="number"
                min="1"
                value={joinGroupId}
                onChange={(e) => setJoinGroupId(e.target.value)}
                placeholder="Enter Group ID"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={joiningGroup}
              />
              <button
                onClick={handleJoinGroup}
                disabled={joiningGroup}
                className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white font-semibold px-6 py-3 rounded-lg"
              >
                {joiningGroup ? "Joining Group..." : "Join Group"}
              </button>
              {joinSuccess && (
                <p className="mt-4 p-3 bg-green-50 text-green-700 rounded-lg">
                  {joinSuccess}
                </p>
              )}
            </div>

            <div className="mt-8 border-t pt-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                Make Contribution
              </h2>
              <input
                type="number"
                min="1"
                value={contributionGroupId}
                onChange={(e) => setContributionGroupId(e.target.value)}
                placeholder="Enter Group ID"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={contributing}
              />
              <input
                type="number"
                min="0"
                step="0.001"
                value={contributionAmount}
                onChange={(e) => setContributionAmount(e.target.value)}
                placeholder="Enter contribution amount (ETH)"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={contributing}
              />
              <button
                onClick={handleContribute}
                disabled={contributing}
                className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-semibold px-6 py-3 rounded-lg"
              >
                {contributing ? "Processing Contribution..." : "Contribute"}
              </button>
              {contributionSuccess && (
                <p className="mt-4 p-3 bg-green-50 text-green-700 rounded-lg">
                  {contributionSuccess}
                </p>
              )}
            </div>

            <div className="mt-8 border-t pt-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                Request Withdrawal
              </h2>
              <input
                type="number"
                min="1"
                value={withdrawalGroupId}
                onChange={(e) => setWithdrawalGroupId(e.target.value)}
                placeholder="Enter Group ID"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={requestingWithdrawal}
              />
              <input
                type="number"
                min="0"
                step="0.001"
                value={withdrawalAmount}
                onChange={(e) => setWithdrawalAmount(e.target.value)}
                placeholder="Enter withdrawal amount (ETH)"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={requestingWithdrawal}
              />
              <input
                type="text"
                value={recipientAddress}
                onChange={(e) => setRecipientAddress(e.target.value)}
                placeholder="Enter recipient wallet address"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={requestingWithdrawal}
              />
              <input
                type="text"
                maxLength={200}
                value={withdrawalReason}
                onChange={(e) => setWithdrawalReason(e.target.value)}
                placeholder="Enter reason (e.g. group trip deposit)"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={requestingWithdrawal}
              />
              <button
                onClick={handleRequestWithdrawal}
                disabled={requestingWithdrawal}
                className="w-full bg-orange-600 hover:bg-orange-700 disabled:bg-orange-300 text-white font-semibold px-6 py-3 rounded-lg"
              >
                {requestingWithdrawal ? "Submitting Request..." : "Request Withdrawal"}
              </button>
              {withdrawalSuccess && (
                <p className="mt-4 p-3 bg-green-50 text-green-700 rounded-lg break-words">
                  {withdrawalSuccess}
                </p>
              )}
            </div>

            <div className="mt-8 border-t pt-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                Approve Withdrawal
              </h2>
              <input
                type="number"
                min="1"
                value={approvalGroupId}
                onChange={(e) => setApprovalGroupId(e.target.value)}
                placeholder="Enter Group ID"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={approvingWithdrawal}
              />
              <input
                type="number"
                min="1"
                value={approvalRequestId}
                onChange={(e) => setApprovalRequestId(e.target.value)}
                placeholder="Enter Withdrawal Request ID"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={approvingWithdrawal}
              />
              <button
                onClick={handleApproveWithdrawal}
                disabled={approvingWithdrawal}
                className="w-full bg-teal-600 hover:bg-teal-700 disabled:bg-teal-300 text-white font-semibold px-6 py-3 rounded-lg"
              >
                {approvingWithdrawal ? "Submitting Approval..." : "Approve Withdrawal"}
              </button>
              {approvalSuccess && (
                <p className="mt-4 p-3 bg-green-50 text-green-700 rounded-lg break-words">
                  {approvalSuccess}
                </p>
              )}
            </div>

            <div className="mt-8 border-t pt-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                Execute Withdrawal
              </h2>
              <p className="text-sm text-gray-600 mb-4">
                Execute a withdrawal after the required group approvals have been received.
              </p>
              <input
                type="number"
                min="1"
                value={executionGroupId}
                onChange={(e) => setExecutionGroupId(e.target.value)}
                placeholder="Enter Group ID"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={executingWithdrawal}
              />
              <input
                type="number"
                min="1"
                value={executionRequestId}
                onChange={(e) => setExecutionRequestId(e.target.value)}
                placeholder="Enter Withdrawal Request ID"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={executingWithdrawal}
              />
              <button
                onClick={handleExecuteWithdrawal}
                disabled={executingWithdrawal}
                className="w-full bg-red-600 hover:bg-red-700 disabled:bg-red-300 text-white font-semibold px-6 py-3 rounded-lg"
              >
                {executingWithdrawal ? "Executing Withdrawal..." : "Execute Withdrawal"}
              </button>
              {executionSuccess && (
                <p className="mt-4 p-3 bg-green-50 text-green-700 rounded-lg break-words">
                  {executionSuccess}
                </p>
              )}
            </div>

            {/* View Withdrawal Request */}
            <div className="mt-8 border-t pt-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                View Withdrawal Request
              </h2>
              <p className="text-sm text-gray-600 mb-4">
                Check the details and approval status of a withdrawal request.
              </p>
              <input
                type="number"
                min="1"
                value={viewRequestGroupId}
                onChange={(e) => setViewRequestGroupId(e.target.value)}
                placeholder="Enter Group ID"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={loadingRequestDetails}
              />
              <input
                type="number"
                min="1"
                value={viewRequestId}
                onChange={(e) => setViewRequestId(e.target.value)}
                placeholder="Enter Withdrawal Request ID"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
                disabled={loadingRequestDetails}
              />
              <button
                onClick={handleViewWithdrawalRequest}
                disabled={loadingRequestDetails}
                className="w-full bg-cyan-600 hover:bg-cyan-700 disabled:bg-cyan-300 text-white font-semibold px-6 py-3 rounded-lg"
              >
                {loadingRequestDetails ? "Loading Request..." : "View Withdrawal Request"}
              </button>

              {withdrawalRequestDetails && (
                <div className="mt-6 p-5 bg-cyan-50 rounded-lg text-left">
                  <h3 className="text-lg font-bold text-gray-900 mb-4 text-center">
                    Withdrawal Request Information
                  </h3>
                  <div className="space-y-3 text-sm text-gray-700">
                    <p>
                      <strong>Group ID:</strong> {viewRequestGroupId}
                    </p>
                    <p>
                      <strong>Request ID:</strong> {viewRequestId}
                    </p>
                    <p className="break-all">
                      <strong>Requester:</strong> {withdrawalRequestDetails.requester}
                    </p>
                    <p className="break-all">
                      <strong>Recipient:</strong> {withdrawalRequestDetails.recipient}
                    </p>
                    <p>
                      <strong>Withdrawal Amount:</strong> {withdrawalRequestDetails.amount} ETH
                    </p>
                    <p>
                      <strong>Number of Approvals:</strong> {withdrawalRequestDetails.approvals}
                    </p>
                    <p>
                      <strong>Execution Status:</strong>{" "}
                      {withdrawalRequestDetails.executed ? "Executed" : "Not Executed"}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-8 border-t pt-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                View Savings Group Details
              </h2>
              <input
                type="number"
                min="1"
                value={searchGroupId}
                onChange={(e) => setSearchGroupId(e.target.value)}
                placeholder="Enter Group ID"
                className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900"
              />
              <button
                onClick={handleViewGroupDetails}
                disabled={loadingDetails}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold px-6 py-3 rounded-lg"
              >
                {loadingDetails ? "Loading Details..." : "View Group Details"}
              </button>
            </div>

            {groupDetails && (
              <div className="mt-6 p-5 bg-indigo-50 rounded-lg text-left">
                <h3 className="text-lg font-bold text-gray-900 mb-4 text-center">
                  Group Information
                </h3>
                <div className="space-y-3 text-sm text-gray-700">
                  <p><strong>Group ID:</strong> {searchGroupId}</p>
                  <p><strong>Group Name:</strong> {groupDetails.name}</p>
                  <p className="break-all">
                    <strong>Creator:</strong> {groupDetails.creator}
                  </p>
                  <p>
                    <strong>Total Savings:</strong> {groupDetails.totalSavings} ETH
                  </p>
                  <p>
                    <strong>Number of Members:</strong> {groupDetails.memberCount}
                  </p>
                </div>
              </div>
            )}
          </>
        )}

        {error && (
          <p className="mt-4 text-red-600 text-sm break-words">{error}</p>
        )}
      </div>
    </main>
  );
}
