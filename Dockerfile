# ============================================
# 多阶段构建 - 向阳学力系统
# 构建产物全部在镜像内生成，不依赖本地 dist 目录。
# ============================================

FROM node:24-alpine AS frontend-build
WORKDIR /app/frontend
ARG VITE_STUDENT_AI_ENTRY_MODE=dual
ENV VITE_STUDENT_AI_ENTRY_MODE=$VITE_STUDENT_AI_ENTRY_MODE
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24-alpine AS backend-build
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/prisma ./prisma
RUN npx prisma generate
COPY backend/nest-cli.json backend/tsconfig.json backend/tsconfig.build.json ./
COPY backend/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY --from=backend-build /app/backend/node_modules ./node_modules
COPY --from=backend-build /app/backend/dist ./dist
COPY backend/package.json ./
COPY backend/prisma ./prisma
# main.ts 从 dist/main.js 按 ../../frontend/dist 解析静态目录。
COPY --from=frontend-build /app/frontend/dist /frontend/dist
RUN mkdir -p uploads

EXPOSE 3001
CMD ["node", "dist/main.js"]
