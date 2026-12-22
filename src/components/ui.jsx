import { useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'

export const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 transition-[border-color,box-shadow] duration-300 hover:border-violet-300 hover:shadow-lg hover:shadow-violet-500/10 dark:hover:border-violet-800'
export const button = 'inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 enabled:hover:-translate-y-0.5 enabled:hover:shadow-lg enabled:hover:shadow-violet-500/30 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 cursor-pointer'
export const muted = 'text-sm text-slate-600 dark:text-slate-400'

// Counts up to a number, or shows it at once if reduced motion is on
export function CountUp({ value }) {
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(value)
    let frame
    const start = performance.now()
    const tick = (now) => {
      const t = Math.min(Math.max((now - start) / 700, 0), 1)
      setShown(Math.round(value * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])

  return shown
}

export function Page({ title, text, action, children }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">{title}</h1>
          <p className={`${muted} mt-1 max-w-2xl`}>{text}</p>
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

export function ErrorBox({ message }) {
  if (!message) return null
  return (
    <p role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
      <AlertCircle className="h-4 w-4 shrink-0" /> {message}
    </p>
  )
}

export function Table({ head, rows, centerLast = false }) {
  const align = (i) => (centerLast && i === head.length - 1 ? 'text-center' : '')
  return (
    <div className="max-h-[28rem] overflow-auto">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-violet-50 dark:bg-violet-950">
          <tr>{head.map((h, i) => <th key={h} className={`whitespace-nowrap px-4 py-3 font-semibold ${align(i)}`}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.length === 0 && (
            <tr><td colSpan={head.length} className={`${muted} px-4 py-8 text-center`}>Nothing here yet.</td></tr>
          )}
          {rows.map((cells, i) => (
            <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800">
              {cells.map((c, j) => <td key={j} className={`px-4 py-3 ${align(j)}`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}