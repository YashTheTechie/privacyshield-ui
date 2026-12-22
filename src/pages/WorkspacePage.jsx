import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { FileDown, Copy, Check, ShieldCheck, Plus, X, Loader2, Mail, Phone, CreditCard, Fingerprint } from 'lucide-react'
import FileDropzone from '../components/FileDropzone'
import RiskBadge from '../components/RiskBadge'
import { Page, ErrorBox, card, button, muted } from '../components/ui'
import { redactAndExportPdf } from '../api/client'
import { saveSessionFile } from '../utils/sessionFiles'
const PATTERNS = [
  { category: 'CARD', regex: /\b(?:\d[ -]*?){13,16}\b/g },
  { category: 'EMAIL', regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g },
  { category: 'UPI', regex: /\b[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}(?!\.[a-zA-Z])\b/g },
  { category: 'IFSC', regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g },
  { category: 'PHONE', regex: /(?:\+91[-\s]?)?[6-9]\d{9}\b/g },
  { category: 'PAN', regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g },
  { category: 'AADHAAR', regex: /(?<!\d[\s-]?)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?![\s-]?\d)/g },
  {
    category: 'NAME',
    group: 1,
    regex: /\b(?:Mr|Mrs|Ms|Miss|Dr|Prof|Shri|Smt)\.?[ \t]+([A-Z][a-z]+(?:[ \t]+[A-Z]\.?)*(?:[ \t]+[A-Z][a-z]+){0,2})\b/g,
  },
  {
    category: 'NAME',
    group: 1,
    regex: /\b(?:full[ \t]+name|name|patient(?:[ \t]+name)?|applicant(?:[ \t]+name)?|employee(?:[ \t]+name)?|customer(?:[ \t]+name)?|holder|s\/o|d\/o|w\/o|c\/o)[ \t]*[:\-][ \t]*([A-Z][a-zA-Z]+(?:[ \t]+[A-Z][a-zA-Z.]+){0,2})/gi,
  },
]
const NAME_STOP_WORDS = new Set([
  'email', 'phone', 'mobile', 'address', 'date', 'signature',
  'na', 'not', 'none', 'null', 'unknown', 'pan', 'aadhaar',
])
const ALL_CATEGORIES = ['EMAIL', 'PHONE', 'PAN', 'AADHAAR', 'CARD', 'UPI', 'IFSC', 'NAME', 'KEYWORD']
const TILES = [['EMAIL', 'Emails', Mail], ['PHONE', 'Phones', Phone], ['PAN', 'PAN', CreditCard], ['AADHAAR', 'Aadhaar', Fingerprint]]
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
  if (category === 'NAME') {
    return value
      .trim()
      .split(/\s+/)
      .map((part) => (part.length <= 1 ? `${part}*` : `${part[0]}***`))
      .join(' ')
  }
  const digits = value.replace(/\D/g, '')
  if (category === 'PHONE') return digits.length < 4 ? 'XXXXXX' : `XXXXXX${digits.slice(-4)}`
  if (category === 'AADHAAR') return digits.length < 4 ? 'XXXX XXXX XXXX' : `XXXX XXXX ${digits.slice(-4)}`
  if (category === 'CARD') return digits.length < 4 ? 'XXXX XXXX XXXX XXXX' : `XXXX XXXX XXXX ${digits.slice(-4)}`
  if (category === 'PAN' || category === 'IFSC') return value.length < 4 ? 'XXXXXX****' : `XXXXXX${value.slice(-4)}`
  return '[REDACTED]'
}

