export const canEditPhotoRegion = (state: 'loading' | 'ready' | 'failed' | undefined) => state === 'ready'

export async function loadDecodedPhotoImage(
  fetchBlob: () => Promise<Blob>,
  decode: (url: string) => Promise<void> = async url => { const image = new Image(); image.src = url; await image.decode() },
  createUrl: (blob: Blob) => string = blob => URL.createObjectURL(blob),
  revokeUrl: (url: string) => void = url => URL.revokeObjectURL(url),
): Promise<string> {
  const blob = await fetchBlob()
  const url = createUrl(blob)
  try { await decode(url); return url }
  catch (cause) { revokeUrl(url); throw cause }
}
