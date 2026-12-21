import { useState } from 'react'
import { Files, Loader2 } from 'lucide-react'
import FileDropzone from '../components/FileDropzone'
import { Page, ErrorBox, Table, card, button, muted } from '../components/ui'
import { batchScan } from '../api/client'

const TYPES = ['EMAIL', 'PHONE', 'AADHAAR', 'PAN']

export default function BatchScanPage() {
  const [files, setFiles] = useState([])
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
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

  const count = (row, type) => {
    const c = row.countsByCategory || row.categoryCounts || {}
    return c[type] ?? c[type.toLowerCase()] ?? 0
  }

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
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" className={button} disabled={!files.length || loading} onClick={scan}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Files className="h-4 w-4" />}
            {loading ? 'Scanning' : `Scan all files (${files.length})`}
          </button>
          {(files.length > 0 || results.length > 0) && (
            <button type="button" className={`${muted} cursor-pointer hover:text-red-500`} onClick={() => { setFiles([]); setResults([]); setError('') }}>
              Clear all
            </button>
          )}
        </div>
      </div>

      {results.length > 0 && (
        <div className={`${card} motion-safe:animate-rise`}>
          <Table
            head={['File', 'Email', 'Phone', 'Aadhaar', 'PAN', 'Total']}
            rows={results.map((r, i) => [r.fileName || r.filename || `File ${i + 1}`, ...TYPES.map((t) => count(r, t)), r.totalFindings ?? 0])}
          />
        </div>
      )}
    </Page>
  )
}