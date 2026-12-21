import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import WorkspacePage from './pages/WorkspacePage'
import ManualEditorPage from './pages/ManualEditorPage'
import BatchScanPage from './pages/BatchScanPage'
import VerifyPdfPage from './pages/VerifyPdfPage'
import ReportsPage from './pages/ReportsPage'

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
          <Routes>
            <Route path="/" element={<WorkspacePage />} />
            <Route path="/manual" element={<ManualEditorPage />} />
            <Route path="/batch" element={<BatchScanPage />} />
            <Route path="/verify" element={<VerifyPdfPage />} />
            <Route path="/reports" element={<ReportsPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}