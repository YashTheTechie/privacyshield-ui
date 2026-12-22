import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { FileDown, Copy, Check, ShieldCheck, Plus, X, Loader2, AlertCircle, Mail, Phone, CreditCard, Fingerprint } from 'lucide-react'
import FileDropzone from '../components/FileDropzone'
import RiskBadge from '../components/RiskBadge'
import { redactAndExportPdf } from '../api/client'

const PATTERNS = [
  { category: 'CARD', regex: /\b(?:\d[ -]*?){13,16}\b/g },
  { category: 'EMAIL', regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g },
  { category: 'UPI', regex: /\b[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}(?!\.[a-zA-Z])\b/g },
  { category: 'IFSC', regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g },
  { category: 'PHONE', regex: /(?:\+91[-\s]?)?[6-9]\d{9}\b/g },
  { category: 'PAN', regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g },
  { category: 'AADHAAR', regex: /(?<!\d[\s-]?)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?![\s-]?\d)/g },
]
const ALL_CATEGORIES = ['EMAIL', 'PHONE', 'PAN', 'AADHAAR', 'CARD', 'UPI', 'IFSC', 'KEYWORD']
const TILES = [['EMAIL', 'Emails', Mail], ['PHONE', 'Phones', Phone], ['PAN', 'PAN', CreditCard], ['AADHAAR', 'Aadhaar', Fingerprint]]
const CARD = 'rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-lg shadow-violet-950/5'
const INPUT = 'rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500'
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const passesLuhn = (candidate) => {
  const digits = candidate.replace(/\D/g, '')
  if (digits.length < 13 || digits.length > 19) return false
  let sum = 0
  let alt = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i])
    if (alt) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
    alt = !alt
  }
  return sum % 10 === 0
}

const maskPartial = (category, value) => {
  if (!value || !value.trim()) return '[REDACTED]'
  if (category === 'EMAIL' || category === 'UPI') {
    const at = value.indexOf('@')
    if (at <= 1) return `X***${at >= 0 ? value.slice(at) : ''}`
    return `${value[0]}***${value.slice(at)}`
  }
  if (category === 'PHONE') {
    const digits = value.replace(/\D/g, '')
    return digits.length < 4 ? 'XXXXXX' : `XXXXXX${digits.slice(-4)}`
  }
  if (category === 'AADHAAR') {
    const digits = value.replace(/\D/g, '')
    return digits.length < 4 ? 'XXXX XXXX XXXX' : `XXXX XXXX ${digits.slice(-4)}`
  }
  if (category === 'CARD') {
    const digits = value.replace(/\D/g, '')
    return digits.length < 4 ? 'XXXX XXXX XXXX XXXX' : `XXXX XXXX XXXX ${digits.slice(-4)}`
  }
  if (category === 'PAN' || category === 'IFSC') {
    return value.length < 4 ? 'XXXXXX****' : `XXXXXX${value.slice(-4)}`
  }
  return '[REDACTED]'
}

