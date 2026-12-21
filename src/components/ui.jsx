import { AlertCircle } from 'lucide-react'

export const card = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-lg dark:border-slate-800 dark:bg-slate-900'
export const button = 'inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 active:scale-95 disabled:opacity-40 cursor-pointer'
export const muted = 'text-sm text-slate-500 dark:text-slate-400'

export function Page({ title, text, action, children }) {
  return (
    <div className="space-y-5 motion-safe:animate-rise">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">{title}</h1>
          <p className={muted}>{text}</p>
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
    <p role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
      <AlertCircle className="h-4 w-4 shrink-0" /> {message}
    </p>
  )
}

export function Table({ head, rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-violet-50 dark:bg-violet-950">
          <tr>{head.map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((cells, i) => (
            <tr key={i} className="transition-colors hover:bg-violet-50 dark:hover:bg-slate-800">
              {cells.map((c, j) => <td key={j} className="px-4 py-3">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}