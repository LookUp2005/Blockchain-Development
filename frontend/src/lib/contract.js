import { BrowserProvider, Contract, JsonRpcProvider } from "ethers";
import SavingsGroupArtifact from "./SavingsGroup.json";

// Address of the deployed SavingsGroup contract
export const CONTRACT_ADDRESS =
  "0x5FbDB2315678afecb367f032d93F642f64180aa3";

// Local Hardhat node, used for read-only calls (no MetaMask popup)
export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545";

let readProvider;

export function getReadProvider() {
  if (!readProvider) {
    readProvider = new JsonRpcProvider(RPC_URL, 31337, {
      staticNetwork: true,
    });
    readProvider.pollingInterval = 2000;
  }
  return readProvider;
}

// Read-only SavingsGroup contract (views and event queries only)
export function getReadOnlyContract() {
  return new Contract(
    CONTRACT_ADDRESS,
    SavingsGroupArtifact.abi,
    getReadProvider()
  );
}

// Connect MetaMask wallet
export async function connectWallet() {
  if (!window.ethereum) {
    throw new Error("MetaMask is not installed.");
  }

  const accounts = await window.ethereum.request({
    method: "eth_requestAccounts",
  });

  const chainId = await window.ethereum.request({
    method: "eth_chainId",
  });

  if (Number(chainId) !== 31337) {
    throw new Error("Please switch MetaMask to Hardhat Local.");
  }

  const provider = new BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();

  return {
    address: accounts[0],
    signer,
  };
}

// Get the SavingsGroup smart contract
export async function getSavingsGroupContract() {
  const { signer } = await connectWallet();

  const contract = new Contract(
    CONTRACT_ADDRESS,
    SavingsGroupArtifact.abi,
    signer
  );

  return contract;
}