import axios from 'axios'
import { getSessionId } from '../utils/session'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:9090',
})

api.interceptors.request.use((config) => {
  config.headers['X-Session-Id'] = getSessionId()
  return config
})

export const checkHealth = () => api.get('/api/reports/summary')

export const redactAndExportPdf = (
  file,
  format = 'REDACTED',
  customKeywords = [],
  excludedTypes = []
) => {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('format', format)
  customKeywords.forEach((kw) => {
    if (kw.trim()) formData.append('customKeywords', kw.trim())
  })
  excludedTypes.forEach((type) => {
    if (type.trim()) formData.append('excludedTypes', type.trim())
  })
  return api.post('/api/pdf/redact-export', formData, { responseType: 'blob' })
}

export const detectBoxes = (file, customKeywords = []) => {
  const formData = new FormData()
  formData.append('file', file)
  customKeywords.forEach((kw) => {
    if (kw.trim()) formData.append('customKeywords', kw.trim())
  })
  return api.post('/api/pdf/detect-boxes', formData)
}

export const manualRedact = (file, boxes = []) => {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('boxes', JSON.stringify(boxes))
  return api.post('/api/pdf/manual-redact', formData, { responseType: 'blob' })
}

export const downloadCertificate = (fileName, boxCount, sha256) => {
  const params = new URLSearchParams({
    fileName,
    boxCount: String(boxCount),
    sha256,
  })
  return api.post('/api/pdf/certificate', params, { responseType: 'blob' })
}

export const verifyRedaction = (file, originalValues = []) => {
  const formData = new FormData()
  formData.append('file', file)
  originalValues.forEach((val) => {
    if (val.trim()) formData.append('originalValues', val.trim())
  })
  return api.post('/api/pdf/verify-redaction', formData)
}

export const batchScan = (files) => {
  const formData = new FormData()
  Array.from(files).forEach((f) => formData.append('files', f))
  return api.post('/api/pdf/batch-scan', formData)
}

export const getSummary = () => api.get('/api/reports/summary')
export const getScans = () => api.get('/api/reports/scans')
export const getAuditLogs = () => api.get('/api/reports/audit-logs')
export const clearSession = () => api.post('/api/reports/session/clear')

export default api