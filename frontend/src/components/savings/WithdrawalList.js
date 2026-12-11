import { formatDateTime, formatEth, shortAddress } from "./format";

export const WITHDRAWAL_STATUS = {
  executed: { label: "Paid out", className: "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300" },
  ready: { label: "Ready to execute", className: "bg-green-100 dark:bg-green-900/50 text-green-800 dark:text-green-300" },
  pending: { label: "Awaiting votes", className: "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300" },
  rejected: { label: "Rejected", className: "bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-300" },
  cancelled: { label: "Cancelled", className: "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 line-through" },
};

// Name from the database if known, otherwise a short address.
function who(address, names) {
  const name = names?.[address.toLowerCase()];
  return name ? `${name} (${shortAddress(address)})` : shortAddress(address);
}

function myVoteLabel(w) {
  if (w.approvedByMe) return { text: "You approved", className: "text-green-700 dark:text-green-400" };
  if (w.rejectedByMe) return { text: "You rejected", className: "text-red-700 dark:text-red-400" };
  if (w.canVote) return { text: "Your vote needed", className: "font-semibold text-amber-700 dark:text-amber-400" };
  return { text: "Not eligible to vote", className: "text-gray-500 dark:text-gray-400" };
}

const btn =
  "rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed";

/**
 * Withdrawal requests for one group.
 * - Read-only on the dashboard (no `onAction`).
 * - With `onAction(action, requestId)` it shows Approve / Reject / Execute / Cancel buttons.
 */
export default function WithdrawalList({ withdrawals, names, onAction, busy }) {
  if (withdrawals.length === 0) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">No withdrawal requests yet.</p>;
  }

  return (
    <ul className="space-y-3">
      {withdrawals.map((w) => {
        const status = WITHDRAWAL_STATUS[w.status];
        const id = w.requestId.toString();
        const approvePct = Math.min(100, (w.approvals / w.eligibleVoters) * 100);
        const rejectPct = Math.min(100 - approvePct, (w.rejections / w.eligibleVoters) * 100);
        const vote = myVoteLabel(w);
        const isBusy = (action) => busy === `${action}-${id}`;
        const anyBusy = Boolean(busy);
        const open = w.status === "pending" || w.status === "ready";

        return (
          <li
            key={id}
            className="rounded-lg border border-gray-200 dark:border-gray-700 p-3 text-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-gray-900 dark:text-gray-100">
                #{id} · {formatEth(w.amount)}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${status.className}`}
              >
                {status.label}
              </span>
            </div>

            {w.reason && (
              <p className="mt-1 italic text-gray-800 dark:text-gray-200 break-words">
                &ldquo;{w.reason}&rdquo;
              </p>
            )}

            <p className="mt-1 text-gray-600 dark:text-gray-400">
              To <span title={w.recipient}>{who(w.recipient, names)}</span>, requested by{" "}
              <span title={w.requester}>{who(w.requester, names)}</span>
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {formatDateTime(w.requestedAt)}
              {w.executedAt && ` · paid ${formatDateTime(w.executedAt)}`}
              {w.cancelledAt && ` · cancelled ${formatDateTime(w.cancelledAt)}`}
            </p>

            <div className="mt-2">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-gray-600 dark:text-gray-400">
                <span>
                  {w.approvals} approve · {w.rejections} reject · needs {w.neededApprovals} of{" "}
                  {w.eligibleVoters}
                </span>
                {open && <span className={vote.className}>{vote.text}</span>}
              </div>
              <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                <div className="h-full bg-green-500" style={{ width: `${approvePct}%` }} />
                <div className="h-full bg-red-500" style={{ width: `${rejectPct}%` }} />
              </div>
            </div>

            {names && (w.approvers.length > 0 || w.rejecters.length > 0) && (
              <div className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
                <p className="text-green-700 dark:text-green-400">
                  ✓ {w.approvers.map((a) => who(a, names)).join(", ") || "—"}
                </p>
                <p className="text-red-700 dark:text-red-400">
                  ✗ {w.rejecters.map((a) => who(a, names)).join(", ") || "—"}
                </p>
              </div>
            )}

            {onAction && (
              <div className="mt-3 flex flex-wrap gap-2">
                {w.canVote && (
                  <>
                    <button
                      onClick={() => onAction("approve", w.requestId)}
                      disabled={anyBusy}
                      className={`${btn} bg-green-600 hover:bg-green-700`}
                    >
                      {isBusy("approve") ? "Approving..." : "Approve"}
                    </button>
                    <button
                      onClick={() => onAction("reject", w.requestId)}
                      disabled={anyBusy}
                      className={`${btn} bg-red-600 hover:bg-red-700`}
                    >
                      {isBusy("reject") ? "Rejecting..." : "Reject"}
                    </button>
                  </>
                )}
                {w.status === "ready" && (
                  <button
                    onClick={() => onAction("execute", w.requestId)}
                    disabled={anyBusy}
                    className={`${btn} bg-blue-600 hover:bg-blue-700`}
                  >
                    {isBusy("execute") ? "Executing..." : "Execute payout"}
                  </button>
                )}
                {w.isMine && open && (
                  <button
                    onClick={() => onAction("cancel", w.requestId)}
                    disabled={anyBusy}
                    className={`${btn} bg-gray-500 hover:bg-gray-600`}
                  >
                    {isBusy("cancel") ? "Cancelling..." : "Cancel request"}
                  </button>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
