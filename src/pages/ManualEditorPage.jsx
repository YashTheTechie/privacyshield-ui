import { useEffect, useRef, useState } from 'react'
import {
  Upload, Undo2, Trash2, Download, ChevronLeft, ChevronRight,
  Loader2, Image as ImageIcon, Sparkles, ZoomIn, ZoomOut, ShieldCheck, FileImage
} from 'lucide-react'
import { detectBoxes, downloadCertificate, manualRedact } from '../api/client'

export default function ManualEditorPage() {
  const canvasRef = useRef(null)
  const pdfDocRef = useRef(null)
  const baseImageRef = useRef(null)
  const drawingRef = useRef(null) // { startX, startY, curX, curY }

  const [file, setFile] = useState(null)
  const [page, setPage] = useState(0) // 0-indexed to match backend ManualBox
  const [totalPages, setTotalPages] = useState(1)
  const [boxes, setBoxes] = useState([]) // { page, x, y, width, height, label? }
  const [zoom, setZoom] = useState(1)
  const [loading, setLoading] = useState(false)
  const [detecting, setDetecting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const [lastCert, setLastCert] = useState(null) // { fileName, boxCount, sha256, verifiedSafe, leakedCount }

  const redraw = () => {
    const canvas = canvasRef.current
    const baseImage = baseImageRef.current
    if (!canvas || !baseImage) return

    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(baseImage, 0, 0, canvas.width, canvas.height)

    for (const b of boxes) {
      if (b.page !== page) continue
      const bx = b.x * canvas.width
      const by = b.y * canvas.height
      const bw = b.width * canvas.width
      const bh = b.height * canvas.height
      ctx.fillStyle = '#000000'
      ctx.fillRect(bx, by, bw, bh)
      if (b.label) {
        ctx.strokeStyle = '#7c3aed'
        ctx.lineWidth = 1.5
        ctx.strokeRect(bx, by, bw, bh)
      }
    }

    const d = drawingRef.current
    if (d) {
      const rx = Math.min(d.startX, d.curX)
      const ry = Math.min(d.startY, d.curY)
      const rw = Math.abs(d.curX - d.startX)
      const rh = Math.abs(d.curY - d.startY)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)'
      ctx.fillRect(rx, ry, rw, rh)
      ctx.strokeStyle = '#7c3aed'
      ctx.lineWidth = 2
      ctx.strokeRect(rx, ry, rw, rh)
    }
  }

  useEffect(() => {
    redraw()
  }, [boxes, page])

  const renderPdfPage = async (pageIndex) => {
    const pdfDoc = pdfDocRef.current
    const canvas = canvasRef.current
    if (!pdfDoc || !canvas) return

    setLoading(true)
    try {
      const pdfPage = await pdfDoc.getPage(pageIndex + 1)
      const viewport = pdfPage.getViewport({ scale: 1.5 })
      canvas.width = viewport.width
      canvas.height = viewport.height

      const temp = document.createElement('canvas')
      temp.width = viewport.width
      temp.height = viewport.height
      await pdfPage.render({ canvasContext: temp.getContext('2d'), viewport }).promise

      await new Promise((resolve) => {
        const img = new Image()
        img.onload = () => {
          baseImageRef.current = img
          redraw()
          resolve()
        }
        img.src = temp.toDataURL('image/png')
      })
    } finally {
      setLoading(false)
    }
  }

  const handleUndo = () => {
    setBoxes((prev) => {
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].page === page) {
          return [...prev.slice(0, i), ...prev.slice(i + 1)]
        }
      }
      return prev
    })
  }

  const handleClearPage = () => {
    setBoxes((prev) => prev.filter((b) => b.page !== page))
  }

  const handlePageChange = async (nextPage) => {
    if (!pdfDocRef.current || nextPage < 0 || nextPage >= totalPages) return
    setPage(nextPage)
    await renderPdfPage(nextPage)
  }

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        handleUndo()
      } else if (e.key === 'ArrowLeft' && page > 0) {
        handlePageChange(page - 1)
      } else if (e.key === 'ArrowRight' && page < totalPages - 1) {
        handlePageChange(page + 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [page, totalPages])

  const handleFileChange = async (e) => {
    const selected = e.target.files?.[0]
    if (!selected) return

    setError('')
    setLastCert(null)
    setFile(selected)
    setBoxes([])
    setPage(0)
    setZoom(1)

    const isPdf = selected.type === 'application/pdf' || selected.name.toLowerCase().endsWith('.pdf')
    if (isPdf) {
      if (!window.pdfjsLib) {
        setError('PDF.js failed to load. Check your internet connection or index.html script tag.')
        return
      }
      setLoading(true)
      try {
        const buffer = await selected.arrayBuffer()
        const doc = await window.pdfjsLib.getDocument({ data: buffer }).promise
        pdfDocRef.current = doc
        setTotalPages(doc.numPages)
        await renderPdfPage(0)
      } catch {
        setError('Could not read this PDF file.')
        setLoading(false)
      }
    } else {
      pdfDocRef.current = null
      setTotalPages(1)
      const url = URL.createObjectURL(selected)
      const img = new Image()
      img.onload = () => {
        const canvas = canvasRef.current
        if (!canvas) return
        canvas.width = img.width
        canvas.height = img.height
        baseImageRef.current = img
        redraw()
        URL.revokeObjectURL(url)
      }
      img.onerror = () => setError('Unsupported image format. Please upload PNG or JPG.')
      img.src = url
    }
  }

  const handleAutoDetect = async () => {
    if (!file) {
      setError('Upload a PNG, JPG, or PDF first.')
      return
    }
    setError('')
    setDetecting(true)
    try {
      const res = await detectBoxes(file)
      const detected = Array.isArray(res.data) ? res.data : []
      if (detected.length === 0) {
        setError('No PII patterns found automatically. Draw boxes manually below.')
      } else {
        setBoxes((prev) => [...prev, ...detected])
      }
    } catch {
      setError('Auto-detect failed. Check that the Spring Boot backend is running on port 9090.')
    } finally {
      setDetecting(false)
    }
  }

  const getCoords = (e) => {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    }
  }

  const handlePointerDown = (e) => {
    if (!baseImageRef.current) return
    const p = getCoords(e)
    drawingRef.current = { startX: p.x, startY: p.y, curX: p.x, curY: p.y }
    canvasRef.current.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e) => {
    if (!drawingRef.current) return
    const p = getCoords(e)
    drawingRef.current.curX = p.x
    drawingRef.current.curY = p.y
    redraw()
  }

  const handlePointerUp = (e) => {
    const d = drawingRef.current
    if (!d) return
    drawingRef.current = null
    canvasRef.current.releasePointerCapture(e.pointerId)

    const canvas = canvasRef.current
    const rx = Math.min(d.startX, d.curX)
    const ry = Math.min(d.startY, d.curY)
    const rw = Math.abs(d.curX - d.startX)
    const rh = Math.abs(d.curY - d.startY)

    if (rw > 4 && rh > 4) {
      setBoxes((prev) => [
        ...prev,
        {
          page,
          x: rx / canvas.width,
          y: ry / canvas.height,
          width: rw / canvas.width,
          height: rh / canvas.height,
        },
      ])
    } else {
      // Single click inside an existing box removes just that box
      const nx = d.curX / canvas.width
      const ny = d.curY / canvas.height
      setBoxes((prev) => {
        for (let i = prev.length - 1; i >= 0; i--) {
          const b = prev[i]
          if (b.page === page && nx >= b.x && nx <= b.x + b.width && ny >= b.y && ny <= b.y + b.height) {
            return [...prev.slice(0, i), ...prev.slice(i + 1)]
          }
        }
        return prev
      })
      redraw()
    }
  }

  const handleExportPdf = async () => {
    if (!file) return setError('Upload a photo or PDF first.')
    if (boxes.length === 0) return setError('Draw or auto-detect at least one black redaction box first.')

    setError('')
    setExporting(true)
    try {
      const res = await manualRedact(file, boxes)
      const sha256 = res.headers?.['x-output-sha256'] || ''
      const boxCount = Number(res.headers?.['x-boxes-applied'] || boxes.length)
      const verifiedSafe = res.headers?.['x-verified-safe'] === 'true'
      const leakedCount = Number(res.headers?.['x-leaked-count'] || 0)
      if (sha256) {
        setLastCert({ fileName: file.name, boxCount, sha256, verifiedSafe, leakedCount })
      }

      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = `redacted_${file.name.replace(/\.[^.]+$/, '')}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      setError('Redaction failed. Make sure the Spring Boot backend is running on port 9090.')
    } finally {
      setExporting(false)
    }
  }

  const handleExportPng = () => {
    const canvas = canvasRef.current
    if (!canvas || !baseImageRef.current || !file) return
    const url = canvas.toDataURL('image/png')
    const a = document.createElement('a')
    a.href = url
    a.download = `redacted_${file.name.replace(/\.[^.]+$/, '')}_p${page + 1}.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const handleCertificate = async () => {
    if (!lastCert) return
    const res = await downloadCertificate(lastCert.fileName, lastCert.boxCount, lastCert.sha256)
    const url = URL.createObjectURL(res.data)
    const a = document.createElement('a')
    a.href = url
    a.download = `certificate_${lastCert.fileName.replace(/\.[^.]+$/, '')}.pdf`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const pageBoxCount = boxes.filter((b) => b.page === page).length

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          Manual Photo &amp; PDF Editor
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Auto-detect PII or drag to draw black boxes. Click any box to delete it. Metadata is stripped automatically on export.
        </p>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <label className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 px-3.5 py-2 text-sm font-semibold text-white cursor-pointer transition-colors">
          <Upload className="w-4 h-4" />
          Upload
          <input type="file" accept=".pdf,image/png,image/jpeg" onChange={handleFileChange} className="hidden" />
        </label>

        {file && (
          <button
            type="button"
            disabled={detecting}
            onClick={handleAutoDetect}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
          >
            {detecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Auto-Detect PII
          </button>
        )}

        {totalPages > 1 && (
          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              disabled={page === 0 || loading}
              onClick={() => handlePageChange(page - 1)}
              className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Page {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages - 1 || loading}
              onClick={() => handlePageChange(page + 1)}
              className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
            className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="px-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
            className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleUndo}
          disabled={pageBoxCount === 0}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
        >
          <Undo2 className="w-4 h-4" />
          Undo
        </button>

        <button
          type="button"
          onClick={handleClearPage}
          disabled={pageBoxCount === 0}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          Clear
        </button>

        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 px-1">
          {pageBoxCount} / {boxes.length} boxes
        </span>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto sm:ml-auto">
          <button
            type="button"
            onClick={handleExportPng}
            disabled={!file}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <FileImage className="w-4 h-4" />
            PNG
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={!file || boxes.length === 0 || exporting}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-white px-4 py-2 text-sm font-semibold text-white dark:text-slate-900 disabled:opacity-40 cursor-pointer transition-opacity"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {exporting ? 'Exporting...' : 'Download PDF'}
          </button>
        </div>
      </div>

      {lastCert && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            lastCert.verifiedSafe
              ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40'
              : 'border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/40'
          }`}
        >
          <div
            className={`flex flex-wrap items-center gap-2 ${
              lastCert.verifiedSafe
                ? 'text-emerald-800 dark:text-emerald-300'
                : 'text-amber-800 dark:text-amber-300'
            }`}
          >
            <ShieldCheck className="w-5 h-5 shrink-0" />
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                lastCert.verifiedSafe
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500 text-white'
              }`}
            >
              {lastCert.verifiedSafe
                ? 'VERIFIED SAFE • 0 LEAKS'
                : `${lastCert.leakedCount} POTENTIAL LEAK(S)`}
            </span>
            <span>
              Metadata stripped • SHA-256:{' '}
              <code className="font-mono text-xs">{lastCert.sha256.slice(0, 16)}…</code>
            </span>
          </div>
          <button
            type="button"
            onClick={handleCertificate}
            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            Download Certificate
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Canvas Preview */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm overflow-auto max-h-[75vh] text-center">
        {!file && (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 dark:text-slate-500">
            <ImageIcon className="w-12 h-12 mb-3 opacity-60" />
            <p className="text-sm font-medium">Upload a photo (PNG/JPG) or PDF to start selecting areas to blackout</p>
          </div>
        )}

        {loading && (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-violet-600 dark:text-violet-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            Rendering page...
          </div>
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{ width: zoom === 1 ? undefined : `${zoom * 100}%` }}
          className={`${file ? 'inline-block' : 'hidden'} ${zoom === 1 ? 'max-w-full' : 'max-w-none'} rounded-lg shadow-md cursor-crosshair touch-none`}
        />
      </div>
    </div>
  )
}