// Real, decodable files for both the HTTP retry test and the isolated database path.
export function chooseQuestionImage(page, kind, selector = 'input[aria-label="补传错题原图"]') {
  return page.$eval(selector, async (input, kind) => {
    const large = kind === 'large'
    const canvas = document.createElement('canvas')
    canvas.width = large ? 2300 : 120
    canvas.height = large ? 1700 : 80
    const ctx = canvas.getContext('2d')
    if (large) {
      const pixels = ctx.createImageData(canvas.width, canvas.height)
      let seed = 17
      for (let i = 0; i < pixels.data.length; i += 4) {
        seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5
        pixels.data[i] = seed & 255; pixels.data[i + 1] = (seed >>> 8) & 255
        pixels.data[i + 2] = (seed >>> 16) & 255; pixels.data[i + 3] = 255
      }
      ctx.putImageData(pixels, 0, 0)
    }
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 320, 65)
    ctx.fillStyle = '#111'; ctx.font = '24px sans-serif'; ctx.fillText('1/2 + 3/4 = ?', 5, 40)
    const blob = kind === 'invalid' ? new Blob(['broken']) : await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
    const transfer = new DataTransfer()
    transfer.items.add(new File([blob], 'original.png', { type: 'image/png' }))
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return blob.size
  }, kind)
}

export async function readQuestionImage(page, selector) {
  await page.waitForFunction(s => document.querySelector(s)?.naturalWidth > 0, {}, selector)
  return page.$eval(selector, async img => {
    const blob = await (await fetch(img.src)).blob()
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))]
    return { type: blob.type, size: blob.size, width: img.naturalWidth, height: img.naturalHeight, hash }
  })
}
