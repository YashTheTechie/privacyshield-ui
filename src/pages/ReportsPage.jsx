import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import RiskBadge from '../components/RiskBadge'
import { Page, ErrorBox, Table, card, button, muted } from '../components/ui'
import { getSummary, getScans, getAuditLogs } from '../api/client'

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

  const stats = [['Total scans', 'totalScans'], ['High risk scans', 'highRiskScans'], ['Total findings', 'totalFindings'], ['Audit logs', 'totalAuditLogs']]
  const head = tab === 'scans' ? ['File', 'Risk', 'Findings', 'Score', 'Time'] : ['Action', 'Details', 'Time']
  const rows = tab === 'scans'
    ? scans.map((s, i) => [s.fileName || s.filename || `Scan #${s.id ?? i + 1}`, <RiskBadge level={s.riskLevel} />, s.totalFindings ?? s.findingsCount ?? 0, s.riskScore ?? '—', date(s.createdAt || s.scannedAt || s.timestamp)])
    : logs.map((l) => [l.action || l.eventType || 'AUDIT_EVENT', l.details || l.message || l.description || 'Action recorded', date(l.createdAt || l.timestamp)])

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
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(([label, key]) => (
          <div key={key} className={card}>
            <p className="text-3xl font-extrabold text-violet-600 dark:text-violet-400">{summary ? summary[key] ?? 0 : '—'}</p>
            <p className={muted}>{label}</p>
          </div>
        ))}
      </div>
      <div className={`${card} space-y-4`}>
        <div className="flex gap-2">
          {[['scans', `Scan history (${scans.length})`], ['audit', `Audit logs (${logs.length})`]].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setTab(id)} className={`rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer transition-colors ${tab === id ? 'bg-violet-600 text-white' : 'text-slate-500 dark:text-slate-400'}`}>
              {label}
            </button>
          ))}
        </div>
        {rows.length ? <Table head={head} rows={rows} /> : <p className={`${muted} py-8 text-center`}>{loading ? 'Loading' : 'Nothing recorded yet.'}</p>}
      </div>
    </Page>
  )
}