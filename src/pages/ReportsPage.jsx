import { useEffect, useState } from 'react'
import { RefreshCw, Search, Files, Siren, Fingerprint, History } from 'lucide-react'
import RiskBadge from '../components/RiskBadge'
import { Page, ErrorBox, Table, CountUp, card, button, muted } from '../components/ui'
import { getSummary, getScans, getAuditLogs } from '../api/client'
import { getSessionFileUrl } from '../utils/sessionFiles'

const STATS = [
  ['Total scans', 'totalScans', Files],
  ['High risk scans', 'highRiskScans', Siren],
  ['Total findings', 'totalFindings', Fingerprint],
  ['Audit logs', 'totalAuditLogs', History],
]

const date = (v) => {
  if (!v) return '—'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString()
}

export default function ReportsPage() {
  const [summary, setSummary] = useState(null)
  const [scans, setScans] = useState([])
  const [logs, setLogs] = useState([])
  const [tab, setTab] = useState('scans')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [a, b, c] = await Promise.all([getSummary(), getScans(), getAuditLogs()])
      setSummary(a.data || {})
      setScans(Array.isArray(b.data) ? b.data : [])
      setLogs(Array.isArray(c.data) ? c.data : [])
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load reports. Make sure the Spring Boot server is running on port 9090.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const q = query.trim().toLowerCase()
  const name = (s, i) => s.fileName || s.filename || `Scan #${s.id ?? i + 1}`
  const head = tab === 'scans' ? ['File', 'Risk', 'Findings', 'Score', 'Time'] : ['Action', 'Details', 'Time']
  const rows = tab === 'scans'
    ? scans
        .map((s, i) => ({ s, file: name(s, i) }))
        .filter(({ file }) => file.toLowerCase().includes(q))
        .map(({ s, file }) => {
          const fileUrl = getSessionFileUrl(file)
          const fileCell = fileUrl ? (
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-violet-600 hover:underline dark:text-violet-400"
            >
              {file}
            </a>
          ) : (
            file
          )
          return [fileCell, <RiskBadge level={s.riskLevel} />, s.totalFindings ?? s.findingsCount ?? 0, s.riskScore ?? '—', date(s.createdAt || s.scannedAt || s.timestamp)]
        })
    : logs
        .map((l) => [l.action || l.eventType || 'AUDIT_EVENT', l.details || l.message || l.description || 'Action recorded', date(l.createdAt || l.timestamp)])
        .filter(([action, details]) => `${action} ${details}`.toLowerCase().includes(q))

  return (
    <Page
      title="Reports"
      text="Scan history and redaction audit trail."
      action={
        <button type="button" onClick={load} disabled={loading} className={button}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      }
    >
      <ErrorBox message={error} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STATS.map(([label, key, Icon]) => (
          <div key={key} className={`${card} flex items-center gap-4`}>
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${key === 'highRiskScans' ? 'bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400' : 'bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-300'}`}>
              <Icon aria-hidden="true" className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-2xl font-extrabold leading-tight">{summary ? <CountUp value={Number(summary[key] ?? 0)} /> : '—'}</p>
              <p className={muted}>{label}</p>
            </div>
          </div>
        ))}
      </div>
      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {[['scans', `Scan history (${scans.length})`], ['audit', `Audit logs (${logs.length})`]].map(([id, label]) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setQuery('') }} className={`rounded-lg px-4 py-1.5 text-sm font-semibold cursor-pointer ${tab === id ? 'bg-violet-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}>
                {label}
              </button>
            ))}
          </div>
          <label className="flex w-full items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 sm:w-64 dark:border-slate-700">
            <Search className="h-4 w-4 text-slate-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search records" placeholder={tab === 'scans' ? 'Search file name' : 'Search logs'} className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none" />
          </label>
        </div>
        {loading && !rows.length
          ? <p className={`${muted} py-8 text-center`}>Loading…</p>
          : q && !rows.length
            ? <p className={`${muted} py-8 text-center`}>No records match “{query}”.</p>
            : <Table head={head} rows={rows} />}
      </div>
    </Page>
  )
}