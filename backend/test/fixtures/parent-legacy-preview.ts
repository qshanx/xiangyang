/** Local-only preview: synthetic records passed through the real report reader.
 * No database, external model or production credentials are used.
 */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { PrismaGuardianProgressReportSource } from '../../src/learning-core/projection/adapters/prisma/prisma-guardian-progress-report-source'
import { withProgressHistory } from '../../src/learning-core/correction/implementation/wrong-question-progress-history'

const now = new Date(), day = new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10)
const recent = new Date(Math.max(Date.parse(`${day}T00:00:00+08:00`), now.getTime() - 60000))
const old = new Date(now.getTime() - 3 * 86400000)
const initial = withProgressHistory(null, { messages: [] }, { created: true, now: recent })
const current = withProgressHistory(initial, { ...initial, reflection: 'fixture reflection' }, { passed: true, now })
const make = (id: number, point: string, state: any, createdAt = old) => ({ id, sourceType: 'student_upload', createdAt, updatedAt: now, coachingState: state,
  question: { subject: { name: '数学' }, knowledgePointId: id }, reviews: [], point })
const rows = [
  make(1, '分数比较', { reflection: 'fixture reflection', dialoguePractice: { status: 'complete', endReason: 'passed', rounds: [{ responses: [{ verdict: 'correct' }] }] } }),
  make(2, '小数运算', { dialoguePractice: { status: 'complete', endReason: 'needs_review', rounds: [{ responses: [{ verdict: 'incorrect' }] }] } }),
  make(3, '面积计算', { learningMap: { content: 'fixture explanation' } }),
  make(4, '方程求解', current, recent),
]
const reader = new PrismaGuardianProgressReportSource({
  wrongQuestion: { findMany: async ({ where }: any) => rows.filter(r => r.createdAt <= where.createdAt.lte) },
  knowledgePoint: { findMany: async () => rows.map(r => ({ id: r.id, name: r.point })) },
} as any, () => now)
const root = resolve(__dirname, '../../../frontend/dist')
const session = { activeRole: 'parent', availableRoles: ['parent'], accessToken: 'local-synthetic-preview-only' }
const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1')
  try {
    if (url.pathname.startsWith('/api/')) {
      let data: unknown
      if (['/api/auth/login', '/api/auth/me'].includes(url.pathname)) data = session
      else if (url.pathname === '/api/parent/task-summary-children') data = [{ id: 8, name: '演示账号（非 ADM 真实数据）', accessMode: 'shared_self' }]
      else if (url.pathname === '/api/parent/children/8/progress-report') data = await reader.read(8, { from: url.searchParams.get('from') || undefined, to: url.searchParams.get('to') || undefined })
      else { res.writeHead(404); res.end(); return }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify({ code: 200, data })); return
    }
    const path = resolve(root, '.' + decodeURIComponent(url.pathname))
    if (!path.startsWith(root + sep)) { res.writeHead(403); res.end(); return }
    const extension = extname(path)
    const body = await readFile(extension ? path : resolve(root, 'index.html'))
    const mime: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' }
    res.writeHead(200, { 'content-type': mime[extension] || 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(body)
  } catch { res.writeHead(500); res.end('Local fixture error') }
})
server.listen(55319, '127.0.0.1', () => process.stdout.write('Synthetic preview: http://127.0.0.1:55319/login\n'))
