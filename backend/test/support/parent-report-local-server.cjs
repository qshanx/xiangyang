// Local acceptance only: never load a production .env or connect remotely.
const { randomBytes } = require('node:crypto')
const { mkdirSync, mkdtempSync, existsSync } = require('node:fs')
const { resolve } = require('node:path')
const { tmpdir } = require('node:os')
const url = new URL(process.env.PARENT_REPORT_ACCEPTANCE_DATABASE_URL || '')
if (url.hostname !== '127.0.0.1' || url.pathname !== '/parent_report_acceptance') throw new Error('local_acceptance_database_required')
if (existsSync(resolve(__dirname, '../../.env'))) throw new Error('acceptance_requires_clean_worktree_without_env')
url.searchParams.set('schema', 'public')
process.env.DATABASE_URL = url.toString()
process.env.APP_HOST = '127.0.0.1'
process.env.APP_PORT = '55307'
process.env.CORS_ORIGIN = 'http://127.0.0.1:55307'
for (const name of ['JWT_SECRET', 'COLLABORATION_REMINDER_CURSOR_SECRET', 'GUARDIAN_FAMILY_AGREEMENT_CURSOR_SECRET', 'PARENT_NOTIFICATION_FEED_CURSOR_SECRET', 'PERIODIC_SUMMARY_PARENT_NOTIFICATION_CURSOR_SECRET', 'LEARNER_ATTENTION_CURSOR_CURRENT_KEY', 'LEARNING_EVIDENCE_SOURCE_VERSION_SECRET', 'LEARNER_COURSE_BROWSE_CURSOR_SECRET', 'TEACHER_ASSIGNABLE_CONTENT_CURSOR_SECRET', 'TEACHER_TASK_V2_CURSOR_SECRET', 'TUTOR_CONVERSATION_MESSAGE_CURSOR_SECRET']) process.env[name] = randomBytes(32).toString('hex')
const assets = mkdtempSync(resolve(tmpdir(), 'parent-report-assets-'))
for (const [key, dir] of [['LEARNING_ASSET_STORAGE_ROOT', 'storage'], ['LEARNING_ASSET_INGRESS_ROOT', 'ingress']]) {
  process.env[key] = resolve(assets, dir)
  mkdirSync(process.env[key], { recursive: true })
}
process.env.DOTENV_CONFIG_PATH = '/dev/null'
require('../../dist/main.js')
