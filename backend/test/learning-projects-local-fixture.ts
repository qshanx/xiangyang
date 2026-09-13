// Synthetic local acceptance fixture; never run against a business database.
import { PrismaClient } from '@prisma/client'
import { hash } from 'bcryptjs'
import { encrypt } from '../src/common/crypto.util'
async function main() {
  const url = process.env.LEARNING_PROJECT_TEST_DATABASE_URL!
  const target = new URL(url)
  if (target.hostname !== '127.0.0.1' || target.port !== '55439' || target.pathname !== '/learning_projects_test') throw new Error('Dedicated local test database required')
  const db = new PrismaClient({ datasources: { db: { url } } })
  try {
    const role = await db.role.upsert({ where: { name: 'student' }, update: {}, create: { name: 'student', displayName: '学生' } })
    const user = await db.user.upsert({ where: { username: 'project-demo' }, update: {}, create: { username: 'project-demo', phone: '19900000001', name: '交互测试学生', password: await hash('LocalDemo123!', 10), roles: { create: { roleId: role.id } }, studentProfile: { create: {} } } })
    for (const [code, name] of [['demo-math', '数学'], ['demo-english', '英语']]) {
      const subject = await db.subject.upsert({ where: { code }, update: {}, create: { code, name } })
      if (!await db.knowledgeBase.findFirst({ where: { subjectId: subject.id } })) await db.knowledgeBase.create({ data: { name: `八年级${name}（演示教材）`, subjectId: subject.id, createdById: user.id, parseStatus: 2, embeddingStatus: 2, totalChunks: 1,
        documents: { create: { fileName: 'synthetic.txt', fileType: 'txt', filePath: 'test-only', fileHash: 'b'.repeat(64), fileSizeBytes: 1, uploadedById: user.id, qualityStatus: 1 } } } })
    }
    if (!await db.aiModel.findFirst()) await db.aiModel.create({ data: { name: '本地验收模型', provider: 'openai', modelCode: 'local-test', encryptedApiKey: encrypt('local-test-key'), apiEndpoint: 'http://127.0.0.1:55441/v1', maxTokensLimit: 1000, connectionStatus: 1, allowStudentSelect: 1, isDefault: 1 } })
    console.log('Synthetic acceptance account ready: project-demo')
  } finally { await db.$disconnect() }
}
void main()
