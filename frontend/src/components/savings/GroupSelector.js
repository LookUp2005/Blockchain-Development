import { formatEth } from "./format";

export default function GroupSelector({ groups, selectedId, onSelect }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
      {groups.map((group) => {
        const selected = group.id === selectedId;
        return (
          <button
            key={group.id.toString()}
            role="tab"
            aria-selected={selected}
            onClick={() => onSelect(group.id)}
            className={`shrink-0 rounded-lg px-4 py-2 text-left text-sm transition ${
              selected
                ? "bg-blue-600 text-white shadow"
                : "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:bg-blue-50 dark:hover:bg-gray-800"
            }`}
          >
            <span className="block font-semibold">
              {group.name}
              {group.awaitingMyVote > 0 && (
                <span
                  className={`ml-2 inline-block rounded-full px-1.5 text-xs ${
                    selected ? "bg-white text-blue-700" : "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300"
                  }`}
                  title="Withdrawal requests waiting for your vote"
                >
                  {group.awaitingMyVote}
                </span>
              )}
            </span>
            <span
              className={`block text-xs tabular-nums ${
                selected ? "text-blue-100" : "text-gray-500 dark:text-gray-400"
              }`}
            >
              #{group.id.toString()} · {formatEth(group.totalSavings)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
