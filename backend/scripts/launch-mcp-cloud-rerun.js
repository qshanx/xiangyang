#!/usr/bin/env node

const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')

const projectRoot = path.resolve(__dirname, '../..')
const evidenceRoot = path.resolve(
  projectRoot,
  'backend/reports/evidence/cloud-api-mcp-rerun-20260724',
)
fs.mkdirSync(evidenceRoot, { recursive: true })

const logPath = path.join(evidenceRoot, 'run.log')
const logFd = fs.openSync(logPath, 'a', 0o600)
const child = spawn(process.execPath, [
  path.resolve(__dirname, 'run-cloud-acceptance-with-ephemeral-student.js'),
  '--base-url', 'http://120.26.87.62:8081',
  '--structural-plan', path.resolve(projectRoot, 'backend/reports/textbook-acceptance-plan-84-books-8-plus-4-v5.json'),
  '--content-plan', path.resolve(projectRoot, 'backend/reports/textbook-content-context-plan-84-books-v8-filtered-body.json'),
  '--evidence-root', evidenceRoot,
  '--pilot-document-id', '455',
  '--suite', 'all',
  '--delay-ms', '100',
  '--request-timeout-ms', '120000',
  '--continue-on-failure',
], {
  cwd: projectRoot,
  detached: true,
  stdio: ['ignore', logFd, logFd],
})
child.unref()
fs.closeSync(logFd)

process.stdout.write(`${JSON.stringify({
  status: 'STARTED',
  pid: child.pid,
  evidenceRoot,
  logPath,
})}\n`)
