/**
 * xiangyang-ocr-service/server.js
 *
 * 独立 OCR 服务 — 接收 PDF 或单页图片，提取文字。
 *
 * 策略（按优先级）：
 *   1. pdfjs-dist getTextContent() — 提取文本层（支持大部分PDF，包括pdf-parse不兼容的）
 *   2. macOS: JPEG 分页 → Apple Vision 分批 OCR
 *   3. Linux / Vision 失败: JPEG 分页 → tesseract.js
 *
 * API：
 *   POST /ocr   — 上传 PDF/JPEG/PNG/WebP，返回识别文本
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
const { execFile, execFileSync } = require('child_process');
const { promisify } = require('util');
const { recognizePhotoLayout, runPhotoProcess } = require('./photo-layout');
const {
  aggregatePhysicalPages,
  hasExpectedOcrFileSignature,
  hasSufficientTextLayer,
  recognizeAppleVisionBatches,
 recognizePageImages,
  recognizeWithPlatformFallback,
  prepareUploadedImagePage,
  validateRenderedPages,
} = require('./ocr-batch');

const execFileAsync = promisify(execFile);

const app = express();
const PORT = process.env.OCR_PORT || 3090;
const MAX_PAGES = boundedInteger(process.env.OCR_MAX_PAGES, 300, 1, 1000);
const RENDER_DPI = boundedInteger(process.env.OCR_RENDER_DPI, 144, 96, 200);
const JPEG_QUALITY = boundedInteger(process.env.OCR_JPEG_QUALITY, 85, 60, 95);
const VISION_BATCH_SIZE = boundedInteger(process.env.OCR_VISION_BATCH_SIZE, 8, 1, 20);
const VISION_BATCH_TIMEOUT_MS = boundedInteger(
  process.env.OCR_VISION_BATCH_TIMEOUT_MS,
  180000,
  30000,
  600000,
);
const APPLE_VISION_SCRIPT = path.resolve(__dirname, '../backend/scripts/ocr-page-images.swift');
const OCR_UPLOAD_DIRECTORY = os.tmpdir() + '/xy-ocr-uploads/';
fs.mkdirSync(OCR_UPLOAD_DIRECTORY, { recursive: true });
const PAPER_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_UPLOAD_BYTES = boundedInteger(process.env.OCR_MAX_UPLOAD_BYTES, 2_000_000_000, PAPER_MAX_UPLOAD_BYTES, 2_000_000_000);
const SUPPORTED_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const uploadOptions = fileSize => ({
  dest: OCR_UPLOAD_DIRECTORY,
  limits: { files: 1, fileSize },
  fileFilter: (_request, file, callback) => callback(null, SUPPORTED_MIME_TYPES.has(file.mimetype)),
});
const upload = multer(uploadOptions(MAX_UPLOAD_BYTES));
const paperUpload = multer(uploadOptions(PAPER_MAX_UPLOAD_BYTES));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'xiangyang-ocr', version: '1.0.0' });
});

// ─── OCR 主入口 ───
app.post('/ocr', receiveOcrUpload, async (req, res) => {
  const startTime = Date.now();
  if (!req.file) return res.status(400).json({ success: false, error: '请上传 PDF、JPEG、PNG 或 WebP 文件', pages: 0, text: '' });

  const filePath = req.file.path;
  if (!hasExpectedOcrFileSignature(readFileHeader(filePath), req.file.mimetype)) {
    cleanup(filePath);
    return res.status(400).json({ success: false, error: '试卷文件类型与内容不一致', pages: 0, text: '' });
  }

  try {
    const imageTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xy-ocr-image-'));
    try {
      const imagePages = prepareUploadedImagePage(filePath, req.file.mimetype, imageTempDir);
      if (imagePages) {
        const layoutMode = req.get('x-xiangyang-photo-layout');
        if (layoutMode === '1' || layoutMode === 'angle_choices') {
          const angleChoices = layoutMode === 'angle_choices';
          const result = await recognizePhotoLayout(imagePages[0], {
            platform: process.platform, angleChoices,
            desktopTeachingPage: !angleChoices && req.get('x-xiangyang-photo-layout-scope') === 'desktop-teaching-page',
            runAppleVisionBatch: (images, signal) => runAppleVisionBatch(images, 20000, true, signal),
          });
          return res.json(angleChoices ? { success: true, pages: 1, layouts: result }
            : { success: true, pages: 1, text: result.lines.map(line => line.text).join('\n'), layout: result });
        }
        const ocrResult = await recognizeImages(imagePages, 1);
        const fullText = aggregatePhysicalPages(ocrResult.pages);
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        return res.json({
          success: true, pages: 1, text: fullText.trim(),
          duration: elapsed + 's', confidence: 'medium', source: ocrResult.source,
          ...(ocrResult.fallbackReason
            ? { warning: `Apple Vision 不可用，已回退 Tesseract: ${ocrResult.fallbackReason}` }
            : {}),
        });
      }
    } finally {
      try { fs.rmSync(imageTempDir, { recursive: true }); } catch {}
    }
    if (['1', 'angle_choices'].includes(req.get('x-xiangyang-photo-layout'))) return res.status(400).json({ success: false, error: '题框定位仅支持单张图片', pages: 0, text: '' });
    if (req.file.mimetype !== 'application/pdf') throw new Error('不支持的试卷文件类型');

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
    // 严格阈值: 至少95%的页面有实际文本内容(>50字/页), 且平均>=100字符/页。
    // 不能用“过半”阈值：部分教材仅后半册有文本层，会导致前 99 页被静默丢弃。
    if (hasSufficientTextLayer({ textPages, pageCount, totalText })) {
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
      const ocrResult = await recognizeImages(pageImages, pageCount);
      const fullText2 = aggregatePhysicalPages(ocrResult.pages);
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`[OCR] ${ocrResult.source} done: ${pageCount}p, ${fullText2.length}c, ${elapsed}s`);
      return res.json({
        success: true, pages: pageCount, text: fullText2.trim(),
        duration: elapsed + 's', confidence: 'medium', source: ocrResult.source,
        ...(ocrResult.fallbackReason
          ? { warning: `Apple Vision 不可用，已回退 Tesseract: ${ocrResult.fallbackReason}` }
          : {}),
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

function receiveOcrUpload(req, res, next) {
  const middleware = req.get('x-xiangyang-paper-assessment') === '1' || ['1', 'angle_choices'].includes(req.get('x-xiangyang-photo-layout'))
    ? paperUpload.single('file')
    : upload.single('file');
  middleware(req, res, error => {
    if (!error) return next();
    if (req.file?.path) cleanup(req.file.path);
    return res.status(400).json({ success: false, error: '上传文件无效或超过大小限制', pages: 0, text: '' });
  });
}

function readFileHeader(filePath) {
  const descriptor = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(12);
    const bytesRead = fs.readSync(descriptor, header, 0, header.length, 0);
    return header.subarray(0, bytesRead);
  } finally {
    fs.closeSync(descriptor);
  }
}

function boundedInteger(value, fallback, minimum, maximum) {
  const parsed = Number.parseInt(value || '', 10);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.min(maximum, Math.max(minimum, parsed));
}

async function recognizeImages(pageImages, pageCount) {
  return recognizeWithPlatformFallback(pageImages, {
    platform: process.platform,
    recognizeAppleVision: images => recognizeAppleVisionBatches(images, {
      batchSize: VISION_BATCH_SIZE,
      runBatch: runAppleVisionBatch,
    }),
    recognizeTesseract: async (images) => {
      const { createWorker } = require('tesseract.js');
      return recognizePageImages(images, {
        createWorker: languages => createWorker(languages, 1, process.env.OCR_TESSDATA_DIR
          ? { langPath: process.env.OCR_TESSDATA_DIR, gzip: false, cacheMethod: 'none' } : {}),
        timeoutMs: 60000,
        onPage: ({ pageNumber, text, error }) => {
          if (error?.message === 'TIMEOUT') console.warn(`[OCR] page ${pageNumber} timeout`);
          if (pageNumber % 20 === 0) console.log(`[OCR] page ${pageNumber}/${pageCount}: ${text.length}c`);
        },
      });
    },
    onFallback: error => console.warn(`[OCR] Apple Vision failed, fallback to Tesseract: ${error.message}`),
  });
}

async function runAppleVisionBatch(pageImages, timeoutMs = VISION_BATCH_TIMEOUT_MS, layout = false, signal) {
  if (!fs.existsSync(APPLE_VISION_SCRIPT)) {
    throw new Error(`APPLE_VISION_SCRIPT_MISSING:${APPLE_VISION_SCRIPT}`);
  }
  const args = [APPLE_VISION_SCRIPT, ...(layout ? ['--layout'] : []), ...pageImages];
  const { stdout } = signal ? { stdout: await runPhotoProcess('swift', args, signal, 16 * 1024 * 1024) } : await execFileAsync(
    'swift',
    args,
    {
      timeout: timeoutMs,
      signal,
      killSignal: 'SIGKILL',
      maxBuffer: 16 * 1024 * 1024,
      encoding: 'utf8',
    },
  );
  try {
    const output = JSON.parse(stdout);
    if (!Array.isArray(output)) throw new Error('not an array');
    return output;
  } catch (error) {
    throw new Error(`APPLE_VISION_INVALID_JSON:${error.message}`);
  }
}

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
  let images = [];

  // 方法 1: pdftoppm（Linux/macOS 均可用）
  try {
    const ppmDir = path.join(outputDir, 'ppm');
    fs.mkdirSync(ppmDir);
    execFileSync('pdftoppm', [
      '-jpeg',
      '-jpegopt', `quality=${JPEG_QUALITY}`,
      '-r', String(RENDER_DPI),
      filePath,
      path.join(ppmDir, 'page'),
    ], { timeout: 300000 });
    const files = fs.readdirSync(ppmDir);
    for (const f of files) { if (/\.jpe?g$/i.test(f)) images.push(path.join(ppmDir, f)); }
    images = validateRenderedPages(images, pageCount);
    console.log(`[Render] pdftoppm JPEG ${RENDER_DPI}dpi: ${images.length}`);
    return images;
  } catch (e) { console.log(`[Render] pdftoppm unavailable: ${e.message}`); }

  // 方法 2: pdfjs + @napi-rs/canvas
  try {
    images = [];
    const pdfjsLib = await importPdfjs();
    const { createCanvas } = require('@napi-rs/canvas');
    const buf = fs.readFileSync(filePath);
    const doc = await pdfjsLib.getDocument({ data: buf.buffer || buf }).promise;

    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const scale = RENDER_DPI / 72;
      const viewport = page.getViewport({ scale });
      const w = Math.floor(viewport.width), h = Math.floor(viewport.height);
      const canvas = createCanvas(w, h);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const jpegBuffer = await canvas.encode('jpeg', JPEG_QUALITY);
      const imgPath = path.join(outputDir, `page_${i}.jpg`);
      fs.writeFileSync(imgPath, jpegBuffer);
      images.push(imgPath);
      if (i % 20 === 0) console.log(`[Render] page ${i}/${doc.numPages}`);
    }
    images = validateRenderedPages(images, pageCount);
    console.log(`[Render] pdfjs+canvas JPEG ${RENDER_DPI}dpi: ${images.length}`);
    return images;
  } catch (e) { console.log(`[Render] pdfjs+canvas unavailable: ${e.message}`); }

  throw new Error('当前环境无可用 PDF 渲染引擎。请安装 poppler-utils (Linux) 或确认 @napi-rs/canvas 可用');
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
