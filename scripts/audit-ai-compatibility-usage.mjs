#!/usr/bin/env node
import { readFileSync } from 'node:fs'

const logFiles = process.argv.slice(2)
if (logFiles.length === 0) {
  process.stderr.write('Usage: node scripts/audit-ai-compatibility-usage.mjs <30-day-log-file> [...more-log-files]\n')
  process.exitCode = 1
} else {
  const counts = { student_ai_v1: 0, student_ai_v2: 0 }
  for (const file of logFiles) {
    const content = readFileSync(file, 'utf8')
    for (const route of Object.keys(counts)) {
      const matches = content.match(new RegExp(`\\bcompat_ai_route=${route}\\b`, 'g'))
      counts[route] += matches?.length || 0
    }
  }
  process.stdout.write(`${JSON.stringify({
    logFiles,
    counts,
    decision: {
      student_ai_v1: counts.student_ai_v1 === 0 ? 'candidate_for_review' : 'retain',
      student_ai_v2: counts.student_ai_v2 === 0 ? 'candidate_for_review' : 'retain',
    },
    note: 'candidate_for_review is not deletion approval. Confirm a complete consecutive 30-day log set, release health, and product owner approval first.',
  }, null, 2)}\n`)
}
