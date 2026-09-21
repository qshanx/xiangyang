#!/usr/bin/env node

// Retired: release probes must not create accounts in the production database.
async function runAiCoachReleaseSmoke() {
  throw new Error('已停用自动注册账号的发布验收；发布仅执行只读健康和静态资源检查。')
}

module.exports = { runAiCoachReleaseSmoke }

if (require.main === module) {
  runAiCoachReleaseSmoke().catch(error => {
    process.stderr.write(`${error.message}\n`)
    process.exitCode = 1
  })
}
