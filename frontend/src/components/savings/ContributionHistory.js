import { formatDateTime, formatEth, shortAddress } from "./format";

export default function ContributionHistory({ contributions }) {
  if (contributions.length === 0) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">No contributions yet.</p>;
  }

  return (
    <ul className="divide-y divide-gray-100 dark:divide-gray-800">
      {contributions.map((c) => (
        <li
          key={c.txHash}
          className="flex items-center justify-between gap-3 py-2 text-sm"
        >
          <div className="min-w-0">
            <p
              className={`truncate text-gray-700 dark:text-gray-300 ${c.isMe ? "font-semibold" : "font-mono"}`}
              title={c.member}
            >
              {c.isMe ? "You" : shortAddress(c.member)}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">{formatDateTime(c.timestamp)}</p>
          </div>
          <span className="shrink-0 font-semibold tabular-nums text-green-700 dark:text-green-400">
            +{formatEth(c.amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}
