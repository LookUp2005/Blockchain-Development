
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.39;

contract SavingsGroup {

    struct Group {
        string name;
        address creator;
        uint256 totalSavings;
        address[] members;
        bool exists;
    }

    struct Contribution {
        address contributor;
        uint256 amount;
        uint256 timestamp;
    }

    struct WithdrawalRequest {
        address requester;
        address recipient;
        uint256 amount;
        uint256 approvals;
        bool executed;
        bool exists;
        // Withdrawal voting module (reason, rejection, cancellation, snapshot)
        string reason;
        uint256 rejections;
        uint256 eligibleVoters;     // member count when the request was made
        uint256 requiredApprovals;  // majority of eligibleVoters, fixed at request time
        uint256 createdAt;
        bool cancelled;
    }

    // Lifecycle of a withdrawal request
    enum WithdrawalStatus {
        Pending,   // collecting votes
        Approved,  // majority approved, ready to execute
        Rejected,  // majority can no longer be reached
        Executed,  // paid out
        Cancelled  // withdrawn by the requester
    }

    uint256 public constant MAX_REASON_LENGTH = 200;

    uint256 private nextGroupId = 1;

    mapping(uint256 => Group) private groups;

    mapping(uint256 => mapping(address => bool))
        public isMember;

    // 1-based position of each member in the group's member list.
    // Used to check whether a voter was already a member when a request was made.
    mapping(uint256 => mapping(address => uint256))
        private memberNumber;

    // Contribution records and per-member totals
    mapping(uint256 => Contribution[]) private contributions;

    mapping(uint256 => mapping(address => uint256))
        public memberContributions;

    mapping(uint256 => uint256)
        private nextRequestId;

    mapping(uint256 => mapping(uint256 => WithdrawalRequest))
        private withdrawalRequests;

    mapping(uint256 => mapping(uint256 => mapping(address => bool)))
        public hasApproved;

    mapping(uint256 => mapping(uint256 => mapping(address => bool)))
        public hasRejected;

    event GroupCreated(
        uint256 indexed groupId,
        string name,
        address indexed creator
    );

    event MemberJoined(
        uint256 indexed groupId,
        address indexed member
    );

    event ContributionMade(
        uint256 indexed groupId,
        address indexed member,
        uint256 amount
    );

    event WithdrawalRequested(
        uint256 indexed groupId,
        uint256 indexed requestId,
        address requester,
        address recipient,
        uint256 amount,
        string reason
    );

    // Emitted together with WithdrawalRequested: who may vote and how many
    // approvals are needed (fixed when the request is made).
    event WithdrawalVotingOpened(
        uint256 indexed groupId,
        uint256 indexed requestId,
        uint256 eligibleVoters,
        uint256 requiredApprovals
    );

    event WithdrawalApproved(
        uint256 indexed groupId,
        uint256 indexed requestId,
        address indexed approver
    );

    event WithdrawalRejected(
        uint256 indexed groupId,
        uint256 indexed requestId,
        address indexed rejecter
    );

    event WithdrawalCancelled(
        uint256 indexed groupId,
        uint256 indexed requestId,
        address indexed requester
    );

    event WithdrawalExecuted(
        uint256 indexed groupId,
        uint256 indexed requestId,
        address recipient,
        uint256 amount
    );

    modifier groupExists(uint256 groupId) {
        require(groups[groupId].exists, "Group does not exist");
        _;
    }

    modifier onlyMember(uint256 groupId) {
        require(isMember[groupId][msg.sender], "Not a group member");
        _;
    }

    // Create a new savings group
    function createGroup(
        string memory name
    ) external returns (uint256) {

        require(bytes(name).length > 0, "Group name is required");

        uint256 groupId = nextGroupId++;

        Group storage group = groups[groupId];

        group.name = name;
        group.creator = msg.sender;
        group.exists = true;

        group.members.push(msg.sender);
        isMember[groupId][msg.sender] = true;
        memberNumber[groupId][msg.sender] = group.members.length;

        emit GroupCreated(groupId, name, msg.sender);

        return groupId;
    }

    // Join an existing savings group
    function joinGroup(
        uint256 groupId
    ) external groupExists(groupId) {

        require(!isMember[groupId][msg.sender], "Already a member");

        groups[groupId].members.push(msg.sender);
        isMember[groupId][msg.sender] = true;
        memberNumber[groupId][msg.sender] = groups[groupId].members.length;

        emit MemberJoined(groupId, msg.sender);
    }

    // Contribute ETH to a savings group
    function contribute(
        uint256 groupId
    )
        external
        payable
        groupExists(groupId)
        onlyMember(groupId)
    {
        require(msg.value > 0, "Contribution must be greater than zero");

        groups[groupId].totalSavings += msg.value;
        memberContributions[groupId][msg.sender] += msg.value;

        contributions[groupId].push(
            Contribution({
                contributor: msg.sender,
                amount: msg.value,
                timestamp: block.timestamp
            })
        );

        emit ContributionMade(
            groupId,
            msg.sender,
            msg.value
        );
    }

    // Retrieve the total contribution made by a specific member
    function getMyContribution(
        uint256 groupId,
        address member
    ) external view groupExists(groupId) returns (uint256) {
        return memberContributions[groupId][member];
    }

    // Retrieve the number of contributions recorded for a group
    function getContributionCount(
        uint256 groupId
    ) external view groupExists(groupId) returns (uint256) {
        return contributions[groupId].length;
    }

    // Retrieve one contribution record by its zero-based index
    function getContribution(
        uint256 groupId,
        uint256 index
    ) external view groupExists(groupId) returns (
        address contributor,
        uint256 amount,
        uint256 timestamp
    ) {
        require(index < contributions[groupId].length, "Invalid contribution index");
        Contribution storage contribution = contributions[groupId][index];
        return (
            contribution.contributor,
            contribution.amount,
            contribution.timestamp
        );
    }

    // ------------------------------------------------------------------
    // Withdrawal request management, voting and approval
    // ------------------------------------------------------------------

    // Request a withdrawal. The voter list and the majority needed are
    // fixed now, so members who join later cannot change the outcome.
    function requestWithdrawal(
        uint256 groupId,
        uint256 amount,
        address payable recipient,
        string calldata reason
    )
        external
        groupExists(groupId)
        onlyMember(groupId)
        returns (uint256)
    {
        require(amount > 0, "Amount must be greater than zero");

        require(
            amount <= groups[groupId].totalSavings,
            "Insufficient group savings"
        );

        require(recipient != address(0), "Invalid recipient");

        require(bytes(reason).length > 0, "Reason is required");
        require(
            bytes(reason).length <= MAX_REASON_LENGTH,
            "Reason is too long"
        );

        return _createRequest(groupId, amount, recipient, reason);
    }

    // Stores a new request (split out of requestWithdrawal to keep the
    // stack small) and snapshots the voters and the majority needed.
    function _createRequest(
        uint256 groupId,
        uint256 amount,
        address recipient,
        string calldata reason
    ) private returns (uint256 requestId) {
        requestId = ++nextRequestId[groupId];

        WithdrawalRequest storage request =
            withdrawalRequests[groupId][requestId];

        request.requester = msg.sender;
        request.recipient = recipient;
        request.amount = amount;
        request.exists = true;
        request.reason = reason;
        request.eligibleVoters = groups[groupId].members.length;
        request.requiredApprovals = request.eligibleVoters / 2 + 1;
        request.createdAt = block.timestamp;

        emit WithdrawalRequested(
            groupId,
            requestId,
            msg.sender,
            recipient,
            amount,
            reason
        );

        emit WithdrawalVotingOpened(
            groupId,
            requestId,
            request.eligibleVoters,
            request.requiredApprovals
        );
    }

    // Shared checks for approve / reject
    function _checkCanVote(
        uint256 groupId,
        uint256 requestId
    ) private view returns (WithdrawalRequest storage request) {
        request = withdrawalRequests[groupId][requestId];

        require(request.exists, "Request does not exist");
        require(!request.executed, "Already executed");
        require(!request.cancelled, "Request was cancelled");
        require(
            memberNumber[groupId][msg.sender] <= request.eligibleVoters,
            "Joined after the request was made"
        );
        require(
            !hasApproved[groupId][requestId][msg.sender],
            "Already approved"
        );
        require(
            !hasRejected[groupId][requestId][msg.sender],
            "Already rejected"
        );
        require(
            _status(request) == WithdrawalStatus.Pending,
            "Voting is closed"
        );
    }

    // Approve a withdrawal request (one vote per member)
    function approveWithdrawal(
        uint256 groupId,
        uint256 requestId
    )
        external
        groupExists(groupId)
        onlyMember(groupId)
    {
        WithdrawalRequest storage request =
            _checkCanVote(groupId, requestId);

        hasApproved[groupId][requestId][msg.sender] = true;
        request.approvals++;

        emit WithdrawalApproved(
            groupId,
            requestId,
            msg.sender
        );
    }

    // Reject a withdrawal request (one vote per member)
    function rejectWithdrawal(
        uint256 groupId,
        uint256 requestId
    )
        external
        groupExists(groupId)
        onlyMember(groupId)
    {
        WithdrawalRequest storage request =
            _checkCanVote(groupId, requestId);

        hasRejected[groupId][requestId][msg.sender] = true;
        request.rejections++;

        emit WithdrawalRejected(
            groupId,
            requestId,
            msg.sender
        );
    }

    // The requester can cancel a request that is still open
    function cancelWithdrawal(
        uint256 groupId,
        uint256 requestId
    )
        external
        groupExists(groupId)
    {
        WithdrawalRequest storage request =
            withdrawalRequests[groupId][requestId];

        require(request.exists, "Request does not exist");
        require(
            request.requester == msg.sender,
            "Only the requester can cancel"
        );
        require(!request.executed, "Already executed");
        require(!request.cancelled, "Request was cancelled");

        request.cancelled = true;

        emit WithdrawalCancelled(groupId, requestId, msg.sender);
    }

    // Execute an approved withdrawal
    function executeWithdrawal(
        uint256 groupId,
        uint256 requestId
    )
        external
        groupExists(groupId)
    {
        WithdrawalRequest storage request =
            withdrawalRequests[groupId][requestId];

        require(request.exists, "Request does not exist");
        require(!request.executed, "Already executed");
        require(!request.cancelled, "Request was cancelled");

        require(
            request.approvals >= request.requiredApprovals,
            "Majority approval required"
        );

        require(
            request.amount <= groups[groupId].totalSavings,
            "Insufficient group savings"
        );

        // Effects before the external call (checks-effects-interactions)
        request.executed = true;
        groups[groupId].totalSavings -= request.amount;

        (bool success, ) = payable(request.recipient).call{
            value: request.amount
        }("");

        require(success, "Withdrawal transfer failed");

        emit WithdrawalExecuted(
            groupId,
            requestId,
            request.recipient,
            request.amount
        );
    }

    // Status rules:
    // Approved when approvals reach the majority;
    // Rejected when so many members rejected that the majority is impossible.
    function _status(
        WithdrawalRequest storage request
    ) private view returns (WithdrawalStatus) {
        if (request.executed) return WithdrawalStatus.Executed;
        if (request.cancelled) return WithdrawalStatus.Cancelled;
        if (request.approvals >= request.requiredApprovals) {
            return WithdrawalStatus.Approved;
        }
        if (
            request.rejections >
            request.eligibleVoters - request.requiredApprovals
        ) {
            return WithdrawalStatus.Rejected;
        }
        return WithdrawalStatus.Pending;
    }

    // Number of withdrawal requests ever made in a group (IDs are 1..count)
    function getWithdrawalCount(
        uint256 groupId
    ) external view groupExists(groupId) returns (uint256) {
        return nextRequestId[groupId];
    }

    // Voting details of a withdrawal request
    function getWithdrawalVoting(
        uint256 groupId,
        uint256 requestId
    )
        external
        view
        groupExists(groupId)
        returns (
            string memory reason,
            uint256 rejections,
            uint256 eligibleVoters,
            uint256 requiredApprovals,
            uint256 createdAt,
            WithdrawalStatus status
        )
    {
        WithdrawalRequest storage request =
            withdrawalRequests[groupId][requestId];

        require(request.exists, "Request does not exist");

        return (
            request.reason,
            request.rejections,
            request.eligibleVoters,
            request.requiredApprovals,
            request.createdAt,
            _status(request)
        );
    }

    // Retrieve group information
    function getGroupDetails(
        uint256 groupId
    )
        external
        view
        groupExists(groupId)
        returns (
            string memory name,
            address creator,
            uint256 totalSavings,
            uint256 memberCount
        )
    {
        Group storage group = groups[groupId];

        return (
            group.name,
            group.creator,
            group.totalSavings,
            group.members.length
        );
    }

    // Retrieve group members
    function getGroupMembers(
        uint256 groupId
    )
        external
        view
        groupExists(groupId)
        returns (address[] memory)
    {
        return groups[groupId].members;
    }

    // Retrieve a withdrawal request
    function getWithdrawalRequest(
        uint256 groupId,
        uint256 requestId
    )
        external
        view
        groupExists(groupId)
        returns (
            address requester,
            address recipient,
            uint256 amount,
            uint256 approvals,
            bool executed
        )
    {
        WithdrawalRequest storage request =
            withdrawalRequests[groupId][requestId];

        require(request.exists, "Request does not exist");

        return (
            request.requester,
            request.recipient,
            request.amount,
            request.approvals,
            request.executed
        );
    }
}
