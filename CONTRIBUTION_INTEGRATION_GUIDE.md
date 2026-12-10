# Contribution Management Integration

This update extends the existing `SavingsGroup` contract and the existing Next.js page. It does not replace the create-group, join-group, or withdrawal flows.

## Files changed

- `blockchain/contracts/SavingsGroup.sol`
  - Adds a `Contribution` record containing contributor, amount, and timestamp.
  - Adds per-member cumulative contribution storage.
  - Updates `contribute()` to update the member total and append a history record.
  - Adds `getMyContribution()`, `getContributionCount()`, and `getContribution()` read functions.
- `frontend/src/app/page.js`
  - Adds contribution status, group total, personal total, contribution history, transaction hash, and block number display.
  - Keeps existing group creation/join and withdrawal request/approval/execution sections.
- `frontend/src/lib/SavingsGroup.json`
  - The ABI includes the three new read functions. Its bytecode metadata is not a substitute for recompilation; regenerate this artifact as described below before deployment.

## Important: compile, copy ABI artifact, and redeploy

The Solidity contract has changed. The old deployed contract does not contain the new functions. Do not continue using the old deployment.

1. Open a terminal in `Blockchain-Development-main/blockchain`.
2. Compile:

   ```bash
   npx hardhat compile
   ```

3. Start a local node in a separate terminal from the same `blockchain` folder:

   ```bash
   npx hardhat node
   ```

4. In another terminal, deploy the updated contract:

   ```bash
   npx hardhat run scripts/deploy.ts --network localhost
   ```

5. Copy the new address printed by the deployment script.
6. Copy the freshly generated artifact to the frontend. From the project root, run in PowerShell:

   ```powershell
   Copy-Item .\blockchain\artifacts\contracts\SavingsGroup.sol\SavingsGroup.json .\frontend\src\lib\SavingsGroup.json -Force
   ```

7. Open `frontend/src/lib/contract.js` and replace `CONTRACT_ADDRESS` with the new deployed address. Keep the ABI import as it is.
8. Start the frontend in a separate terminal:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

9. Connect MetaMask to Hardhat Localhost (RPC `http://127.0.0.1:8545`, Chain ID `31337`). Use only a local Hardhat test account.

## Testing the contribution module

1. Connect the account that creates a group.
2. Create a savings group or select an existing Group ID.
3. If using another account, join that group first.
4. Enter the Group ID and contribution amount in ETH, then click **Contribute**.
5. Confirm the transaction in MetaMask.
6. Click **View Contribution Summary & History** if the summary does not already refresh.
7. Verify Group Total Savings, My Total Contribution, contributor address, amount, timestamp, transaction hash, and block number.

## Notes

- A contribution is accepted only from a group member and must be greater than zero.
- `Contribution History` is read from contract storage. Transaction hash and block number are matched from the `ContributionMade` event logs.
- This project uses local Hardhat test ETH. Do not use real funds for coursework testing.
- The existing withdrawal functionality remains in the contract and frontend; it has not been rewritten in this integration.
