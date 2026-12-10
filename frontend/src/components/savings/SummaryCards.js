import { formatEth } from "./format";

function Card({ label, value, hint, highlight }) {
  return (
    <div
      className={`rounded-xl p-4 shadow-sm ${
        highlight ? "bg-amber-50 dark:bg-amber-950/40 ring-1 ring-amber-200 dark:ring-amber-800" : "bg-white dark:bg-gray-900"
      }`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {label}
      </p>
      <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-gray-100 tabular-nums">
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{hint}</p>}
    </div>
  );
}

export default function SummaryCards({ summary }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Card
        label="Saved in my groups"
        value={formatEth(summary.totalSavings)}
        hint="Current balance, all groups"
      />
      <Card
        label="I contributed"
        value={formatEth(summary.myContributed)}
        hint="All-time, all groups"
      />
      <Card label="My groups" value={summary.groupCount} />
      <Card
        label="Need my vote"
        value={summary.awaitingMyVote}
        hint="Pending withdrawal requests"
        highlight={summary.awaitingMyVote > 0}
      />
    </div>
  );
}
