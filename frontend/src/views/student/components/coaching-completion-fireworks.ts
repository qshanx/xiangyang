// Decoration only: callers first confirm completion and finish the return navigation.
let stopCurrent: (() => void) | undefined

export function showCoachingCompletionFireworks() {
  stopCurrent?.()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) return
  canvas.className = 'coaching-completion-fireworks'
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2001'
  let width = window.innerWidth, height = window.innerHeight
  const scale = Math.min(window.devicePixelRatio || 1, 2)
  const resize = () => {
    width = window.innerWidth; height = window.innerHeight
    canvas.width = width * scale; canvas.height = height * scale
    context.setTransform(scale, 0, 0, scale, 0, 0)
  }
  resize()
  const theme = getComputedStyle(document.querySelector('[data-student-garden]') || document.body)
  const colors = ['--color-primary', '--color-secondary', '--color-success', '--color-warning']
    .map(token => theme.getPropertyValue(token).trim() || theme.color)
  const bursts = [{ x: .24, y: .35, delay: 0 }, { x: .76, y: .27, delay: 350 }, { x: .5, y: .42, delay: 700 }]
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', stop)
    window.removeEventListener('pagehide', stop)
    window.removeEventListener('resize', resize)
    canvas.remove()
    if (stopCurrent === stop) stopCurrent = undefined
  }
  const timer = window.setTimeout(stop, 2000)
  stopCurrent = stop
  document.addEventListener('visibilitychange', stop)
  window.addEventListener('pagehide', stop)
  window.addEventListener('resize', resize)
  document.body.append(canvas)
  const started = performance.now()
  const draw = (now: number) => {
    const elapsed = now - started
    if (elapsed >= 2000) { stop(); return }
    context.clearRect(0, 0, width, height)
    for (const [index, burst] of bursts.entries()) {
      const progress = (elapsed - burst.delay) / 1200
      if (progress < 0 || progress >= 1) continue
      const distance = Math.min(width * .25, 140) * (1 - Math.exp(-3 * progress))
      context.globalAlpha = (1 - progress) ** 1.5
      context.lineWidth = 2
      context.lineCap = 'round'
      for (let spark = 0; spark < 24; spark++) {
        const angle = spark * Math.PI / 12 + index * .2
        const reach = distance * (spark % 2 ? .75 : 1)
        const x = width * burst.x + Math.cos(angle) * reach
        const y = height * burst.y + Math.sin(angle) * reach + 36 * progress ** 2
        context.strokeStyle = colors[(spark + index) % colors.length]
        context.beginPath()
        context.moveTo(x, y)
        context.lineTo(x - Math.cos(angle) * 7 * (1 - progress), y - Math.sin(angle) * 7 * (1 - progress))
        context.stroke()
      }
    }
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
}
