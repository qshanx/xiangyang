export function frontendAssetCacheControl(filePath: string): string | undefined {
  const normalized = filePath.replaceAll('\\', '/')
  const name = normalized.slice(normalized.lastIndexOf('/') + 1)
  if (name === 'index.html' || name === 'service-worker.js' || name === 'manifest.webmanifest') {
    return 'no-cache'
  }
  if (normalized.includes('/assets/') && /-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(name)) {
    return 'public, max-age=31536000, immutable'
  }
  return undefined
}
