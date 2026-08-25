#!/usr/bin/env node
import { readFileSync } from 'node:fs'

const { logFiles, from, to } = readArguments(process.argv.slice(2))
if (logFiles.length === 0 || Boolean(from) !== Boolean(to)) {
  process.stderr.write('Usage: node scripts/audit-ai-compatibility-usage.mjs [--from=YYYY-MM-DD --to=YYYY-MM-DD] <log-file> [...more-log-files]\n')
  process.exitCode = 1
} else {
  const counts = { student_ai_v1: 0, student_ai_v2: 0 }
  const logDates = new Set()
  for (const file of logFiles) {
    const content = readFileSync(file, 'utf8')
    for (const date of content.matchAll(/\b(\d{4}-\d{2}-\d{2}) \d{2}:\d{2}:\d{2}\b/g)) {
      logDates.add(date[1])
    }
    for (const route of Object.keys(counts)) {
      const matches = content.match(new RegExp(`\\bcompat_ai_route=${route}\\b`, 'g'))
      counts[route] += matches?.length || 0
    }
  }
  const window = readWindow(from, to, [...logDates].sort())
  const mayReviewForRetirement = window.status === 'log_span_covered'
  process.stdout.write(`${JSON.stringify({
    logFiles,
    counts,
    window,
    decision: {
      student_ai_v1: counts.student_ai_v1 === 0 && mayReviewForRetirement ? 'candidate_for_review' : 'retain',
      student_ai_v2: counts.student_ai_v2 === 0 && mayReviewForRetirement ? 'candidate_for_review' : 'retain',
    },
    note: 'candidate_for_review is not deletion approval. Confirm the supplied files are complete and consecutive, release health, and product owner approval first.',
  }, null, 2)}\n`)
}

function readArguments(args) {
  const files = []
  let from
  let to
  for (const arg of args) {
    if (arg.startsWith('--from=')) from = arg.slice('--from='.length)
    else if (arg.startsWith('--to=')) to = arg.slice('--to='.length)
    else files.push(arg)
  }
  return { logFiles: files, from, to }
}

function readWindow(from, to, logDates) {
  if (!from) {
    return {
      status: 'window_not_requested',
      observedFrom: logDates.at(0) || null,
      observedTo: logDates.at(-1) || null,
    }
  }
  if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) {
    return { status: 'invalid_window', from, to }
  }
  const days = Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86_400_000) + 1
  const observedFrom = logDates.at(0) || null
  const observedTo = logDates.at(-1) || null
  if (days < 30) return { status: 'window_too_short', from, to, days, observedFrom, observedTo }
  if (!observedFrom || !observedTo || observedFrom > from || observedTo < to) {
    return { status: 'log_span_not_covered', from, to, days, observedFrom, observedTo }
  }
  return { status: 'log_span_covered', from, to, days, observedFrom, observedTo }
}

function isCalendarDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    && new Date(`${value}T00:00:00.000Z`).toISOString().startsWith(value)
}
