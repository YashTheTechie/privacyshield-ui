const LEVELS = {
  LOW: { bars: 1, text: 'Low risk', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900', bar: 'bg-emerald-500' },
  MEDIUM: { bars: 2, text: 'Medium risk', badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900', bar: 'bg-amber-500' },
  HIGH: { bars: 3, text: 'High risk', badge: 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900', bar: 'bg-red-500' },
}

export default function RiskBadge({ level }) {
  const s = LEVELS[(level || 'LOW').toUpperCase()] || LEVELS.LOW

  return (
    <span className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-semibold ${s.badge}`}>
      <span aria-hidden="true" className="flex items-end gap-0.5">
        {['h-1.5', 'h-2.5', 'h-3.5'].map((h, i) => (
          <span key={h} className={`w-1 rounded-sm ${h} ${i < s.bars ? s.bar : 'bg-slate-300'}`} />
        ))}
      </span>
      {s.text}
    </span>
  )
}