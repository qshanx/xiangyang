import type { Mark, Scene } from './coachScene'

export function displayNumber(value: number, span = 1) {
  const decimals = Math.min(12, Math.max(3, Math.ceil(2 - Math.log10(span))))
  return String(Number(value.toFixed(decimals)))
}

function ticks(low: number, high: number) {
  const unit = 10 ** Math.floor(Math.log10((high - low) / 4))
  const step = ([1, 2, 2.5, 5, 10].find(n => n * unit >= (high - low) / 5) ?? 10) * unit
  const first = Math.ceil(low / step - 1e-9) * step
  return Array.from({length: 7}, (_, i) => first + step * i).filter(n => n <= high + step * 1e-9)
}

// Compute the camera and static curves once. All views share the scene's parameter,
// and drawing a moving point never recomputes the whole path.
export function projectView(scene: Scene, index: number) {
  const frames = scene.samples.map(frame => frame[index])
  const axes = scene.views[index].axes
  const width = scene.views.length === 2 ? 390 : 736, height = 282
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity
  function include(x: number, y: number, r = 0) {
    left = Math.min(left, x - r)
    right = Math.max(right, x + r)
    low = Math.min(low, y - r)
    high = Math.max(high, y + r)
  }
  for (const marks of frames) {
    for (const { kind, values: [x, y, u, v] } of marks) {
      include(x, y, kind === 'circle' ? u : 0)
      if (kind === 'line' || kind === 'arrow') include(u, v)
    }
  }
  if (right - left < 1e-10) { left--; right++ }
  if (high - low < 1e-10) { low--; high++ }
  const xt = axes ? ticks(left,right) : [], yt = axes ? ticks(low,high) : []
  const xText = (n: number) => displayNumber(n, right-left)
  const yText = (n: number) => displayNumber(n, high-low)
  const gutter = Math.max(56, ...yt.map(t => 15 + 8 * yText(t).length))
  const x0 = axes ? gutter : 28, x1 = width - Math.max(24, ...xt.map(t => 4 + 4*xText(t).length))
  const y0 = 38, y1 = height - 36
  const regular = !axes || frames[0].some(mark => mark.kind === 'circle' || mark.kind === 'trace')
  const sx = (x1 - x0) / (right - left), sy = (y1 - y0) / (high - low)
  const scaleX = regular ? Math.min(sx,sy) : sx
  const scaleY = regular ? scaleX : sy
  const x = (n: number) => (x0+x1)/2 + (n - (left+right)/2)*scaleX
  const y = (n: number) => (y0+y1)/2 - (n - (high+low)/2)*scaleY
  const curves = frames[0].map(({kind}, j) => {
    if (kind !== 'plot' && kind !== 'trace') return
    return frames.map((row, i) => {
      const [u, v] = row[j].values
      return (i ? 'L' : 'M') + x(u).toFixed(2) + ' ' + y(v).toFixed(2)
    }).join('')
  })
  let tracking = frames[0].findIndex(mark => mark.kind === 'plot' || mark.kind === 'trace')
  if (tracking < 0 && scene.param) tracking = frames[0].findIndex((mark, i) =>
    mark.kind === 'point' && frames.some(row => row[i].values.some((n,j) => n !== mark.values[j])))
  function fraction(px: number, py: number) {
    if (tracking < 0) return Math.min(1, Math.max(0, (px - x0)/(x1-x0)))
    if (frames[0][tracking].kind === 'plot' && scene.param) {
      return Math.min(1, Math.max(0, (px - x(scene.param.min)) / (x(scene.param.max) - x(scene.param.min))))
    }
    // A parametric curve may double back. Follow the nearest sampled point in two dimensions.
    let best = Infinity, nearest = 0
    frames.forEach((marks, i) => {
      const [u,v] = marks[tracking].values
      const d = Math.hypot(x(u) - px, y(v) - py)
      if (d < best) { best = d; nearest = i }
    })
    return scene.param ? (scene.times[nearest] - scene.param.min) / (scene.param.max - scene.param.min) : 0
  }
  function label({values:[u,v],label}: Mark) {
    const flipped = x(u) > width * .63
    return { x: x(u) + (flipped ? -10 : 10), y: y(v) + (y(v) < y0 + 22 ? 20 : -10),
      anchor: flipped ? 'end' : 'start', value: label }
  }
  return { width, height, x, y, scaleX, axes, curves, fraction, label, tracking,
    left:x(left), right:x(right), top:y(high), bottom:y(low),
    xt, yt, xText, yText }
}