export default function WorkspacePage() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const [mode, setMode] = useState('text')
  const [text, setText] = useState('')
  const [files, setFiles] = useState([])
  const [format, setFormat] = useState('CATEGORY')
  const [input, setInput] = useState('')
  const [keywords, setKeywords] = useState([])
  const [off, setOff] = useState({}) // unticked individual findings (text mode)
  const [excludedFileTypes, setExcludedFileTypes] = useState({}) // unticked categories (file mode)
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [lastExport, setLastExport] = useState(null)

  useEffect(() => {
    if (!state?.reset) return
    setText('')
    setFiles([])
    setKeywords([])
    setInput('')
    setOff({})
    setExcludedFileTypes({})
    setError('')
    setLastExport(null)
  }, [state?.reset])

  const findings = useMemo(() => {
    const found = new Map()
    const scan = (category, re) => {
      for (const [value] of text.matchAll(re)) {
        if (category === 'CARD' && !passesLuhn(value)) continue
        if (category === 'UPI' && /\.[a-zA-Z]{2,}$/.test(value)) continue
        const key = `${category}:${category === 'KEYWORD' ? value.toLowerCase() : value}`
        found.set(key, { key, category, value })
      }
    }
    PATTERNS.forEach((p) => scan(p.category, p.regex))
    keywords.forEach((k) => scan('KEYWORD', new RegExp(escapeRegExp(k), 'gi')))
    return [...found.values()]
  }, [text, keywords])

  const active = findings.filter((f) => !off[f.key])
  const count = (c) => findings.filter((f) => f.category === c).length
  const risk = count('AADHAAR') || count('PAN') || count('CARD') ? 'HIGH' : findings.length >= 2 ? 'MEDIUM' : 'LOW'

  const presentCategories = useMemo(
    () => [...new Set(findings.map((f) => f.category))],
    [findings]
  )

  const toggleCategoryText = (category, checked) => {
    setOff((prev) => {
      const next = { ...prev }
      for (const f of findings) {
        if (f.category === category) next[f.key] = !checked
      }
      return next
    })
  }

  const toggleAllText = (checked) => {
    if (checked) {
      setOff({})
      return
    }
    const next = {}
    for (const f of findings) next[f.key] = true
    setOff(next)
  }

  const toggleCategoryFile = (category, checked) => {
    setExcludedFileTypes((prev) => ({ ...prev, [category]: !checked }))
  }

  const toggleAllFile = (checked) => {
    if (checked) {
      setExcludedFileTypes({})
      return
    }
    const next = {}
    for (const c of ALL_CATEGORIES) next[c] = true
    setExcludedFileTypes(next)
  }

  const allTextSelected = findings.length > 0 && active.length === findings.length
  const allFileSelected = ALL_CATEGORIES.every((c) => !excludedFileTypes[c])

  const getReplacement = (f) => {
    if (format === 'PARTIAL') return maskPartial(f.category, f.value)
    if (format === 'CATEGORY') return `[${f.category}]`
    return '[REDACTED]'
  }

  const redacted = [...active]
    .sort((a, b) => b.value.length - a.value.length)
    .reduce(
      (out, f) => out.replace(
        new RegExp(escapeRegExp(f.value), f.category === 'KEYWORD' ? 'gi' : 'g'),
        getReplacement(f)
      ),
      text
    )

  const addKeyword = () => {
    const kw = input.trim()
    if (!kw) return
    if (!keywords.some((k) => k.toLowerCase() === kw.toLowerCase())) setKeywords([...keywords, kw])
    setInput('')
  }

  const copy = async () => {
    await navigator.clipboard.writeText(redacted)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const exportPdf = async () => {
    setError('')
    setLoading(true)
    try {
      const excludedTypes = mode === 'file'
        ? ALL_CATEGORIES.filter((c) => excludedFileTypes[c])
        : presentCategories.filter((c) => findings.filter((f) => f.category === c).every((f) => off[f.key]))

      const target = mode === 'file' ? files[0] : new File([text], 'pasted-document.txt', { type: 'text/plain' })
      const res = await redactAndExportPdf(target, format, keywords, excludedTypes)
      const verifiedSafe = res.headers?.['x-verified-safe'] === 'true'
      const leakedCount = Number(res.headers?.['x-leaked-count'] || 0)
      const name = `redacted_${target.name.replace(/\.[^.]+$/, '')}.pdf`
      const file = new File([res.data], name, { type: 'application/pdf' })
      const url = URL.createObjectURL(file)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setLastExport({
        file,
        originalValues: mode === 'text' ? active.map((f) => f.value) : keywords,
        verifiedSafe,
        leakedCount,
      })
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to export redacted PDF. Make sure the Spring Boot server is running on port 9090.')
    } finally {
      setLoading(false)
    }
  }

  const canExport = mode === 'file' ? files.length > 0 : text.trim().length > 0

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">Redaction Workspace</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Find sensitive data, black it out, and export a clean PDF.</p>
        </div>
        {mode === 'text' && text.trim() && <RiskBadge level={risk} />}
      </div>

      {mode === 'text' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {TILES.map(([key, label, Icon]) => {
            const n = count(key)
            return (
              <div key={key} className={`flex items-center justify-between rounded-2xl border p-4 transition-colors ${n ? 'border-violet-500 bg-violet-50 dark:bg-violet-950' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'}`}>
                <div>
                  <p className="text-3xl font-extrabold text-slate-950 dark:text-slate-100">{n}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{label}</p>
                </div>
                <Icon className={`w-7 h-7 ${n ? 'text-slate-950 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`} />
              </div>
            )
          })}
        </div>
      )}

      <div className={`${CARD} flex flex-wrap items-center gap-3`}>
        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
          {[['text', 'Paste text'], ['file', 'Upload file']].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setMode(id)} className={`rounded-lg px-4 py-1.5 text-sm font-semibold cursor-pointer ${mode === id ? 'bg-violet-600 text-white' : 'text-slate-500 dark:text-slate-400'}`}>
              {label}
            </button>
          ))}
        </div>
        <select aria-label="Redaction format" value={format} onChange={(e) => setFormat(e.target.value)} className={INPUT}>
          <option value="CATEGORY">Category tags</option>
          <option value="REDACTED">Uniform [REDACTED]</option>
          <option value="PARTIAL">Partial mask (XXXX XXXX 1234)</option>
        </select>
        <input value={input} type="text" onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addKeyword()} placeholder="Custom keyword, e.g. Mumbai" className={`${INPUT} flex-1 min-w-48`} />
        <button type="button" onClick={addKeyword} className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white cursor-pointer">
          <Plus className="w-4 h-4" /> Add
        </button>
        {keywords.map((kw) => (
          <button key={kw} type="button" aria-label={`Remove ${kw}`} onClick={() => setKeywords(keywords.filter((k) => k !== kw))} className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800 cursor-pointer">
            {kw} <X className="w-3 h-3" />
          </button>
        ))}
      </div>

      {/* Field-Type Filter Bar (works for both Paste text and Upload file) */}
      {(mode === 'file' || presentCategories.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mr-1">
            Redact fields:
          </span>
          {mode === 'text' ? (
            <>
              {presentCategories.map((category) => {
                const ofType = findings.filter((f) => f.category === category)
                const activeCount = ofType.filter((f) => !off[f.key]).length
                const checked = activeCount === ofType.length
                return (
                  <label
                    key={category}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                      activeCount > 0
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => toggleCategoryText(category, e.target.checked)}
                      className="accent-white"
                    />
                    <span>{category}</span>
                    <span className="opacity-80">({activeCount}/{ofType.length})</span>
                  </label>
                )
              })}
              <button
                type="button"
                onClick={() => toggleAllText(!allTextSelected)}
                className="ml-auto text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
              >
                {allTextSelected ? 'Deselect all' : 'Select all'}
              </button>
            </>
          ) : (
            <>
              {ALL_CATEGORIES.map((category) => {
                const checked = !excludedFileTypes[category]
                return (
                  <label
                    key={category}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                      checked
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => toggleCategoryFile(category, e.target.checked)}
                      className="accent-white"
                    />
                    <span>{category}</span>
                  </label>
                )
              })}
              <button
                type="button"
                onClick={() => toggleAllFile(!allFileSelected)}
                className="ml-auto text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
              >
                {allFileSelected ? 'Deselect all' : 'Select all'}
              </button>
            </>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="w-4 h-4" /> {error}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className={`${CARD} space-y-3`}>
          <h2 className="font-bold text-slate-900 dark:text-slate-100">Original</h2>
          {mode === 'text' ? (
            <>
              <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste text with emails, phone numbers, PAN or Aadhaar" className={`${INPUT} w-full font-mono`} />
              <ul className="max-h-56 overflow-y-auto space-y-1.5">
                {findings.map((f) => (
                  <li key={f.key}>
                    <label className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-sm cursor-pointer ${off[f.key] ? 'border-slate-200 dark:border-slate-700 text-slate-400' : 'border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/60 text-slate-900 dark:text-slate-100'}`}>
                      <input type="checkbox" checked={!off[f.key]} onChange={() => setOff({ ...off, [f.key]: !off[f.key] })} />
                      <span className="flex-1 truncate font-mono">{f.value}</span>
                      <span className="text-xs font-semibold">{f.category}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <FileDropzone files={files} onFilesSelected={(s) => setFiles(s.slice(0, 1))} onRemoveFile={() => setFiles([])} label="Drop a PDF or TXT file to redact" />
          )}
        </section>

        <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900 dark:text-slate-100">Redacted</h2>
            {mode === 'text' && redacted && (
              <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-violet-600 cursor-pointer">
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? 'Copied' : 'Copy text'}
              </button>
            )}
          </div>
          <div className="flex-1 min-h-64 max-h-[480px] overflow-y-auto whitespace-pre-wrap break-words font-mono text-sm leading-8 text-slate-800 dark:text-slate-100">
            {mode === 'file'
              ? files[0] ? `Ready to sanitize ${files[0].name}` : 'Upload a file to begin.'
              : redacted
                ? redacted.split(/(\[(?:EMAIL|PHONE|PAN|AADHAAR|CARD|UPI|IFSC|KEYWORD|REDACTED)\]|XXXX XXXX XXXX \d{4}|XXXX XXXX \d{4}|XXXXXX\w{4}|[A-Za-z0-9]\*\*\*@[^\s]+)/).map((part, i) =>
                    i % 2 ? <mark key={i} className="rounded bg-violet-600 px-1.5 py-0.5 font-bold text-white">{part}</mark> : part
                  )
                : 'Your redacted preview appears here.'}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={!canExport || loading} onClick={exportPdf} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-40 cursor-pointer">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
              {loading ? 'Generating PDF' : 'Download clean PDF'}
            </button>
            {lastExport && (
              <>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${lastExport.verifiedSafe ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'}`}>
                  {lastExport.verifiedSafe ? 'VERIFIED SAFE • 0 LEAKS' : `${lastExport.leakedCount} POTENTIAL LEAK(S)`}
                </span>
                <button type="button" onClick={() => navigate('/verify', { state: lastExport })} className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-emerald-950 cursor-pointer">
                  <ShieldCheck className="w-4 h-4" /> Verify this PDF
                </button>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}