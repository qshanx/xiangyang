import { PrismaClient } from '@prisma/client'
import { seedAdminVocabularyDemo } from '../src/vocabulary/vocabulary-demo-seed'
const prisma = new PrismaClient()
const args = process.argv.slice(2)
if (args.some(arg => !['--apply', '--dry-run'].includes(arg)) || args.length !== 1) throw new Error('必须明确指定 --dry-run 或 --apply')
seedAdminVocabularyDemo(prisma, args[0] === '--apply').then(result => console.log(JSON.stringify(result, null, 2))).catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => prisma.$disconnect())
