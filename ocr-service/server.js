/**
 * xiangyang-ocr-service/server.js
 *
 * 独立 OCR 服务 — 接收 PDF，提取文字。
 *
 * 策略（按优先级）：
 *   1. pdfjs-dist getTextContent() — 提取文本层（支持大部分PDF，包括pdf-parse不兼容的）
 *   2. pdftoppm (poppler-utils) → tesseract.js — Linux OCR
 *   3. pdfjs + @napi-rs/canvas → tesseract.js — 跨平台 OCR 回退
 *
 * API：
 *   POST /ocr   — 上传 PDF，返回识别文本
 *   GET  /health — 健康检查
 *
 * 部署：
 *   node server.js      # 默认 3090 端口
 *   curl -F "file=@doc.pdf" http://localhost:3090/ocr
 */
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execSync } = require('child_process');

const app = express();
const PORT = process.env.OCR_PORT || 3090;
const MAX_PAGES = parseInt(process.env.OCR_MAX_PAGES || '300', 10);
const upload = multer({ dest: os.tmpdir() + '/xy-ocr-uploads/' });

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'xiangyang-ocr', version: '1.0.0' });
});

// ─── OCR 主入口 ───
app.post('/ocr', upload.single('file'), async (req, res) => {
  const startTime = Date.now();
  if (!req.file) return res.status(400).json({ error: '请上传PDF文件' });

  const filePath = req.file.path;
  const originalName = req.file.originalname;

  try {
    const pageCount = await getPageCount(filePath);
    if (pageCount > MAX_PAGES) throw new Error(`PDF 页数(${pageCount})超过限制(${MAX_PAGES})`);
    if (pageCount === 0) throw new Error('无法获取 PDF 页数');

    // ─── 策略1: pdfjs-dist 文本提取 ───
    let totalText = 0;
    let textByPages = [];
    let textPages = 0;
    try {
      const pdfjsLib = await importPdfjs();
      const buf = fs.readFileSync(filePath);
      const doc = await pdfjsLib.getDocument({ data: buf.buffer || buf }).promise;

      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const tc = await page.getTextContent();
        const pageText = tc.items.map(item => item.str).join(' ').trim();
        textByPages.push(pageText);
        totalText += pageText.length;
        if (pageText.length > 50) textPages++;
      }
      console.log(`[OCR] pdfjs text: ${doc.numPages}p, ${textPages}p with text, ${totalText}c`);
      doc.destroy();
    } catch (e) {
      console.log(`[OCR] pdfjs text failed: ${e.message}`);
    }

    // 文本充足 → 直接返回
    // 严格阈值: >50%的页面有实际文本内容(>50字/页), 且平均>100字符/页
    if (textPages > pageCount * 0.5 && totalText > pageCount * 100) {
      const fullText = textByPages.map((t, i) => `--- 第 ${i + 1} 页 ---\n${t}`).join('\n\n');
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`[OCR] Text done: ${pageCount}p, ${totalText}c, ${elapsed}s`);
      cleanup(filePath);
      return res.json({
        success: true, pages: pageCount, text: fullText.trim(),
        duration: elapsed + 's', confidence: 'high', source: 'text-extraction',
      });
    }

    // ─── 策略2: OCR 渲染 → 识别 ───
    console.log(`[OCR] Text insufficient (${totalText}c), rendering for OCR...`);
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xy-ocr-pages-'));
    try {
      const pageImages = await renderPdfPages(filePath, tempDir, pageCount);
      const pageTexts = [];
      let fullText2 = '';
      for (let i = 0; i < pageImages.length; i++) {
        const pageText = await ocrImage(pageImages[i], i + 1, pageCount);
        pageTexts.push(pageText);
        fullText2 += `\n\n--- 第 ${i + 1} 页 ---\n${pageText}`;
        try { if (i < pageImages.length - 5) fs.unlinkSync(pageImages[i]); } catch {}
      }
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`[OCR] OCR done: ${pageCount}p, ${fullText2.length}c, ${elapsed}s`);
      return res.json({
        success: true, pages: pageCount, text: fullText2.trim(),
        duration: elapsed + 's', confidence: 'medium', source: 'ocr',
      });
    } catch (ocrErr) {
      // OCR 不可用：返回 pdfjs 提取到的文本（如果有）
      if (totalText > 0) {
        const fullText = textByPages.map((t, i) => `--- 第 ${i + 1} 页 ---\n${t}`).join('\n\n');
        return res.json({
          success: true, pages: pageCount, text: fullText.trim(),
          duration: ((Date.now() - startTime) / 1000).toFixed(1) + 's',
          confidence: 'low', source: 'partial-text',
          warning: '部分页面无文本层，OCR引擎不可用',
        });
      }
      return res.json({ success: false, error: ocrErr.message, pages: 0, text: '' });
    } finally {
      try { fs.rmSync(tempDir, { recursive: true }); } catch {}
    }
  } catch (err) {
    console.error(`[OCR] Error: ${err.message}`);
    res.status(200).json({ success: false, error: err.message, pages: 0, text: '' });
  } finally {
    cleanup(filePath);
  }
});

