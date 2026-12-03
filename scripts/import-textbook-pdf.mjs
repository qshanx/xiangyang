#!/usr/bin/env node
import { openAsBlob } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: {
  kb: { type: 'string' }, pdf: { type: 'string' }, toc: { type: 'string' }, 'base-url': { type: 'string' }, help: { type: 'boolean' },
} })

async function main() {
  if (values.help) {
    console.log('node scripts/import-textbook-pdf.mjs --kb <知识库编号> --pdf <文件> [--toc <目录.json>] [--base-url <服务地址>]')
    console.log('使用 XIANGYANG_TEXTBOOK_IMPORT_TOKEN 中的管理员访问令牌。默认地址 http://127.0.0.1:3011。')
    return
  }
  if (!/^[1-9]\d*$/.test(values.kb ?? '') || !Number.isSafeInteger(Number(values.kb)) || extname(values.pdf ?? '').toLowerCase() !== '.pdf') {
    throw new Error('需要有效的 --kb，以及 --pdf 指定的 PDF 文件')
  }
  const base = new URL(values['base-url'] || 'http://127.0.0.1:3011')
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)
  if (base.username || base.password || base.search || base.hash || base.pathname !== '/'
    || (base.protocol !== 'https:' && !(local && base.protocol === 'http:'))) throw new Error('服务地址须为 HTTPS，隔离本机允许 HTTP')
  const token = process.env.XIANGYANG_TEXTBOOK_IMPORT_TOKEN?.trim()
  if (!token) throw new Error('缺少 XIANGYANG_TEXTBOOK_IMPORT_TOKEN')
  const form = new FormData()
  form.append('source', await openAsBlob(values.pdf, { type: 'application/pdf' }), basename(values.pdf))
  if (values.toc) {
    if ((await stat(values.toc)).size > 512 * 1024) throw new Error('目录文件超过 512 KiB')
    const toc = JSON.parse(await readFile(values.toc, 'utf8'))
    if (!Array.isArray(toc)) throw new Error('目录文件需要是 JSON 数组')
    form.append('toc', JSON.stringify(toc))
  }
  async function request(path, body) {
    const response = await fetch(new URL(path, base), { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + token },
      redirect: 'error', ...(body ? { body } : {}), signal: AbortSignal.timeout(body ? 600_000 : 30_000) })
    if (!response.ok) throw new Error('教材导入服务返回 HTTP ' + response.status)
    const value = await response.json()
    return value.data ?? value
  }
  const accepted = await request('/api/knowledge-admin/' + values.kb + '/documents/textbook-pdf', form)
  if (!Number.isSafeInteger(accepted.documentId) || accepted.documentId < 1 || typeof accepted.jobRef !== 'string' || !accepted.jobRef) throw new Error('教材导入回执无效')
  const statusPath = '/api/knowledge-admin/documents/' + accepted.documentId + '/processing?jobRef=' + encodeURIComponent(accepted.jobRef)
  let job = accepted, previous = ''
  for (;;) {
    if (job.documentId !== accepted.documentId || job.jobRef !== accepted.jobRef) throw new Error('轮询返回了其他处理任务')
    if (job.stage !== previous) { console.error(job.jobRef, job.stage); previous = job.stage }
    if (job.status === 'completed' && job.stage === 'published' && job.result?.versionRef) {
      console.log(JSON.stringify(job))
      return
    }
    if (!['pending', 'processing'].includes(job.status)) throw new Error('教材处理未完成 ' + (job.failureCode || job.status))
    await sleep(1000)
    job = await request(statusPath)
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
