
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

    struct WithdrawalRequest {
        address requester;
        address recipient;
        uint256 amount;
        uint256 approvals;
        bool executed;
        bool exists;
    }

    uint256 private nextGroupId = 1;

    mapping(uint256 => Group) private groups;

    mapping(uint256 => mapping(address => bool))
        public isMember;

    mapping(uint256 => uint256)
        private nextRequestId;

    mapping(uint256 => mapping(uint256 => WithdrawalRequest))
        private withdrawalRequests;

    mapping(uint256 => mapping(uint256 => mapping(address => bool)))
        public hasApproved;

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
        uint256 amount
    );

    event WithdrawalApproved(
        uint256 indexed groupId,
        uint256 indexed requestId,
        address indexed approver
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

        emit ContributionMade(
            groupId,
            msg.sender,
            msg.value
        );
    }

    // Request a withdrawal
    function requestWithdrawal(
        uint256 groupId,
        uint256 amount,
        address payable recipient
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

        uint256 requestId = ++nextRequestId[groupId];

        withdrawalRequests[groupId][requestId] =
            WithdrawalRequest({
                requester: msg.sender,
                recipient: recipient,
                amount: amount,
                approvals: 0,
                executed: false,
                exists: true
            });

        emit WithdrawalRequested(
            groupId,
            requestId,
            msg.sender,
            recipient,
            amount
        );

        return requestId;
    }

    // Approve a withdrawal request
    function approveWithdrawal(
        uint256 groupId,
        uint256 requestId
    )
        external
        groupExists(groupId)
        onlyMember(groupId)
    {
        WithdrawalRequest storage request =
            withdrawalRequests[groupId][requestId];

        require(request.exists, "Request does not exist");
        require(!request.executed, "Already executed");

        require(
            !hasApproved[groupId][requestId][msg.sender],
            "Already approved"
        );

        hasApproved[groupId][requestId][msg.sender] = true;
        request.approvals++;

        emit WithdrawalApproved(
            groupId,
            requestId,
            msg.sender
        );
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

        uint256 requiredApprovals =
            groups[groupId].members.length / 2 + 1;

        require(
            request.approvals >= requiredApprovals,
            "Majority approval required"
        );

        require(
            request.amount <= groups[groupId].totalSavings,
            "Insufficient group savings"
        );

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