function cleanup(fp) { try { fs.unlinkSync(fp); } catch {} }

// ─── PDF 页数 ───
async function getPageCount(filePath) {
  try {
    const pdfjsLib = await importPdfjs();
    const buf = fs.readFileSync(filePath);
    const doc = await pdfjsLib.getDocument({ data: buf.buffer || buf }).promise;
    const n = doc.numPages;
    doc.destroy();
    return n;
  } catch {
    return 0;
  }
}

// ─── 渲染 PDF 页面为图片 ───
async function renderPdfPages(filePath, outputDir, pageCount) {
  const images = [];

  // 方法 1: pdftoppm (Linux)
  try {
    const ppmDir = path.join(outputDir, 'ppm');
    fs.mkdirSync(ppmDir);
    execSync(`pdftoppm -png -r 200 "${filePath}" "${ppmDir}/page"`, { timeout: 300000 });
    const files = fs.readdirSync(ppmDir).sort();
    for (const f of files) { if (f.endsWith('.png')) images.push(path.join(ppmDir, f)); }
    if (images.length > 0) { console.log(`[Render] pdftoppm: ${images.length}`); return images; }
  } catch (e) { console.log(`[Render] pdftoppm unavailable: ${e.message}`); }

  // 方法 2: pdfjs + @napi-rs/canvas
  try {
    const pdfjsLib = await importPdfjs();
    const { createCanvas } = require('@napi-rs/canvas');
    const buf = fs.readFileSync(filePath);
    const doc = await pdfjsLib.getDocument({ data: buf.buffer || buf }).promise;

    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const scale = 1.5;
      const viewport = page.getViewport({ scale });
      const w = Math.floor(viewport.width), h = Math.floor(viewport.height);
      const canvas = createCanvas(w, h);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      try {
        await page.render({ canvasContext: ctx, viewport }).promise;
      } catch (renderErr) {
        console.log(`[Render] page ${i} render failed: ${renderErr.message}`);
        ctx.fillStyle = '#000000';
        ctx.font = '20px sans-serif';
        ctx.fillText(`[Page ${i} render unavailable]`, 20, 40);
      }
      const pngBuf = await canvas.encode('png');
      const imgPath = path.join(outputDir, `page_${i}.png`);
      fs.writeFileSync(imgPath, pngBuf);
      images.push(imgPath);
      if (i % 20 === 0) console.log(`[Render] page ${i}/${doc.numPages}`);
    }
    console.log(`[Render] pdfjs+canvas: ${images.length}`);
    return images;
  } catch (e) { console.log(`[Render] pdfjs+canvas unavailable: ${e.message}`); }

  throw new Error('当前环境无可用 PDF 渲染引擎。请安装 poppler-utils (Linux) 或确认 @napi-rs/canvas 可用');
}

// ─── OCR 单张图片 ───
async function ocrImage(imagePath, pageNum, totalPages) {
  const { createWorker } = require('tesseract.js');
  const worker = await createWorker('chi_sim+eng');
  try {
    const result = await Promise.race([
      worker.recognize(imagePath),
      new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 60000)),
    ]);
    if (!result) return '';
    const text = (result.data?.text || '').replace(/\n{4,}/g, '\n\n').trim();
    if (pageNum % 20 === 0) console.log(`[OCR] page ${pageNum}/${totalPages}: ${text.length}c`);
    return text;
  } catch (e) {
    if (e.message === 'TIMEOUT') console.warn(`[OCR] page ${pageNum} timeout`);
    return '';
  } finally {
    await worker.terminate();
  }
}

// ─── pdfjs-dist 导入 ───
async function importPdfjs() {
  if (typeof globalThis.ImageData === 'undefined') {
    globalThis.ImageData = class { constructor(data, width, height) { this.data = data; this.width = width; this.height = height; } };
  }
  if (typeof globalThis.DOMMatrix === 'undefined') {
    globalThis.DOMMatrix = class { a=1;b=0;c=0;d=1;e=0;f=0;translate(x,y){this.e=x;this.f=y;return this}scale(s){return this}rotate(a){return this}inverse(){return this}multiply(o){return this} };
  }
  try { return await import('pdfjs-dist/legacy/build/pdf.mjs'); } catch {}
  try { return await import('pdfjs-dist'); } catch {}
  try { return require('pdfjs-dist'); } catch {}
  throw new Error('pdfjs-dist not available');
}

app.listen(PORT, () => {
  console.log(`☀️ 向阳学力 OCR 服务: http://0.0.0.0:${PORT}`);
  console.log(`   最大页数: ${MAX_PAGES}`);
});
