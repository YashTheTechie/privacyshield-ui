import { useEffect, useRef, useState } from 'react'
import {
  Upload, Undo2, Trash2, Download, ChevronLeft, ChevronRight,
  Loader2, Image as ImageIcon, Sparkles, ZoomIn, ZoomOut, ShieldCheck, FileImage, X
} from 'lucide-react'
import { Page, ErrorBox, card, button, muted } from '../components/ui'
import { detectBoxes, downloadCertificate, manualRedact } from '../api/client'
import { saveSessionFile } from '../utils/sessionFiles'
const ACCEPT = '.pdf,image/png,image/jpeg'
const SECONDARY = 'inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer'
const ICON = 'rounded-lg p-1.5 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer'
const GROUP = 'inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold'

const baseName = (name) => name.replace(/\.[^.]+$/, '')

const save = (href, name) => {
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
}

const saveBlob = (blob, name) => {
  const url = URL.createObjectURL(blob)
  save(url, name)
  URL.revokeObjectURL(url)
}

// Topmost box on this page that contains the point (0 to 1 coordinates)
const hitTest = (list, page, x, y) => {
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i]
    if (b.page === page && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) return i
  }
  return -1
}

export default function ManualEditorPage() {
  const canvasRef = useRef(null)
  const pdfDocRef = useRef(null)
  const baseImageRef = useRef(null)
  const drawingRef = useRef(null) // { startX, startY, curX, curY }

  const [file, setFile] = useState(null)
  const [page, setPage] = useState(0) // 0-indexed to match backend ManualBox
  const [totalPages, setTotalPages] = useState(1)
  const [boxes, setBoxes] = useState([]) // { id, page, x, y, width, height, label, source, enabled }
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
      const rect = [b.x * canvas.width, b.y * canvas.height, b.width * canvas.width, b.height * canvas.height]
      ctx.save()
      ctx.fillStyle = b.enabled ? '#000000' : 'rgba(124, 58, 237, 0.14)'
      ctx.fillRect(...rect)
      ctx.setLineDash(b.enabled ? [] : [6, 4])
      ctx.strokeStyle = '#7c3aed'
      ctx.lineWidth = b.enabled ? 1.5 : 2
      ctx.strokeRect(...rect)
      ctx.restore()
    }

    const d = drawingRef.current
    if (d) {
      const rect = [Math.min(d.startX, d.curX), Math.min(d.startY, d.curY), Math.abs(d.curX - d.startX), Math.abs(d.curY - d.startY)]
      ctx.setLineDash([])
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)'
      ctx.fillRect(...rect)
      ctx.strokeStyle = '#7c3aed'
      ctx.lineWidth = 2
      ctx.strokeRect(...rect)
    }
  }

  // Image onload callbacks run later, so they must call the latest redraw
  const redrawRef = useRef(redraw)
  redrawRef.current = redraw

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
      const temp = document.createElement('canvas')
      temp.width = viewport.width
      temp.height = viewport.height
      await pdfPage.render({ canvasContext: temp.getContext('2d'), viewport }).promise

      await new Promise((resolve) => {
        const img = new Image()
        img.onload = () => {
          canvas.width = temp.width
          canvas.height = temp.height
          baseImageRef.current = img
          redrawRef.current()
          resolve()
        }
        img.src = temp.toDataURL('image/png')
      })
    } finally {
      setLoading(false)
    }
  }

  const handleToggleType = (label, checked) => {
    setBoxes((prev) => prev.map((b) => (b.label === label ? { ...b, enabled: checked } : b)))
  }

  const handleToggleAll = (checked) => {
    setBoxes((prev) => prev.map((b) => ({ ...b, enabled: checked })))
  }

  const handleDeleteBox = (id) => {
    setBoxes((prev) => prev.filter((b) => b.id !== id))
  }

  const handleUndo = () => {
    setBoxes((prev) => {
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].page === page) return [...prev.slice(0, i), ...prev.slice(i + 1)]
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
    e.target.value = '' // allows choosing the same file again

    setError('')
    setLastCert(null)
    setFile(selected)
    setBoxes([])
    setPage(0)
    setTotalPages(1)
    setZoom(1)

    // Drop the previous document so it can't appear under the new file name
    pdfDocRef.current = null
    baseImageRef.current = null
    if (canvasRef.current) canvasRef.current.width = 0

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
      const url = URL.createObjectURL(selected)
      const img = new Image()
      img.onload = () => {
        const canvas = canvasRef.current
        if (!canvas) return
        canvas.width = img.width
        canvas.height = img.height
        baseImageRef.current = img
        redrawRef.current()
        URL.revokeObjectURL(url)
      }
      img.onerror = () => setError('Unsupported image format. Please upload PNG or JPG.')
      img.src = url
    }
  }

  const handleAutoDetect = async () => {
    setError('')
    setDetecting(true)
    try {
      const res = await detectBoxes(file)
      const found = Array.isArray(res.data) ? res.data : []
      if (!found.length) {
        setError('No PII patterns found automatically. Draw boxes manually below.')
        return
      }
      const now = Date.now()
      setBoxes((prev) => [
        ...prev,
        ...found.map((b, i) => ({
          ...b,
          id: `auto-${b.page ?? 0}-${i}-${now}`,
          label: b.label || 'AUTO',
          source: 'AUTO',
          enabled: true,
        })),
      ])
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
    if (e.button !== 0 || !baseImageRef.current) return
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
    const canvas = canvasRef.current
    canvas.releasePointerCapture(e.pointerId)

    const rw = Math.abs(d.curX - d.startX)
    const rh = Math.abs(d.curY - d.startY)

    if (rw > 4 && rh > 4) {
      setBoxes((prev) => [
        ...prev,
        {
          id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          page,
          x: Math.min(d.startX, d.curX) / canvas.width,
          y: Math.min(d.startY, d.curY) / canvas.height,
          width: rw / canvas.width,
          height: rh / canvas.height,
          label: 'MANUAL',
          source: 'MANUAL',
          enabled: true,
        },
      ])
    } else {
      // A single click inside a box turns its redaction on or off
      const i = hitTest(boxes, page, d.curX / canvas.width, d.curY / canvas.height)
      if (i === -1) redraw()
      else setBoxes((prev) => prev.map((b, n) => (n === i ? { ...b, enabled: !b.enabled } : b)))
    }
  }

  // Right-click removes a box
  const handleContextMenu = (e) => {
    if (!baseImageRef.current) return
    const canvas = canvasRef.current
    const p = getCoords(e)
    const i = hitTest(boxes, page, p.x / canvas.width, p.y / canvas.height)
    if (i === -1) return
    e.preventDefault()
    handleDeleteBox(boxes[i].id)
  }

  const handleExportPdf = async () => {
    const activeBoxes = boxes
      .filter((b) => b.enabled)
      .map(({ page, x, y, width, height, label }) => ({ page, x, y, width, height, label }))

    setError('')
    setExporting(true)
    try {
      const res = await manualRedact(file, activeBoxes)
      const sha256 = res.headers?.['x-output-sha256'] || ''
      if (sha256) {
        setLastCert({
          fileName: file.name,
          sha256,
          boxCount: Number(res.headers?.['x-boxes-applied'] || activeBoxes.length),
          verifiedSafe: res.headers?.['x-verified-safe'] === 'true',
          leakedCount: Number(res.headers?.['x-leaked-count'] || 0),
        })
      }
      saveBlob(res.data, `redacted_${baseName(file.name)}.pdf`)
      saveSessionFile(file.name, new Blob([res.data], { type: 'application/pdf' }))
    } catch {
      setError('Redaction failed. Make sure the Spring Boot backend is running on port 9090.')
    } finally {
      setExporting(false)
    }
  }

  const handleExportPng = () => {
    const canvas = canvasRef.current
    const baseImage = baseImageRef.current
    if (!canvas || !baseImage || !file) return

    // A clean offscreen canvas keeps the dashed outlines out of the export
    const out = document.createElement('canvas')
    out.width = canvas.width
    out.height = canvas.height
    const ctx = out.getContext('2d')
    ctx.drawImage(baseImage, 0, 0, out.width, out.height)
    ctx.fillStyle = '#000000'
    for (const b of boxes) {
      if (b.page !== page || !b.enabled) continue
      ctx.fillRect(b.x * out.width, b.y * out.height, b.width * out.width, b.height * out.height)
    }
    save(out.toDataURL('image/png'), `redacted_${baseName(file.name)}_p${page + 1}.png`)
  }

  const handleCertificate = async () => {
    if (!lastCert) return
    try {
      const res = await downloadCertificate(lastCert.fileName, lastCert.boxCount, lastCert.sha256)
      saveBlob(res.data, `certificate_${baseName(lastCert.fileName)}.pdf`)
    } catch {
      setError('Could not download the certificate. Please try again.')
    }
  }

  const pageBoxCount = boxes.filter((b) => b.page === page).length
  const activeBoxCount = boxes.filter((b) => b.enabled).length
  const labels = [...new Set(boxes.map((b) => b.label))]
  const allSelected = boxes.length > 0 && activeBoxCount === boxes.length
  const safe = lastCert?.verifiedSafe

  return (
    <Page title="Manual Photo & PDF Editor" text="Drag to draw a box, or auto-detect. Click a box to turn it on or off, and use × to remove it.">
      <div className={`${card} !p-3 flex flex-wrap items-center gap-2`}>
        <label className={button}>
          <Upload className="w-4 h-4" /> Upload
          <input type="file" accept={ACCEPT} onChange={handleFileChange} className="sr-only" />
        </label>

        {file && (
          <button type="button" disabled={detecting || loading} onClick={handleAutoDetect} className={SECONDARY}>
            {detecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Auto-detect PII
          </button>
        )}

        {totalPages > 1 && (
          <div className={GROUP}>
            <button type="button" className={ICON} disabled={page === 0 || loading} onClick={() => handlePageChange(page - 1)} aria-label="Previous page">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2">Page {page + 1} / {totalPages}</span>
            <button type="button" className={ICON} disabled={page >= totalPages - 1 || loading} onClick={() => handlePageChange(page + 1)} aria-label="Next page">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className={GROUP}>
          <button type="button" className={ICON} onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} aria-label="Zoom out">
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="px-1.5">{Math.round(zoom * 100)}%</span>
          <button type="button" className={ICON} onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))} aria-label="Zoom in">
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        <button type="button" onClick={handleUndo} disabled={!pageBoxCount} className={SECONDARY}>
          <Undo2 className="w-4 h-4" /> Undo
        </button>
        <button type="button" onClick={handleClearPage} disabled={!pageBoxCount} className={SECONDARY}>
          <Trash2 className="w-4 h-4" /> Clear page
        </button>
        <span className={muted}>{activeBoxCount} / {boxes.length} active</span>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto sm:ml-auto">
          <button type="button" onClick={handleExportPng} disabled={!file || loading} className={SECONDARY}>
            <FileImage className="w-4 h-4" /> PNG
          </button>
          <button type="button" onClick={handleExportPdf} disabled={!file || !activeBoxCount || exporting} className={button}>
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {exporting ? 'Exporting…' : 'Download PDF'}
          </button>
        </div>
      </div>

      {boxes.length > 0 && (
        <div className={`${card} !py-3 flex flex-wrap items-center gap-2`}>
          <span className="text-sm font-semibold mr-1">Redact fields:</span>
          {labels.map((label) => {
            const ofType = boxes.filter((b) => b.label === label)
            const on = ofType.filter((b) => b.enabled).length
            return (
              <label key={label} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${on ? 'bg-violet-600 text-white border-violet-600' : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700'}`}>
                <input type="checkbox" checked={on === ofType.length} onChange={(e) => handleToggleType(label, e.target.checked)} />
                {label} ({on}/{ofType.length})
              </label>
            )
          })}
          <button type="button" onClick={() => handleToggleAll(!allSelected)} className="ml-auto text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer">
            {allSelected ? 'Deselect all' : 'Select all'}
          </button>
        </div>
      )}

      {lastCert && (
        <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${safe ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950' : 'border-amber-400 bg-amber-50 dark:bg-amber-950'}`}>
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="w-5 h-5 shrink-0" />
            <strong>{safe ? 'Verified safe, 0 leaks' : `${lastCert.leakedCount} potential leak(s)`}</strong>
            <span>Metadata stripped. SHA-256: <code className="text-xs">{lastCert.sha256.slice(0, 16)}…</code></span>
          </div>
          <button type="button" onClick={handleCertificate} className={SECONDARY}>Download certificate</button>
        </div>
      )}

      <ErrorBox message={error} />

      <div className={`${card} overflow-auto max-h-[75vh] text-center`}>
        {!file && (
          <label className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-violet-400 bg-slate-50 dark:bg-slate-950 py-16 cursor-pointer hover:bg-violet-50 dark:hover:bg-slate-800">
            <ImageIcon className="w-12 h-12 text-violet-500" />
            <span className="font-semibold">Choose a photo or PDF</span>
            <span className={muted}>PNG, JPG or PDF</span>
            <input type="file" accept={ACCEPT} onChange={handleFileChange} className="sr-only" />
          </label>
        )}

        {loading && (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-violet-600 dark:text-violet-400">
            <Loader2 className="w-4 h-4 animate-spin" /> Rendering page…
          </div>
        )}

        <div
          style={{ width: zoom === 1 ? undefined : `${zoom * 100}%` }}
          className={`${file && !loading ? 'inline-block' : 'hidden'} ${zoom === 1 ? 'max-w-full' : 'max-w-none'} relative align-top`}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onContextMenu={handleContextMenu}
            className="block w-full h-auto rounded-lg shadow-md cursor-crosshair touch-none"
          />
          {boxes
            .filter((b) => b.page === page)
            .map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => handleDeleteBox(b.id)}
                title={`Remove ${b.label} box`}
                aria-label={`Remove ${b.label} box`}
                style={{ left: `${(b.x + b.width) * 100}%`, top: `${b.y * 100}%` }}
                className="absolute z-10 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center w-4 h-4 rounded-full bg-red-600 hover:bg-red-700 text-white cursor-pointer"
              >
                <X className="w-2.5 h-2.5" strokeWidth={3} />
              </button>
            ))}
        </div>
      </div>
    </Page>
  )
}