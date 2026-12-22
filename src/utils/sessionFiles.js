// In-memory store for the current browser tab only (never saved to DB/localStorage)
const fileUrlMap = new Map()

export function saveSessionFile(fileName, blob) {
  if (!fileName || !blob) return null
  const key = fileName.trim().toLowerCase()

  // Free old URL if the same file name is re-uploaded in this session
  if (fileUrlMap.has(key)) {
    URL.revokeObjectURL(fileUrlMap.get(key))
  }

  const objectUrl = URL.createObjectURL(blob)
  fileUrlMap.set(key, objectUrl)
  return objectUrl
}

export function getSessionFileUrl(fileName) {
  if (!fileName) return null
  return fileUrlMap.get(fileName.trim().toLowerCase()) || null
}

export function clearSessionFiles() {
  for (const url of fileUrlMap.values()) {
    URL.revokeObjectURL(url)
  }
  fileUrlMap.clear()
}