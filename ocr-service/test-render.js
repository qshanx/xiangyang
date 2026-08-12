/**
 * Test: Render first page of a scanned PDF, OCR it, verify output.
 * Usage: node test-render.js path/to/pdf.pdf
 */
const fs = require('fs');
const path = require('path');

async function main() {
  const filePath = process.argv[2] || '../backend/uploads/1782091764406-575381016.pdf';
  if (!fs.existsSync(filePath)) {
    console.error('File not found:', filePath);
    process.exit(1);
  }

  console.log('Testing PDF:', filePath);
  const stat = fs.statSync(filePath);
  console.log('Size:', (stat.size / 1024 / 1024).toFixed(1), 'MB');

  // 1. pdfjs-dist page count
  console.log('\n--- Step 1: pdfjs-dist page count ---');
  const pdfjsLib = await import('pdfjs-dist');
  const buf = fs.readFileSync(filePath);
  const doc = await pdfjsLib.getDocument({ data: buf.buffer }).promise;
  console.log('Pages:', doc.numPages);

  // 2. Render page 1
  console.log('\n--- Step 2: Render page 1 ---');
  const { createCanvas } = require('@napi-rs/canvas');
  const page = await doc.getPage(1);
  const scale = 2.0;
  const viewport = page.getViewport({ scale });
  const w = Math.floor(viewport.width);
  const h = Math.floor(viewport.height);
  console.log(`Viewport: ${w}x${h}`);

  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  await page.render({ canvasContext: ctx, viewport }).promise;

  const pngBuf = await canvas.encode('png');
  const outPath = '/tmp/test_page1.png';
  fs.writeFileSync(outPath, pngBuf);
  console.log('Rendered to:', outPath, `(${pngBuf.length} bytes)`);

  // 3. OCR the rendered page
  console.log('\n--- Step 3: OCR rendered page ---');
  const { createWorker } = require('tesseract.js');
  console.log('Starting tesseract.js worker...');
  const worker = await createWorker('chi_sim+eng');
  try {
    const result = await worker.recognize(outPath);
    const text = (result.data?.text || '').trim();
    console.log('OCR result length:', text.length, 'chars');
    console.log('First 300 chars:', text.substring(0, 300));
    console.log('OCR confidence:', result.data?.confidence);
    if (text.length > 50) {
      console.log('\n✅ OCR SUCCESS: Text extracted');
    } else {
      console.log('\n⚠️ OCR produced very little text');
    }
  } finally {
    await worker.terminate();
  }

  await doc.destroy();
  console.log('\nDone.');
}
main().catch(e => console.error('FAIL:', e.message, e.stack?.substring(0, 300)));
