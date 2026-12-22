import { useRef, useState } from 'react'
import { ScanLine, FileText, X } from 'lucide-react'
import { ErrorBox, muted } from './ui'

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
    const valid = all.filter((f) => f.size <= MAX_BYTES && types.some((t) => f.name.toLowerCase().endsWith(t)))
    setError(valid.length < all.length ? `Some files were skipped. Use ${accept} files up to 10MB.` : '')
    if (valid.length) onFilesSelected(multiple ? valid : valid.slice(0, 1))
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false) }}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          handleFiles(e.dataTransfer.files)
        }}
        className={`flex w-full flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-7 text-center cursor-pointer ${
          dragging ? 'border-violet-600 bg-violet-100 dark:bg-violet-950' : 'border-violet-400 bg-slate-50 dark:bg-slate-950 hover:bg-violet-50 dark:hover:bg-slate-800'
        }`}
      >
        {/* Mini document with redacted lines */}
        <span aria-hidden="true" className="ps-doc flex w-14 flex-col gap-1.5 rounded-md border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
          <span className="h-1 w-full rounded bg-slate-300 dark:bg-slate-600" />
          <span className="h-1.5 w-3/4 rounded-sm bg-violet-600" />
          <span className="h-1 w-full rounded bg-slate-300 dark:bg-slate-600" />
          <span className="h-1.5 w-1/2 rounded-sm bg-violet-600" />
        </span>
        <span className="font-semibold">{dragging ? `Release to add your file${multiple ? 's' : ''}` : label}</span>
        <span className={muted}>{hint}</span>
        <span className="mt-1 inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white">
          <ScanLine className="w-4 h-4" /> Choose file{multiple ? 's' : ''}
        </span>
      </button>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => { handleFiles(e.target.files); e.target.value = '' }}
        className="hidden"
      />

      <ErrorBox message={error} />

      {files.length > 0 && (
        <ul className="max-h-48 space-y-2 overflow-y-auto">
          {files.map((file, idx) => (
            <li key={`${file.name}-${idx}`} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm">
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="w-4 h-4 shrink-0 text-violet-600 dark:text-violet-400" />
                <div className="min-w-0">
                  <p className="truncate font-medium">{file.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatSize(file.size)}</p>
                </div>
              </div>
              {onRemoveFile && (
                <button type="button" onClick={() => onRemoveFile(idx)} aria-label={`Remove ${file.name}`} className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950 cursor-pointer">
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