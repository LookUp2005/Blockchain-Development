import { formatEth, shortAddress } from "./format";

export default function MemberBreakdown({ members }) {
  return (
    <ul className="space-y-3">
      {members.map((m) => (
        <li key={m.address}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="flex min-w-0 flex-wrap items-center gap-1">
              <span className="font-mono text-gray-700 dark:text-gray-300" title={m.address}>
                {shortAddress(m.address)}
              </span>
              {m.isMe && (
                <span className="rounded bg-blue-100 dark:bg-blue-900/50 px-1.5 py-0.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
                  You
                </span>
              )}
              {m.isCreator && (
                <span className="rounded bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 text-xs text-gray-600 dark:text-gray-400">
                  Creator
                </span>
              )}
            </span>
            <span className="shrink-0 tabular-nums text-gray-900 dark:text-gray-100">
              {formatEth(m.total)}
              <span className="ml-2 text-gray-500 dark:text-gray-400">{m.share}%</span>
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
            <div
              className={`h-full rounded-full ${m.isMe ? "bg-blue-600" : "bg-gray-400 dark:bg-gray-500"}`}
              style={{ width: `${m.share}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
