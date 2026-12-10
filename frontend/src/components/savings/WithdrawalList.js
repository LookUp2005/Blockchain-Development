import { formatDateTime, formatEth, shortAddress } from "./format";

const STATUS = {
  executed: { label: "Paid out", className: "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300" },
  ready: { label: "Ready to execute", className: "bg-green-100 dark:bg-green-900/50 text-green-800 dark:text-green-300" },
  pending: { label: "Awaiting votes", className: "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300" },
};

export default function WithdrawalList({ withdrawals }) {
  if (withdrawals.length === 0) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">No withdrawal requests yet.</p>;
  }

  return (
    <ul className="space-y-3">
      {withdrawals.map((w) => {
        const status = STATUS[w.status];
        const progress = Math.min(100, (w.approvals / w.neededApprovals) * 100);

        return (
          <li
            key={w.requestId.toString()}
            className="rounded-lg border border-gray-200 dark:border-gray-700 p-3 text-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-gray-900 dark:text-gray-100">
                #{w.requestId.toString()} · {formatEth(w.amount)}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${status.className}`}
              >
                {status.label}
              </span>
            </div>

            <p className="mt-1 text-gray-600 dark:text-gray-400">
              To{" "}
              <span className="font-mono" title={w.recipient}>
                {shortAddress(w.recipient)}
              </span>
              , requested by{" "}
              <span className="font-mono" title={w.requester}>
                {shortAddress(w.requester)}
              </span>
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {formatDateTime(w.requestedAt)}
              {w.executedAt && ` · paid ${formatDateTime(w.executedAt)}`}
            </p>

            {w.status !== "executed" && (
              <div className="mt-2">
                <div className="flex justify-between text-xs text-gray-600 dark:text-gray-400">
                  <span>
                    {w.approvals} of {w.neededApprovals} approvals
                  </span>
                  <span
                    className={
                      w.approvedByMe ? "text-green-700 dark:text-green-400" : "font-semibold text-amber-700 dark:text-amber-400"
                    }
                  >
                    {w.approvedByMe ? "You approved" : "Your vote needed"}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                  <div
                    className="h-full rounded-full bg-green-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
