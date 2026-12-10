import { formatEther } from "ethers";
import { formatDate, formatDateTime, formatEth } from "./format";

const WIDTH = 640;
const HEIGHT = 220;
const PAD = { top: 16, right: 16, bottom: 28, left: 56 };

// Step chart of the group balance over time (plain SVG, no chart library).
export default function BalanceChart({ history }) {
  const points = history.filter((p) => p.timestamp != null);

  if (points.length < 2) {
    return (
      <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
        No contributions yet — the chart appears after the first one.
      </p>
    );
  }

  const values = points.map((p) => Number(formatEther(p.balance)));
  const minT = points[0].timestamp;
  const maxT = points[points.length - 1].timestamp;
  const maxV = Math.max(...values) || 1;

  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (t) => PAD.left + (maxT === minT ? plotW : ((t - minT) / (maxT - minT)) * plotW);
  const y = (v) => PAD.top + plotH - (v / maxV) * plotH;

  // Step path: hold the previous balance until the next movement.
  let d = `M ${x(points[0].timestamp)} ${y(values[0])}`;
  for (let i = 1; i < points.length; i++) {
    d += ` H ${x(points[i].timestamp)} V ${y(values[i])}`;
  }
  const area = `${d} V ${y(0)} H ${x(points[0].timestamp)} Z`;

  const gridValues = [0, maxV / 2, maxV];

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-auto w-full text-blue-600 dark:text-blue-400"
      role="img"
      aria-label={`Balance over time, currently ${formatEth(points[points.length - 1].balance)}`}
    >
      {gridValues.map((v) => (
        <g key={v}>
          <line
            x1={PAD.left}
            x2={WIDTH - PAD.right}
            y1={y(v)}
            y2={y(v)}
            className="stroke-gray-200 dark:stroke-gray-700"
            strokeDasharray={v === 0 ? undefined : "3 3"}
          />
          <text
            x={PAD.left - 8}
            y={y(v)}
            textAnchor="end"
            dominantBaseline="middle"
            className="fill-gray-500 dark:fill-gray-400 text-[11px] tabular-nums"
          >
            {Number(v.toFixed(3))}
          </text>
        </g>
      ))}

      <text
        x={PAD.left}
        y={HEIGHT - 6}
        className="fill-gray-500 dark:fill-gray-400 text-[11px]"
      >
        {formatDate(minT)}
      </text>
      <text
        x={WIDTH - PAD.right}
        y={HEIGHT - 6}
        textAnchor="end"
        className="fill-gray-500 dark:fill-gray-400 text-[11px]"
      >
        {formatDate(maxT)}
      </text>

      <path d={area} fill="currentColor" fillOpacity="0.08" />
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {points.map((p, i) => (
        <circle
          key={i}
          cx={x(p.timestamp)}
          cy={y(values[i])}
          r="4"
          className="fill-white dark:fill-gray-900"
          stroke="currentColor"
          strokeWidth="2"
        >
          <title>
            {formatDateTime(p.timestamp)}: {formatEth(p.balance)}
          </title>
        </circle>
      ))}
    </svg>
  );
}
