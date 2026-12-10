import { formatEther } from "ethers";

// "1.2345 ETH" with at most 4 decimals, no trailing zeros.
export function formatEth(wei, { unit = true } = {}) {
  const [whole, fraction = ""] = formatEther(wei).split(".");
  const trimmed = fraction.slice(0, 4).replace(/0+$/, "");
  const value = trimmed ? `${whole}.${trimmed}` : whole;
  return unit ? `${value} ETH` : value;
}

export function shortAddress(address) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function formatDate(ms) {
  if (ms == null) return "—";
  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(ms) {
  if (ms == null) return "—";
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
