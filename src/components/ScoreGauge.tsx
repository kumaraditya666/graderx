import { motion } from "motion/react";

interface ScoreGaugeProps {
  awarded: number;
  total: number;
  size?: number;
}

export function ScoreGauge({ awarded, total, size = 64 }: ScoreGaugeProps) {
  const pct =
    total > 0 ? Math.min(100, Math.max(0, (awarded / total) * 100)) : 0;
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  const strokeColor =
    pct >= 75
      ? "stroke-emerald-600 dark:stroke-emerald-400"
      : pct >= 50
      ? "stroke-sky-600 dark:stroke-sky-400"
      : "stroke-amber-600 dark:stroke-amber-400";

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`Score ${Math.round(pct)}%`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-slate-200 dark:stroke-slate-800"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className={strokeColor}
        />
      </svg>
      <span className="absolute font-mono-tabular text-xs font-bold text-slate-900 dark:text-slate-100">
        {Math.round(pct)}%
      </span>
    </div>
  );
}
