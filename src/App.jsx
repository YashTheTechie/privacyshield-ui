import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar'
import WorkspacePage from './pages/WorkspacePage'
import ManualEditorPage from './pages/ManualEditorPage'
import BatchScanPage from './pages/BatchScanPage'
import VerifyPdfPage from './pages/VerifyPdfPage'
import ReportsPage from './pages/ReportsPage'

function AnimatedRoutes() {
  const { pathname } = useLocation()

  // Start each page at the top
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  return (
    <div key={pathname} className="page">
      <Routes>
        <Route path="/" element={<WorkspacePage />} />
        <Route path="/manual" element={<ManualEditorPage />} />
        <Route path="/batch" element={<BatchScanPage />} />
        <Route path="/verify" element={<VerifyPdfPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col">
        <Navbar />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          <AnimatedRoutes />
        </main>
      </div>
    </BrowserRouter>
  )
}