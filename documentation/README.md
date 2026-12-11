# Family Savings Wallet — Blockchain Group Savings System

A decentralised group savings wallet. Members pool ETH into shared savings groups on an Ethereum smart contract, and money can only leave a group when a majority of its members approve. A web app handles user accounts, wallet linking and all interaction with the contract.

---

## Contents

1. [System overview](#1-system-overview)
2. [Technology stack](#2-technology-stack)
3. [Project structure](#3-project-structure)
4. [Setup guide](#4-setup-guide)
5. [System features](#5-system-features)
6. [Smart contract reference](#6-smart-contract-reference)
7. [API reference](#7-api-reference)
8. [Troubleshooting](#8-troubleshooting)

---

## 1. System overview

The system has three parts:

| Part | Role |
|---|---|
| **Smart contract** (`SavingsGroup.sol`) | Holds the pooled ETH and enforces the rules: who is a member, contributions, withdrawal requests, majority voting and payouts. |
| **Web app** (Next.js) | The user interface plus server API routes for registration, login and wallet linking. Talks to the contract through MetaMask (for transactions) and a read-only RPC connection (for viewing data). |
| **Database** (PostgreSQL) | Stores user accounts and linked wallet addresses — data that should not be public or permanent on a blockchain. |

**What is stored where**

- **On the blockchain:** groups, members, contributions, withdrawal requests, approvals and payouts — everything involving money.
- **In PostgreSQL:** user name, email, hashed password, linked wallet address, and one-time wallet verification codes.

Account data is kept off-chain because everything on a blockchain is public and permanent, and every write costs gas.

---

## 2. Technology stack

| Layer | Technology | Version |
|---|---|---|
| Smart contract | Solidity | 0.8.39 |
| Contract framework | Hardhat | 3.24 |
| Frontend framework | Next.js (App Router) / React | 16.5 / 19.3 |
| Styling | Tailwind CSS | 4.3 |
| Blockchain library | ethers.js | 6.17 |
| Database | PostgreSQL + Prisma ORM | Postgres 16+ / Prisma 7.10 |
| Authentication | bcrypt password hashing + signed JWT session cookie (`jose`) | |
| Wallet | MetaMask browser extension | |
| Runtime | Node.js | 22 |

---

## 3. Project structure

```
Blockchain-Development/
├── blockchain/                    Hardhat project
│   ├── contracts/SavingsGroup.sol   The smart contract
│   ├── scripts/deploy.ts            Deploys the contract
│   ├── scripts/seed.ts              Adds demo data (development only)
│   ├── test/SavingsGroup.ts         Contract tests
│   └── hardhat.config.ts
│
└── frontend/                      Next.js web app + API
    ├── prisma/schema.prisma         Database tables
    ├── prisma/migrations/           Database migrations
    └── src/
        ├── app/
        │   ├── page.js              Home: wallet, groups, contributions, withdrawals
        │   ├── login/ register/     Account pages
        │   ├── savings/page.js      Savings dashboard
        │   ├── withdrawals/page.js  Withdrawal requests and voting
        │   └── api/                 Server routes (auth, wallet linking, member names)
        ├── components/savings/      Dashboard components
        └── lib/
            ├── contract.js          Contract address, MetaMask + read-only connections
            ├── SavingsGroup.json    Contract ABI (copied from Hardhat artifacts)
            ├── savings.js           Reads dashboard data from the chain
            ├── session.js           Login sessions
            └── prisma.js            Database client
```

---

## 4. Setup guide

### 4.1 Prerequisites

Install these first:

- **Node.js 22** (includes npm) — https://nodejs.org
- **PostgreSQL 16 or newer** — https://www.postgresql.org/download/ (keep the default port **5432** and note the password you set for the `postgres` user)
- **MetaMask** browser extension — https://metamask.io

> **Windows note:** if PowerShell says *"running scripts is disabled on this system"*, type `npx.cmd` / `npm.cmd` instead of `npx` / `npm` in every command below.

### 4.2 Install dependencies

From the project root:

```bash
cd blockchain
npm install
cd ../frontend
npm install
```

### 4.3 Create the database

Open **SQL Shell (psql)** (or any PostgreSQL client), log in as `postgres`, and run:

```sql
CREATE DATABASE family_savings;
```

### 4.4 Configure environment variables

Create the file **`frontend/.env`**:

```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/family_savings"
SESSION_SECRET="a-long-random-string"
```

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string. Use a password without `@ # /` characters, or URL-encode them. |
| `SESSION_SECRET` | Yes | Key used to sign login session cookies. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NEXT_PUBLIC_RPC_URL` | No | Blockchain RPC used by the savings dashboard. Defaults to `http://127.0.0.1:8545`. |

### 4.5 Create the database tables

```bash
cd frontend
npx prisma migrate deploy
npx prisma generate
```

`migrate deploy` should report **2 migrations applied** (creates the `User` and `WalletChallenge` tables).

### 4.6 Start the local blockchain

In a **new terminal** (leave it running):

```bash
cd blockchain
npx hardhat node
```

This starts a local Ethereum network at `http://127.0.0.1:8545` (chain ID **31337**) and prints 20 test accounts with 10,000 test ETH each, including their private keys.

### 4.7 Deploy the smart contract

In a **second terminal**:

```bash
cd blockchain
npx hardhat run scripts/deploy.ts --network localhost
```

On a fresh node the contract is deployed to:

```
0x5FbDB2315678afecb367f032d93F642f64180aa3
```

This is the address configured in `frontend/src/lib/contract.js`. If your deployment prints a different address, update `CONTRACT_ADDRESS` in that file.

**Optional — demo data:** to fill the chain with two example groups, contributions and withdrawals:

```bash
npx hardhat run scripts/seed.ts --network localhost
```

> **After changing the contract:** run `npx hardhat compile`, then copy the new ABI to the frontend (from the project root):
> `cp blockchain/artifacts/contracts/SavingsGroup.sol/SavingsGroup.json frontend/src/lib/SavingsGroup.json`

### 4.8 Start the web app

In a **third terminal** (leave it running):

```bash
cd frontend
npm run dev
```

Open **http://localhost:3000**.

### 4.9 Configure MetaMask

1. **Add the network** (the Hardhat node must be running): Networks → Add network → Add manually

   | Field | Value |
   |---|---|
   | Network name | Hardhat Local |
   | RPC URL | `http://127.0.0.1:8545` |
   | Chain ID | `31337` |
   | Currency symbol | ETH |

   If MetaMask says the chain ID is already in use, edit its built-in **Localhost 8545** network instead.

2. **Import a test account:** Add account → Import account → paste a private key printed by `npx hardhat node` (Account #0 is the one used by the demo data).

> These keys are public test keys. Never send real ETH to them.

### 4.10 Run the contract tests (optional)

```bash
cd blockchain
npx hardhat test
```

### 4.11 Every time you restart

Restarting `npx hardhat node` erases the local blockchain. Each time:

1. Run the deploy script again (and the seed script if you want demo data).
2. In MetaMask: Settings → Advanced → **Clear activity tab data**, otherwise transactions fail with a nonce error.

---

## 5. System features

### 5.1 User accounts

- **Register** with name, email and password. The server validates input (all fields required, valid email, name ≤ 100 characters, password ≥ 8 characters) and rejects duplicate emails.
- Passwords are **hashed with bcrypt**; plain-text passwords are never stored.
- **Login** creates a session stored in an **HTTP-only signed cookie** (JWT, valid 7 days), so it cannot be read by page scripts.
- **Logout** clears the session. Pages that need an account redirect to the login page when there is no session.

### 5.2 Secure wallet linking

A user links their MetaMask wallet to their account by proving they own it:

1. The app asks MetaMask for the wallet address (and checks it is on chain ID 31337).
2. The server creates a **one-time random code (nonce)** that expires after **5 minutes**.
3. MetaMask asks the user to **sign a message** containing the code. Signing costs nothing and authorises no transaction.
4. The server verifies the signature, checks the code has not expired or been used, and links the wallet.

Each wallet can be linked to only one account. Users can **unlink** their wallet at any time.

### 5.3 Savings groups

- **Create a group** with a name. The creator becomes its first member. The new group ID is shown after the transaction confirms.
- **Join a group** by its ID. A wallet cannot join the same group twice.
- **View group details:** name, creator, total savings and member count.

### 5.4 Contribution management

- Members **contribute ETH** to a group. Only members can contribute, and the amount must be greater than zero.
- The contract records every contribution (contributor, amount, timestamp) and keeps each member's running total, readable with `getMyContribution`, `getContributionCount` and `getContribution`.
- Every contribution emits a `ContributionMade` event.

### 5.5 Withdrawal request management (`/withdrawals`)

Open **Manage withdrawals & voting →** on the home page (or **Vote / request →** on the dashboard).

- Pick one of your groups with the group tabs. The page shows the group balance and how many approvals a request needs.
- **Request a withdrawal** with an **amount**, a **recipient** (defaults to your own wallet) and a **reason** (required, max 200 characters, stored on-chain so every member sees why the money is needed).
- Input is checked before MetaMask opens: amount > 0 and not above the group balance, valid address, reason present. The contract checks the same rules again.
- The page checks that MetaMask is using the **same wallet that is linked to your account**, so votes are never cast from another address.
- The requester can **cancel** a request while it is still open (pending or approved but not paid).
- Requests are listed newest first with filters: **Open**, **Needs my vote**, **Closed**, **All**.
- Each request shows the reason, requester, recipient, time, a green/red vote bar, and the names of members who approved and rejected.
- **Member names come from PostgreSQL**: the page sends the wallet addresses it shows to `POST /api/members/names`, which returns the display names of registered users with those linked wallets (only names, never emails). Unknown wallets show a short address.
- The list **updates live** when any member votes, through the same block listener as the dashboard.

### 5.6 Withdrawal voting and approval

- Members vote **Approve** or **Reject**, one vote per member per request. A member cannot change or repeat their vote.
- **Snapshot at request time:** when a request is made the contract records how many members the group had (`eligibleVoters`) and the majority needed (`floor(eligibleVoters ÷ 2) + 1`). Members who join later **cannot vote** on that request and **cannot change the majority**. This closes a loophole where adding members could block or rig a pending payout.
- **Status** (computed by the contract and shown in the app):

  | Status | When |
  |---|---|
  | Awaiting votes (`Pending`) | Still collecting votes |
  | Ready to execute (`Approved`) | Approvals reached the majority |
  | Rejected | So many members rejected that the majority can no longer be reached (e.g. 2 rejections out of 3) |
  | Paid out (`Executed`) | ETH sent to the recipient |
  | Cancelled | The requester withdrew it |

- Once approved, **anyone** in the app can press **Execute payout**. The contract checks the group still has enough savings, updates the balance first, then sends the ETH (checks-effects-interactions), and the request can never be paid twice.
- Voting on a closed request, executing a rejected or cancelled request, or cancelling someone else's request is rejected by the contract with a clear error message, which the app displays.

### 5.7 Savings dashboard (`/savings`)

A read-only overview of every group the logged-in user belongs to, open from **View savings dashboard →** on the home page.

- **Summary cards:** total saved across my groups, my total contributions, number of groups, and how many withdrawal requests are waiting for my vote (highlighted when above zero).
- **Group tabs** to switch between groups, with a badge for pending votes.
- **Balance-over-time chart:** the group's balance after every contribution and payout.
- **Member breakdown:** each member's total contribution and share of the group, with the user and the creator labelled.
- **Contribution history:** newest first, with contributor, amount and time.
- **Withdrawal list:** each request's amount, recipient, requester, status (*Awaiting votes*, *Ready to execute*, *Paid out*), approval progress and whether the user has voted.
- **Live updates:** the page refreshes automatically when a new block is mined, so new contributions or votes appear within seconds. A **Refresh** button is also available.
- **No MetaMask popups:** the dashboard only reads data, through a direct read-only connection to the blockchain.
- **Clear error messages** when the blockchain is not running, the contract is not deployed, no wallet is linked, or the user is not in any group.
- **Theme switch:** system, light or dark mode (icon buttons in the header); the choice is remembered in the browser.
- **Responsive layout** for phones and desktops.

All dashboard figures are computed from the contract's events and view functions, so they always match what is on the chain.

---

## 6. Smart contract reference

**Contract:** `blockchain/contracts/SavingsGroup.sol`

### Write functions (transactions)

| Function | Who can call | Description |
|---|---|---|
| `createGroup(string name)` → `groupId` | Anyone | Creates a group; caller becomes first member. |
| `joinGroup(uint256 groupId)` | Non-members | Adds the caller to the group. |
| `contribute(uint256 groupId)` *payable* | Members | Adds the sent ETH to the group's savings. |
| `requestWithdrawal(uint256 groupId, uint256 amount, address recipient, string reason)` → `requestId` | Members | Opens a withdrawal request; snapshots eligible voters and the majority. |
| `approveWithdrawal(uint256 groupId, uint256 requestId)` | Members eligible for that request | Casts one approval vote. |
| `rejectWithdrawal(uint256 groupId, uint256 requestId)` | Members eligible for that request | Casts one rejection vote. |
| `cancelWithdrawal(uint256 groupId, uint256 requestId)` | The requester | Cancels an open request. |
| `executeWithdrawal(uint256 groupId, uint256 requestId)` | Anyone | Pays out a request that has majority approval. |

### Read functions (free)

| Function | Returns |
|---|---|
| `getGroupDetails(groupId)` | name, creator, totalSavings, memberCount |
| `getGroupMembers(groupId)` | list of member addresses |
| `getWithdrawalRequest(groupId, requestId)` | requester, recipient, amount, approvals, executed |
| `getWithdrawalVoting(groupId, requestId)` | reason, rejections, eligibleVoters, requiredApprovals, createdAt, status (0 Pending, 1 Approved, 2 Rejected, 3 Executed, 4 Cancelled) |
| `getWithdrawalCount(groupId)` | number of requests in the group (IDs are 1 … count) |
| `getMyContribution(groupId, member)` | that member's total contribution |
| `getContributionCount(groupId)` | number of contributions |
| `getContribution(groupId, index)` | contributor, amount, timestamp |
| `isMember(groupId, address)` | true / false |
| `hasApproved(groupId, requestId, address)` | true / false |
| `hasRejected(groupId, requestId, address)` | true / false |

### Events

| Event | Emitted when |
|---|---|
| `GroupCreated(groupId, name, creator)` | A group is created |
| `MemberJoined(groupId, member)` | Someone joins |
| `ContributionMade(groupId, member, amount)` | ETH is contributed |
| `WithdrawalRequested(groupId, requestId, requester, recipient, amount, reason)` | A withdrawal is requested |
| `WithdrawalVotingOpened(groupId, requestId, eligibleVoters, requiredApprovals)` | Emitted with every request: the voting snapshot |
| `WithdrawalApproved(groupId, requestId, approver)` | A member approves |
| `WithdrawalRejected(groupId, requestId, rejecter)` | A member rejects |
| `WithdrawalCancelled(groupId, requestId, requester)` | The requester cancels |
| `WithdrawalExecuted(groupId, requestId, recipient, amount)` | A withdrawal is paid out |

### Tests

`blockchain/test/SavingsGroup.ts` contains 24 tests covering group creation and joining, contributions, majority-approved withdrawals, and rejection of invalid actions (non-member contributions and votes, double votes, double joins, zero contributions, over-limit withdrawals, invalid recipients, execution without majority, and double execution).

The **Withdrawal voting** test group adds: reason stored and majority snapshot, missing / too-long reason, Approved and Rejected status, one vote per member across approve and reject, late joiners cannot vote or change the majority, cancel by the requester only, no cancel after payout, and the reject / cancel events.

---

## 7. API reference

All routes are in `frontend/src/app/api/` and exchange JSON.

| Method & route | Login needed | Description |
|---|---|---|
| `POST /api/register` | No | Create an account (`name`, `email`, `password`). |
| `POST /api/login` | No | Log in (`email`, `password`); sets the session cookie. |
| `POST /api/logout` | No | Clears the session cookie. |
| `GET /api/me` | Yes | Current user: id, name, email, linked wallet address. |
| `POST /api/wallet/challenge` | Yes | Creates a one-time code and the message to sign (`address`). |
| `POST /api/wallet/link` | Yes | Verifies the signature and links the wallet (`address`, `nonce`, `signature`). |
| `POST /api/wallet/unlink` | Yes | Removes the linked wallet. |
| `POST /api/members/names` | Yes | Display names for wallet addresses (`addresses`, max 100). Returns `{ names: { "0xabc…": "Alice" } }` for registered users only. |

---

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| *"running scripts is disabled on this system"* (PowerShell) | Use `npx.cmd` / `npm.cmd`. |
| MetaMask cannot add the network | Start `npx hardhat node` first — MetaMask contacts the RPC URL when saving. |
| *"Please switch MetaMask to Hardhat Local"* | Select the Hardhat Local network (chain ID 31337) in MetaMask. |
| Dashboard: *"Can't reach the local blockchain"* | Start `npx hardhat node`. |
| Dashboard: *"contract isn't deployed"* | The node was restarted — run the deploy script again. |
| MetaMask transaction fails after restarting the node | MetaMask → Settings → Advanced → Clear activity tab data. |
| Login or register fails with a server error | Check `frontend/.env`, that PostgreSQL is running, and that `npx prisma migrate deploy` succeeded. |
| *"Can't resolve '../generated/prisma/client'"* | Run `npx prisma generate` in `frontend/`. |
| Port already in use (3000 or 8545) | Close the old terminal that is still running the server. |
