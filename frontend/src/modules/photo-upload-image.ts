// One policy for capture, paste, drop and coaching attachments. Keep the successful
// result by original File identity so a lost upload response reuses identical bytes.
export const PHOTO_IMAGE_TARGET_BYTES = 8 * 1024 * 1024
export const PHOTO_IMAGE_MAX_LONG_EDGE = 4096
const MAX_INPUT_BYTES = 64 * 1024 * 1024
const MAX_INPUT_PIXELS = 80_000_000
const optimized = new WeakMap<File, File>()
const preparedSizes = new WeakMap<File, { width: number; height: number }>()
export const preparedPhotoImageSize = (file: File) => preparedSizes.get(file)
const optimizationGuidance = '图片暂时无法清晰优化，原始选择已保留。请裁剪题目区域、重新拍摄或分图上传。'
const desktopFormatGuidance = '无法读取所选图片。请重新选择 JPEG、PNG 或 WebP 图片，或用看图软件另存为 JPEG 后重选。'
const desktopPreparationGuidance = '这张图片无法清晰读取或优化。请裁剪、重拍或分图后重新选择 JPEG、PNG 或 WebP 图片。'

async function actualMime(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const equal = (signature: number[]) => signature.every((value, index) => bytes[index] === value)
  return equal([137, 80, 78, 71, 13, 10, 26, 10]) ? 'image/png'
    : equal([255, 216, 255]) ? 'image/jpeg'
    : equal([82, 73, 70, 70]) && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80 ? 'image/webp' : ''
}

async function needsOrientationNormalization(file: File) {
  if (file.type !== 'image/jpeg') return false
  // EXIF APP1 segments are limited to 64KiB; walk JPEG segments, skipping image
  // payloads without loading a large original into a second JS byte array.
  let offset = 2
  for (let segment = 0; segment < 128 && offset + 4 <= file.size; segment++) {
    const header = new DataView(await file.slice(offset, offset + 4).arrayBuffer())
    if (header.byteLength !== 4 || header.getUint8(0) !== 255) return false
    const marker = header.getUint8(1), length = header.getUint16(2)
    if (marker === 218 || marker === 217 || length < 2) return false
    if (marker === 225) {
      const bytes = new Uint8Array(await file.slice(offset + 4, offset + 2 + length).arrayBuffer())
      if (bytes[0] === 69 && bytes[1] === 120 && bytes[2] === 105 && bytes[3] === 102 && bytes[4] === 0 && bytes[5] === 0) {
        const exif = new DataView(bytes.buffer, 6, bytes.length - 6)
        if (exif.byteLength < 8) return false
        const littleEndian = exif.getUint16(0) === 0x4949
        if ((!littleEndian && exif.getUint16(0) !== 0x4d4d) || exif.getUint16(2, littleEndian) !== 42) return false
        const directory = exif.getUint32(4, littleEndian)
        if (directory + 2 > exif.byteLength) return false
        const count = exif.getUint16(directory, littleEndian)
        for (let index = 0; index < count; index++) {
          const entry = directory + 2 + index * 12
          if (entry + 12 > exif.byteLength) return false
          if (exif.getUint16(entry, littleEndian) === 274 && exif.getUint16(entry + 2, littleEndian) === 3 && exif.getUint32(entry + 4, littleEndian) === 1) {
            const orientation = exif.getUint16(entry + 8, littleEndian)
            return orientation >= 2 && orientation <= 8
          }
        }
      }
    }
    offset += length + 2
  }
  return false
}

export async function preparePhotoUpload(file: File, onOptimizing: () => void = () => {}, { normalizeFormat = false } = {}): Promise<File> {
  const cached = optimized.get(file)
  if (cached && !normalizeFormat) return cached
  const guidance = normalizeFormat ? desktopPreparationGuidance : optimizationGuidance
  if (!file.size || file.size > MAX_INPUT_BYTES) throw new Error(guidance)
  const type = await actualMime(file).catch(cause => {
    if (!normalizeFormat) throw cause
    throw new Error(desktopFormatGuidance)
  })
  if (normalizeFormat) {
    if (!type) throw new Error(desktopFormatGuidance)
    const suffix = type === 'image/jpeg' ? '.jpg' : type === 'image/png' ? '.png' : '.webp'
    const name = file.name.toLowerCase()
    if (file.type !== type || !(name.endsWith(suffix) || type === 'image/jpeg' && name.endsWith('.jpeg'))) {
      file = new File([file], file.name.replace(/\.[^.]+$/, '') + suffix, { type, lastModified: file.lastModified })
    }
  } else if (!type || type !== file.type) throw new Error('请选择真实的 JPEG、PNG 或 WebP 图片，文件类型与内容需要一致。')
  const url = URL.createObjectURL(file)
  const image = new Image()
  try {
    // Browser decoding applies EXIF orientation; draw the displayed orientation
    // once and do not copy EXIF into the encoded output (avoids a second rotation).
    image.src = url
    await image.decode()
    const { naturalWidth: width, naturalHeight: height } = image
    if (!width || !height || width * height > MAX_INPUT_PIXELS) throw new Error(guidance)
    if (file.size <= PHOTO_IMAGE_TARGET_BYTES && Math.max(width, height) <= PHOTO_IMAGE_MAX_LONG_EDGE && !await needsOrientationNormalization(file)) {
      preparedSizes.set(file, { width, height })
      return file
    }
    onOptimizing()
    const scale = Math.min(1, PHOTO_IMAGE_MAX_LONG_EDGE / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error(guidance)
    context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    try {
      // Never silently chase the byte limit with tiny dimensions or poor quality.
      for (const quality of [0.92, 0.86, 0.8]) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
        if (blob?.size && blob.size <= PHOTO_IMAGE_TARGET_BYTES) {
          const result = new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified })
          optimized.set(file, result)
          preparedSizes.set(result, { width: canvas.width, height: canvas.height })
          return result
        }
      }
      throw new Error(guidance)
    } finally { canvas.width = 0; canvas.height = 0 }
  } catch (cause) {
    if (cause instanceof Error && cause.message === guidance) throw cause
    throw new Error(guidance)
  } finally { image.src = ''; URL.revokeObjectURL(url) }
}
