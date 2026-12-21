import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Loader2, SearchCheck, ShieldCheck, ShieldAlert, X } from 'lucide-react'
import FileDropzone from '../components/FileDropzone'
import { Page, ErrorBox, card, button } from '../components/ui'
import { verifyRedaction } from '../api/client'

export default function VerifyPdfPage() {
  const { state } = useLocation()
  const [files, setFiles] = useState([])
  const [input, setInput] = useState('')
  const [values, setValues] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (state?.file) setFiles([state.file])
    if (state?.originalValues?.length) setValues(state.originalValues)
  }, [state])

  const add = () => {
    const v = input.trim()
    if (v && !values.includes(v)) setValues([...values, v])
    setInput('')
    setResult(null)
  }

  const verify = async () => {
    setError('')
    setResult(null)
    if (!files.length) return setError('Upload the exported redacted PDF first.')
    if (!values.length) return setError('Add at least one original sensitive value.')
    setLoading(true)
    try {
      setResult((await verifyRedaction(files[0], values)).data)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to verify PDF. Make sure the Spring Boot server is running on port 9090.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Page title="Verify PDF" text="Check that sensitive values can no longer be extracted.">
      <div className={`${card} space-y-4`}>
        <FileDropzone
          files={files}
          accept=".pdf"
          onFilesSelected={(s) => { setFiles(s.slice(0, 1)); setResult(null) }}
          onRemoveFile={() => { setFiles([]); setResult(null) }}
          label="Drop the redacted PDF here"
          hint="PDF only, up to 10MB"
        />
        <div className="flex gap-2">
          <input
            aria-label="Original sensitive value"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            placeholder="Original value, e.g. 9876543210"
            className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 dark:border-slate-700 dark:bg-slate-800"
          />
          <button type="button" onClick={add} className={button}>Add</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {values.map((v) => (
            <button key={v} type="button" aria-label={`Remove ${v}`} onClick={() => { setValues(values.filter((x) => x !== v)); setResult(null) }} className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-3 py-1 font-mono text-xs cursor-pointer dark:bg-violet-950">
              {v} <X className="h-3 w-3" />
            </button>
          ))}
        </div>
        <ErrorBox message={error} />
        <button type="button" disabled={loading} onClick={verify} className={button}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <SearchCheck className="h-4 w-4" />}
          {loading ? 'Checking' : 'Run leak check'}
        </button>
      </div>

      {result && (
        <div className={`flex gap-4 rounded-2xl border p-5 motion-safe:animate-rise ${result.safe ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950' : 'border-red-400 bg-red-50 dark:bg-red-950'}`}>
          {result.safe ? <ShieldCheck className="h-8 w-8 text-emerald-500" /> : <ShieldAlert className="h-8 w-8 text-red-500" />}
          <div className="min-w-0">
            <h2 className="font-bold">{result.safe ? 'Safe: no checked values found' : `Leak detected: ${result.leakedCount} value(s) still extractable`}</h2>
            {!result.safe && <p className="mt-1 break-words font-mono text-sm">{result.leakedValues?.join(', ')}</p>}
          </div>
        </div>
      )}
    </Page>
  )
}