// Phase23-A: 旧数据迁移脚本
// 将已有的 prompt 绑定关系迁移到 KnowledgeBaseInstruction 表
// 执行方式: npx ts-node --project prisma/tsconfig.json prisma/migrate-instructions.ts

import { PrismaClient } from '@prisma/client'

async function main() {
  const prisma = new PrismaClient()
  console.log('🚀 开始迁移知识库指令绑定关系...')

  const kbs = await prisma.knowledgeBase.findMany({
    where: { prompt: { isNot: null } },
    include: { prompt: true },
  })

  console.log(`📦 发现 ${kbs.length} 个知识库有关联 Prompt`)

  let created = 0
  for (const kb of kbs) {
    if (!kb.prompt) continue

    // 检查是否已有绑定记录
    const existing = await prisma.knowledgeBaseInstruction.findFirst({
      where: { knowledgeBaseId: kb.id, instructionId: kb.prompt.id },
    })
    if (existing) continue

    await prisma.knowledgeBaseInstruction.create({
      data: {
        knowledgeBaseId: kb.id,
        instructionId: kb.prompt.id,
        sortOrder: 0,
        isDefault: 1,
      },
    })
    created++
    console.log(`  ✅ 知识库[${kb.id}] ${kb.name} → 指令[${kb.prompt.id}] ${kb.prompt.name}`)
  }

  console.log(`\n✅ 迁移完成：新增 ${created} 条绑定记录`)
  await prisma.$disconnect()
}

main().catch(e => {
  console.error('❌ 迁移失败:', e)
  process.exit(1)
})
