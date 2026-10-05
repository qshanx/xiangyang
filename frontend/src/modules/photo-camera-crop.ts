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
