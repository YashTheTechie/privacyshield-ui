import { useState } from 'react'
import { Download, Files, Loader2, Trash2, CheckCircle2 } from 'lucide-react'
import FileDropzone from '../components/FileDropzone'
import { Page, ErrorBox, Table, card, button, muted } from '../components/ui'
import { batchScan, redactAndExportPdf } from '../api/client'
import { saveSessionFile } from '../utils/sessionFiles'

const TYPES = ['EMAIL', 'PHONE', 'AADHAAR', 'PAN']
// Same width for the button and the "Clean" label, so the column lines up
const ACTION = 'inline-flex h-9 w-44 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-xs font-semibold'

const count = (row, type) => {
  const c = row.countsByCategory || row.categoryCounts || {}
  return c[type] ?? c[type.toLowerCase()] ?? 0
}

export default function BatchScanPage() {
  const [files, setFiles] = useState([])
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [redactingKey, setRedactingKey] = useState(null)
  const [format, setFormat] = useState('CATEGORY')
  const [error, setError] = useState('')

  const scan = async () => {
    setError('')
    setResults([])
    setLoading(true)
    try {
      const res = await batchScan(files)
      setResults(Array.isArray(res.data) ? res.data : res.data?.results || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Batch scan failed. Make sure the Spring Boot server is running on port 9090.')
    } finally {
      setLoading(false)
    }
  }

  const redactAndDownload = async (row, index) => {
    const fileName = row.fileName || row.filename || ''
    const targetFile = files.find((f) => f.name === fileName) || files[index]
    if (!targetFile) {
      setError(`Could not locate "${fileName}" in the selected files.`)
      return
    }

    setError('')
    setRedactingKey(`${fileName}-${index}`)
    try {
      const res = await redactAndExportPdf(targetFile, format)
      const pdfBlob = new Blob([res.data], { type: 'application/pdf' })
      saveSessionFile(targetFile.name, pdfBlob)
      const url = URL.createObjectURL(pdfBlob)
      const link = document.createElement('a')
      link.href = url
      link.download = `redacted_${targetFile.name.replace(/\.[^.]+$/, '')}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.response?.data?.message || `Failed to redact "${targetFile.name}". Make sure the Spring Boot server is running on port 9090.`)
    } finally {
      setRedactingKey(null)
    }
  }

  const clear = () => {
    setFiles([])
    setResults([])
    setError('')
  }

  const total = results.reduce((sum, r) => sum + (r.totalFindings ?? 0), 0)

  return (
    <Page title="Batch Scan" text="Scan several PDF or TXT documents at once.">
      <div className={`${card} space-y-4`}>
        <FileDropzone
          files={files}
          multiple
          onFilesSelected={(s) => setFiles((p) => [...p, ...s])}
          onRemoveFile={(i) => setFiles((p) => p.filter((_, n) => n !== i))}
          label="Drop multiple PDF or TXT files here"
        />
        <ErrorBox message={error} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={muted} aria-live="polite">
            {files.length ? `${files.length} file${files.length > 1 ? 's' : ''} selected` : 'Add at least one file to start scanning.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {(files.length > 0 || results.length > 0) && (
              <button type="button" disabled={loading} onClick={clear} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer">
                <Trash2 className="h-4 w-4" /> Clear all
              </button>
            )}
            <button type="button" className={button} disabled={!files.length || loading} onClick={scan}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Files className="h-4 w-4" />}
              {loading ? 'Scanning…' : 'Scan all files'}
            </button>
          </div>
        </div>
      </div>

      {results.length > 0 && (
        <div className={`${card} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold">
              {total} finding{total === 1 ? '' : 's'} in {results.length} file{results.length === 1 ? '' : 's'}
            </h2>
            <label className="flex items-center gap-2 text-sm font-medium">
              Replace with
              <select value={format} onChange={(e) => setFormat(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                <option value="CATEGORY">Category tags</option>
                <option value="REDACTED">Uniform [REDACTED]</option>
                <option value="PARTIAL">Partial mask</option>
              </select>
            </label>
          </div>
          <Table
            centerLast
            head={['File', 'Email', 'Phone', 'Aadhaar', 'PAN', 'Total', 'Download']}
            rows={results.map((r, i) => {
              const name = r.fileName || r.filename || `File ${i + 1}`
              const rowTotal = r.totalFindings ?? 0
              const busy = redactingKey === `${name}-${i}`

              return [
                name,
                ...TYPES.map((t) => count(r, t)),
                rowTotal,
                rowTotal > 0 ? (
                  <button type="button" disabled={redactingKey !== null} onClick={() => redactAndDownload(r, i)} className={`${ACTION} bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50 cursor-pointer`}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    {busy ? 'Redacting…' : 'Redact & download'}
                  </button>
                ) : (
                  <span className={`${ACTION} text-emerald-600 dark:text-emerald-400`}>
                    <CheckCircle2 className="h-4 w-4" /> Clean
                  </span>
                ),
              ]
            })}
          />
        </div>
      )}
    </Page>
  )
}