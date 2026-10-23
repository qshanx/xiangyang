# 向阳学力 OCR 服务
# 基于 Ubuntu + poppler-utils + Node.js + tesseract.js
FROM node:22-bookworm-slim

# 安装 PDF 渲染引擎 + tesseract 中文语言包
RUN apt-get update && apt-get install -y \
    poppler-utils \
    tesseract-ocr \
    tesseract-ocr-chi-sim \
    tesseract-ocr-eng \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js ocr-batch.js photo-layout.js photo-layout.schema.json ./

ENV OCR_PORT=3090
ENV OCR_TESSDATA_DIR=/usr/share/tesseract-ocr/5/tessdata
EXPOSE 3090

CMD ["node", "server.js"]
