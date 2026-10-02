import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { review, verify, invokeCodex } from '../pr-agent-review.mjs'

test('fresh CLI reviewers are automatic, failure blocks, and changed Issue invalidates receipt', async () => {
  const root = mkdtempSync(join(tmpdir(), 'review-runtime-'))
  const savedPath = process.env.PATH
  const previousMode = process.env.REVIEW_FIXTURE_MODE
  const previousIssue = process.env.REVIEW_FIXTURE_ISSUE
  try {
    mkdirSync(join(root, 'bin')); mkdirSync(join(root, 'docs/specs'), { recursive: true })
    const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' }).toString().trim()
    git('init'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'Fixture')
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    writeFileSync(join(root, 'AGENTS.md'), 'Scoped changes only.\n')
    git('add', '.'); git('commit', '-m', 'baseline'); git('update-ref', 'refs/remotes/origin/main', 'HEAD')
    writeFileSync(join(root, 'docs/specs/task.md'), 'AC-01: fixed public behavior\n')
    git('add', '.'); git('commit', '-m', 'implement fixture')
    const body = join(root, '.runtime-body.md')
    // Body is deliberately outside the tracked tree, as in normal verified-pr usage.
    git('config', 'core.excludesFile', join(root, 'ignore'))
    writeFileSync(join(root, 'ignore'), '.runtime-body.md\nignore\nbin/\n')
    writeFileSync(body, '关联 #1012\nSpec: docs/specs/task.md\n验收范围: AC-01\n')
    writeFileSync(join(root, 'bin/gh'), '#!/bin/sh\ncase "$1" in repo) echo fixture/repo;; issue) echo "{\\"number\\":1012,\\"body\\":\\"${REVIEW_FIXTURE_ISSUE:-fixed}\\"}";; api) echo "[[]]";; *) exit 1;; esac\n', { mode: 0o755 })
    writeFileSync(join(root, 'bin/codex'), `#!/usr/bin/env node
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
let input='';for await(const chunk of process.stdin)input+=chunk;
const identity=JSON.parse(input.match(/身份必须原样回填：(.*)\\n/)[1]);
const spec=input.includes('审查轴：Spec。');
appendFileSync(${JSON.stringify(join(root, '.runtime/calls'))},(spec?'spec':'standards')+'\\n');
const failed=process.env.REVIEW_FIXTURE_MODE==='fail'&&spec;
const report={...identity,verdict:failed?'fail':'pass',findings:[],criteria:spec?[{id:'AC-01',verdict:failed?'not_verified':'pass',evidence:'fixed fixture public result'}]:[],limitations:[]};
writeFileSync(process.argv[process.argv.indexOf('--output-last-message')+1],JSON.stringify(report));
`, { mode: 0o755 })
    // Extensionless fake CLI defaults to CJS, so use require rather than import.
    const stub = readFileSync(join(root, 'bin/codex'), 'utf8').replace("import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';", "const {readFileSync,writeFileSync,appendFileSync}=require('node:fs');(async()=>{") + '\n})().catch(()=>process.exit(1));\n'
    writeFileSync(join(root, 'bin/codex'), stub, { mode: 0o755 })
    process.env.PATH = `${root}/bin:${savedPath}`
    process.env.REVIEW_FIXTURE_MODE = 'fail'
    await assert.rejects(review(root, body), /spec 审查未通过/)
    process.env.REVIEW_FIXTURE_MODE = 'pass'
    const receipt = await review(root, body)
    assert.doesNotThrow(() => verify(root, body, receipt))
    assert.deepEqual(readFileSync(join(root, '.runtime/calls'), 'utf8').trim().split('\n').sort(), ['spec', 'spec', 'standards', 'standards'])
    process.env.REVIEW_FIXTURE_ISSUE = 'changed'
    assert.throws(() => verify(root, body, receipt), /requirementsHash/)
    delete process.env.REVIEW_FIXTURE_ISSUE
    writeFileSync(join(root, 'AGENTS.md'), 'modified after review')
    assert.throws(() => verify(root, body, receipt), /干净/)
  } finally {
    process.env.PATH = savedPath
    if (previousMode === undefined) delete process.env.REVIEW_FIXTURE_MODE; else process.env.REVIEW_FIXTURE_MODE = previousMode
    if (previousIssue === undefined) delete process.env.REVIEW_FIXTURE_ISSUE; else process.env.REVIEW_FIXTURE_ISSUE = previousIssue
    rmSync(root, { recursive: true, force: true })
  }
})

test('timeout kills a reviewer that ignores SIGTERM and waits for it to exit', async () => {
  const root = mkdtempSync(join(tmpdir(), 'review-timeout-'))
  const savedPath = process.env.PATH
  try {
    mkdirSync(join(root, 'bin'))
    const pidFile = join(root, 'pid')
    writeFileSync(join(root, 'bin/codex'), `#!/bin/bash\ntrap '' TERM\necho $$ > '${pidFile}'\nwhile true; do sleep 1; done\n`, { mode: 0o755 })
    process.env.PATH = `${root}/bin:${savedPath}`
    await assert.rejects(invokeCodex(root, 'fixture', join(root, 'schema'), join(root, 'out'), join(root, 'log'), 1000), /超时/)
    const pid = Number(readFileSync(pidFile, 'utf8'))
    assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH')
  } finally { process.env.PATH = savedPath; rmSync(root, { recursive: true, force: true }) }
})
