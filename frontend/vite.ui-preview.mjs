import { defineConfig } from 'vite'
import baseConfig from './vite.config.ts'
import { previewResponse } from './preview/student-garden-fixtures.mjs'

// Explicit local-only entry point. Never imported by the production build.
export default defineConfig(context => {
  if (context.command !== 'serve') throw new Error('UI preview is for local development only')
  const base = baseConfig(context)
  return {
    ...base,
    server: { host: '127.0.0.1', port: 5198, strictPort: true, open: false },
    plugins: [...base.plugins, {
      name: 'student-garden-local-preview',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/src/views/student/AiTeacher.vue')) return
        // Reuse the existing welcome tile and sidebar in this local fixture only.
        return code
          .replace('<script setup lang="ts">', '<script setup lang="ts">\nimport VocabularyListPreview from "@/views/prototype/VocabularyListPreview.vue"')
          .replace('v-if="$slots.vocabularyDemo" v-show="vocabularyPreviewOpen"', 'v-if="true" v-show="vocabularyPreviewOpen"')
          .replace('<slot name="vocabularyDemo" />', '<slot name="vocabularyDemo"><VocabularyListPreview /></slot>')
          .replace('卡片练习 · 前端体验', '跟着教材，一点点记住')
          .replace('<router-link v-if="task.to" class="welcome-action-link" :to="task.to">', '<button v-if="task.to" type="button" class="welcome-action-link" @click="vocabularyPreviewOpen = true">')
          .replace('</router-link>\n              <button v-else', '</button>\n              <button v-else')
      },
      transformIndexHtml() {
        return [
          { tag: 'script', attrs: { type: 'module' }, children: "localStorage.setItem('xy-token', 'student-garden-local-preview'); localStorage.removeItem('xy-refresh-token');", injectTo: 'head-prepend' },
          { tag: 'style', children: '#app{padding-top:24px!important} .app-main-layout{height:calc(100dvh - 24px)!important} [data-student-garden] .wrong-coach{height:calc(100dvh - 24px)!important}', injectTo: 'head' },
          { tag: 'div', attrs: { id: 'local-preview-note', style: 'position:fixed;inset:0 0 auto;height:24px;z-index:5000;text-align:center;background:#edf3e7;color:#53644f;font:11px/24px system-ui;pointer-events:none' }, children: '本地 UI 预览 · 示例数据 · 学习记录不会提交', injectTo: 'body' },
        ]
      },
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith('/api/')) return next()
          if (req.headers['content-type']?.startsWith('multipart/form-data')) {
            res.statusCode = 409
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ code: 409, message: '本地 UI 预览不上传真实文件，请在正式环境中试用。', data: null }))
            return
          }
          try {
            let raw = ''
            for await (const chunk of req) raw += chunk
            const result = previewResponse(new URL(req.url, 'http://localhost'), req.method, raw ? JSON.parse(raw) : {})
            res.statusCode = result.status
            res.setHeader('Content-Type', result.contentType || 'application/json; charset=utf-8')
            res.setHeader('Cache-Control', 'no-store')
            res.end(result.rawBody ?? JSON.stringify({ code: result.status, message: result.message || '本地示例数据', data: result.data, timestamp: '2026-09-19T00:00:00.000Z' }))
          } catch {
            res.statusCode = 400
            res.end(JSON.stringify({ code: 400, message: '预览请求格式无效' }))
          }
        })
      },
    }],
  }
})