function Chip({ label, on, checked, onChange }) {
  return (
    <label className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${on ? 'bg-violet-600 text-white border-violet-600' : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700'}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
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

  // A "verified" result no longer applies once the input or settings change
  useEffect(() => {
    setLastExport(null)
  }, [mode, text, files, format, keywords, off, excludedFileTypes])

  const findings = useMemo(() => {
    const found = new Map()
    const scan = (category, re, groupIndex = 0) => {
      for (const match of text.matchAll(re)) {
        const value = (match[groupIndex] ?? match[0]).trim()
        if (!value) continue
        if (category === 'CARD' && !passesLuhn(value)) continue
        if (category === 'UPI' && /\.[a-zA-Z]{2,}$/.test(value)) continue
        if (category === 'NAME' && NAME_STOP_WORDS.has(value.toLowerCase())) continue
        const key = `${category}:${category === 'KEYWORD' ? value.toLowerCase() : value}`
        found.set(key, { key, category, value })
      }
    }
    PATTERNS.forEach((p) => scan(p.category, p.regex, p.group ?? 0))
    keywords.forEach((k) => scan('KEYWORD', new RegExp(escapeRegExp(k), 'gi')))
    return [...found.values()]
  }, [text, keywords])

  const active = findings.filter((f) => !off[f.key])
  const count = (c) => findings.filter((f) => f.category === c).length
  const risk = count('AADHAAR') || count('PAN') || count('CARD') ? 'HIGH' : findings.length >= 2 ? 'MEDIUM' : 'LOW'
  const presentCategories = [...new Set(findings.map((f) => f.category))]

  const toggleCategoryText = (category, checked) => {
    setOff((prev) => {
      const next = { ...prev }
      for (const f of findings) {
        if (f.category === category) next[f.key] = !checked
      }
      return next
    })
  }

  const allSelected = mode === 'file'
    ? ALL_CATEGORIES.every((c) => !excludedFileTypes[c])
    : active.length === findings.length

  const toggleAll = () => {
    if (mode === 'file') {
      setExcludedFileTypes(allSelected ? Object.fromEntries(ALL_CATEGORIES.map((c) => [c, true])) : {})
    } else {
      setOff(allSelected ? Object.fromEntries(findings.map((f) => [f.key, true])) : {})
    }
  }

  const getReplacement = (f) => {
    if (format === 'PARTIAL') return maskPartial(f.category, f.value)
    if (format === 'CATEGORY') return `[${f.category}]`
    return '[REDACTED]'
  }

  const redacted = [...active]
    .sort((a, b) => b.value.length - a.value.length)
    .reduce(
      (out, f) => out.replace(new RegExp(escapeRegExp(f.value), f.category === 'KEYWORD' ? 'gi' : 'g'), getReplacement(f)),
      text
    )

  const addKeyword = () => {
    const kw = input.trim()
    if (!kw) return
    if (!keywords.some((k) => k.toLowerCase() === kw.toLowerCase())) setKeywords([...keywords, kw])
    setInput('')
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(redacted)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Could not copy. Select the redacted text and copy it manually.')
    }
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
      saveSessionFile(target.name, file)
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
    <Page
      title="Redaction Workspace"
      text="Find sensitive data, black it out, and export a clean PDF."
      action={mode === 'text' && text.trim() ? <RiskBadge level={risk} /> : null}
    >
      <div className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {[['text', 'Paste text'], ['file', 'Upload file']].map(([id, label]) => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)} className={`rounded-lg px-4 py-1.5 text-sm font-semibold cursor-pointer ${mode === id ? 'bg-violet-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}>
                {label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            Replace with
            <select value={format} onChange={(e) => setFormat(e.target.value)} className={INPUT}>
              <option value="CATEGORY">Category tags</option>
              <option value="REDACTED">Uniform [REDACTED]</option>
              <option value="PARTIAL">Partial mask (XXXX XXXX 1234)</option>
            </select>
          </label>
          <div className="flex min-w-0 flex-1 basis-64 gap-2">
            <input aria-label="Custom keyword" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addKeyword()} placeholder="Custom keyword, e.g. Mumbai" className={`${INPUT} min-w-0 flex-1`} />
            <button type="button" onClick={addKeyword} disabled={!input.trim()} className={button}>
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>
        </div>

        {keywords.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {keywords.map((kw) => (
              <button key={kw} type="button" aria-label={`Remove ${kw}`} onClick={() => setKeywords(keywords.filter((k) => k !== kw))} className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-800 dark:bg-violet-950 dark:text-violet-200 cursor-pointer">
                {kw} <X className="w-3 h-3" />
              </button>
            ))}
          </div>
        )}

        {(mode === 'file' || findings.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <span className="text-sm font-semibold mr-1">Redact fields:</span>
            {mode === 'file'
              ? ALL_CATEGORIES.map((c) => (
                  <Chip key={c} label={c} on={!excludedFileTypes[c]} checked={!excludedFileTypes[c]} onChange={(v) => setExcludedFileTypes((p) => ({ ...p, [c]: !v }))} />
                ))
              : presentCategories.map((c) => {
                  const ofType = findings.filter((f) => f.category === c)
                  const n = ofType.filter((f) => !off[f.key]).length
                  return <Chip key={c} label={`${c} (${n}/${ofType.length})`} on={n > 0} checked={n === ofType.length} onChange={(v) => toggleCategoryText(c, v)} />
                })}
            <button type="button" onClick={toggleAll} className="ml-auto text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer">
              {allSelected ? 'Deselect all' : 'Select all'}
            </button>
          </div>
        )}
      </div>

      <ErrorBox message={error} />

      {mode === 'text' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {TILES.map(([key, label, Icon]) => {
            const n = count(key)
            return (
              <div key={key} className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 ${n ? 'border-violet-500 bg-violet-50 dark:bg-violet-950' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
                <Icon className="w-5 h-5 text-slate-500 dark:text-slate-400" />
                <span className={muted}>{label}</span>
                <span className="ml-auto text-xl font-extrabold">{n}</span>
              </div>
            )
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className={`${card} space-y-3`}>
          <h2 className="font-bold">Original</h2>
          {mode === 'text' ? (
            <>
              <textarea aria-label="Original text" rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste text with names, emails, phone numbers, PAN or Aadhaar" className={`${INPUT} w-full font-mono`} />
              <ul className="max-h-56 overflow-y-auto space-y-1.5">
                {findings.map((f) => (
                  <li key={f.key}>
                    <label className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-sm cursor-pointer ${off[f.key] ? 'border-slate-200 dark:border-slate-700 text-slate-400' : 'border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/60'}`}>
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

        <section className={`${card} flex flex-col gap-3`}>
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Redacted</h2>
            {mode === 'text' && redacted && (
              <button type="button" onClick={copy} className={`${muted} inline-flex items-center gap-1.5 hover:text-violet-600 cursor-pointer`}>
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? 'Copied' : 'Copy text'}
              </button>
            )}
          </div>
          <div className="flex-1 min-h-64 max-h-[480px] overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-slate-50 dark:bg-slate-950 p-3 font-mono text-sm leading-8">
            {mode === 'file'
              ? files[0] ? `Ready to sanitize ${files[0].name}` : 'Upload a file to begin.'
              : redacted
                ? redacted.split(/(\[(?:EMAIL|PHONE|PAN|AADHAAR|CARD|UPI|IFSC|NAME|KEYWORD|REDACTED)\]|XXXX XXXX XXXX \d{4}|XXXX XXXX \d{4}|XXXXXX\w{4}|[A-Za-z0-9]\*\*\*@[^\s]+)/).map((part, i) =>
                    i % 2 ? <mark key={i} className="rounded bg-violet-600 px-1.5 py-0.5 font-bold text-white">{part}</mark> : part
                  )
                : 'Your redacted preview appears here.'}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={!canExport || loading} onClick={exportPdf} className={button}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
              {loading ? 'Generating PDF…' : 'Download clean PDF'}
            </button>
            {lastExport && (
              <>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${lastExport.verifiedSafe ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'}`}>
                  {lastExport.verifiedSafe ? 'Verified safe, 0 leaks' : `${lastExport.leakedCount} potential leak(s)`}
                </span>
                <button type="button" onClick={() => navigate('/verify', { state: lastExport })} className="inline-flex items-center gap-2 rounded-xl border border-emerald-600 px-5 py-2.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer">
                  <ShieldCheck className="w-4 h-4" /> Verify this PDF
                </button>
              </>
            )}
          </div>
        </section>
      </div>
    </Page>
  )
}