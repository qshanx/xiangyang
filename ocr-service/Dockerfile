# 向阳学力 OCR 服务
# 基于 Ubuntu + poppler-utils + Node.js + tesseract.js
FROM node:20-bullseye

# 安装 PDF 渲染引擎 + tesseract 中文语言包
RUN apt-get update && apt-get install -y \
    poppler-utils \
    tesseract-ocr \
    tesseract-ocr-chi-sim \
    tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js ocr-batch.js ./

ENV OCR_PORT=3090
EXPOSE 3090

CMD ["node", "server.js"]
