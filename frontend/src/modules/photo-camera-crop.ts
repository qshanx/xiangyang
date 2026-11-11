import type { Rect } from './photo-study'

// The video uses object-fit: cover. Return fractions of the original frame,
// including the parts hidden outside the viewfinder, so upload resizing is safe.
export function cameraCropToSource(rect: Rect, sourceWidth: number, sourceHeight: number, viewWidth: number, viewHeight: number): Rect {
  const scale = Math.max(viewWidth / sourceWidth, viewHeight / sourceHeight)
  const width = sourceWidth * scale, height = sourceHeight * scale
  return { x: ((width - viewWidth) / 2 + rect.x * viewWidth) / width,
    y: ((height - viewHeight) / 2 + rect.y * viewHeight) / height,
    width: rect.width * viewWidth / width, height: rect.height * viewHeight / height }
}

// A clockwise preview rotation never changes the uploaded bytes or their axes.
export function rotatedCropToSource(rect: Rect, turns: number): Rect {
  switch ((turns % 4 + 4) % 4) {
    case 1: return { x: rect.y, y: 1 - rect.x - rect.width, width: rect.height, height: rect.width }
    case 2: return { x: 1 - rect.x - rect.width, y: 1 - rect.y - rect.height, width: rect.width, height: rect.height }
    case 3: return { x: 1 - rect.y - rect.height, y: rect.x, width: rect.height, height: rect.width }
    default: return { ...rect }
  }
}
