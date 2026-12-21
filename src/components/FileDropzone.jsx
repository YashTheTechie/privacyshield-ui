import { useRef, useState } from 'react'
import { ScanLine, FileText, X, AlertCircle } from 'lucide-react'

const MAX_BYTES = 10 * 1024 * 1024

const formatSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default function FileDropzone({
  files = [],
  onFilesSelected,
  onRemoveFile,
  accept = '.pdf,.txt',
  multiple = false,
  label = 'Drop PDF or TXT file here',
  hint = 'Supports .pdf and .txt files up to 10MB',
}) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')

  const handleFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return
    const types = accept.split(',').map((t) => t.trim().toLowerCase())
    const all = Array.from(fileList)
    const valid = all.filter(
      (f) => f.size <= MAX_BYTES && types.some((t) => f.name.toLowerCase().endsWith(t))
    )
    setError(valid.length < all.length ? `Some files were skipped. Use ${accept} files up to 10MB.` : '')
    if (valid.length) onFilesSelected(multiple ? valid : valid.slice(0, 1))
  }

  return (
    <div className="space-y-3">
      <style>{`
        @keyframes ps-scan { from { top: 8% } to { top: 92% } }
        @media (prefers-reduced-motion: reduce) { .ps-scan { animation: none !important; top: 50% } }
      `}</style>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          handleFiles(e.dataTransfer.files)
        }}
        className={`group relative w-full overflow-hidden rounded-2xl border p-8 text-center cursor-pointer transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-violet-300 ${
          dragging ? 'border-violet-600 bg-violet-100 dark:bg-violet-950' : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-violet-500'
        }`}
      >
        {dragging && (
          <span
            className="ps-scan pointer-events-none absolute inset-x-4 h-0.5 bg-violet-600"
            style={{ animation: 'ps-scan 1.2s ease-in-out infinite alternate' }}
          />
        )}

        {/* Mini document with "redacted" lines */}
        <span aria-hidden="true" className="mx-auto mb-4 flex w-20 flex-col gap-2 rounded-md bg-white dark:bg-slate-900 p-3">
          <span className="h-1.5 w-full rounded bg-slate-300" />
          <span className="h-1.5 w-3/4 rounded bg-violet-400 group-hover:bg-violet-600 transition-colors" />
          <span className="h-1.5 w-full rounded bg-slate-300" />
          <span className="h-1.5 w-1/2 rounded bg-violet-400 group-hover:bg-violet-600 transition-colors" />
        </span>

        <span className="block text-base font-semibold text-slate-900 dark:text-slate-100">
          {dragging ? 'Release to add your file' : label}
        </span>
        <span className="mt-1 block text-sm text-slate-400">{hint}</span>
        <span className="mt-4 inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white group-hover:bg-violet-500">
          <ScanLine className="w-4 h-4" /> Choose file{multiple ? 's' : ''}
        </span>
      </button>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          handleFiles(e.target.files)
          e.target.value = ''
        }}
        className="hidden"
      />

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </p>
      )}

      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((file, idx) => (
            <li
              key={`${file.name}-${idx}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="rounded-lg bg-violet-50 p-2">
                  <FileText className="w-4 h-4 text-violet-600" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-900 dark:text-slate-100">{file.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatSize(file.size)}</p>
                </div>
              </div>
              {onRemoveFile && (
                <button
                  type="button"
                  onClick={() => onRemoveFile(idx)}
                  className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  aria-label={`Remove ${file.name}`}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}