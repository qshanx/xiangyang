import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, cpSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { review, verify, invokeCodex } from '../pr-agent-review.mjs'

test('reaped review groups may report EPERM without discarding the completed result', async () => {
  const root = mkdtempSync(join(tmpdir(), 'review-reaped-group-'))
  const kill = process.kill
  try {
    const binary = join(root, 'reviewer'), output = join(root, 'out')
    writeFileSync(binary, `#!/bin/sh\nprintf '{"checked":true}' > '${output}'\n`, { mode: 0o755 })
    process.kill = ((pid, signal) => {
      if (pid < 0 && signal === 'SIGKILL') throw Object.assign(new Error('reaped group'), { code: 'EPERM' })
      return kill(pid, signal)
    })
    assert.deepEqual(await invokeCodex(root, 'fixture', join(root, 'schema'), output, join(root, 'log'), 3000,
      { binary, model: 'synthetic', reasoningEffort: 'high' }), { checked: true })
  } finally { process.kill = kill; rmSync(root, { recursive: true, force: true }) }
})

test('EPERM for a live review process group still blocks instead of accepting a result', () => {
  const root = mkdtempSync(join(tmpdir(), 'review-live-group-'))
  try {
    const binary = join(root, 'reviewer'), log = join(root, 'log'), outputFile = join(root, 'out')
    // The reviewer exits with valid JSON while a child keeps its process group alive.
    // This exercises cleanup of a live group without racing startup against a timeout.
    writeFileSync(binary, `#!/bin/sh\nsleep 30 </dev/null >/dev/null 2>&1 &\nprintf '{"checked":true}' > '${outputFile}'\n`, { mode: 0o755 })
    const script = `import {invokeCodex} from ${JSON.stringify(new URL('../pr-agent-review.mjs', import.meta.url).href)};
const kill=process.kill;let group;
const clean=()=>{if(group)try{kill(group,'SIGKILL')}catch{}};
process.kill=(pid,signal)=>{if(pid<0&&signal==='SIGKILL'){group=pid;throw Object.assign(new Error('live group denied'),{code:'EPERM'})}return kill(pid,signal)};
process.on('uncaughtException',error=>{console.log('blocked:'+error.code);clean();setTimeout(()=>process.exit(7),100)});
// The reviewer can wait behind other executable launches on macOS. Fail on
// actual settlement, with a separate watchdog for a stuck fixture.
setTimeout(()=>{clean();process.exit(8)},12000);
await invokeCodex(${JSON.stringify(root)},'fixture','schema',${JSON.stringify(outputFile)},${JSON.stringify(log)},15000,{binary:${JSON.stringify(binary)},model:'synthetic',reasoningEffort:'high'}).catch(()=>{});
clean();process.exit(0);`
    let result, output = ''
    try { output = execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', timeout: 20000 }) }
    catch (error) { result = error; output = error.stdout }
    assert.equal(result?.status, 7, `an alive process group must not be treated as already reaped: ${output}`)
    assert.match(output, /blocked:EPERM/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('fresh CLI reviewers are automatic, failure blocks, and changed Issue invalidates receipt', async () => {
  const root = mkdtempSync(join(tmpdir(), 'review-runtime-'))
  const savedPath = process.env.PATH
  const previousMode = process.env.REVIEW_FIXTURE_MODE
  const previousIssue = process.env.REVIEW_FIXTURE_ISSUE
  const previousModel = process.env.PR_REVIEW_MODEL
  const previousReasoning = process.env.PR_REVIEW_REASONING
  const previousVersion = process.env.REVIEW_FIXTURE_VERSION
  const previousBinary = process.env.PR_REVIEW_CODEX_BIN
  const previousComments = process.env.REVIEW_FIXTURE_COMMENTS_FILE
  const previousFollowUp = process.env.PR_REVIEW_FOLLOWUP
  try {
    delete process.env.PR_REVIEW_FOLLOWUP
    mkdirSync(join(root, 'scripts')); copyFileSync(new URL('../pr-agent-review.mjs', import.meta.url), join(root, 'scripts/pr-agent-review.mjs'))
    mkdirSync(join(root, 'bin')); mkdirSync(join(root, 'docs/specs'), { recursive: true }); mkdirSync(join(root, 'docs/agents'))
    const gitBinary = execFileSync('which', ['git'], { encoding: 'utf8' }).trim()
    const git = (...args) => execFileSync(gitBinary, args, { cwd: root, stdio: 'pipe' }).toString().trim()
    git('init'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'Fixture')
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    writeFileSync(join(root, 'AGENTS.md'), 'Scoped changes only.\n')
    const contractPath = 'docs/agents/spec-contract.md', lessonsPath = 'LESSONS.md', legacyLessonsPath = 'docs/agents/pr-review-lessons.md'
    const baseContract = 'Baseline verification contract: execute the protected behavior.\n'
    const currentContract = 'LESSON-001: exercise the branch and assert the restored result.\n'
    const currentLessons = 'LESSON-001 Seen 3; LESSON-002 candidate Seen 2; Done right: read authoritative state.\n'
    writeFileSync(join(root, contractPath), baseContract)
    writeFileSync(join(root, legacyLessonsPath), 'legacy lesson evidence')
    git('add', '.'); git('commit', '-m', 'baseline'); git('update-ref', 'refs/remotes/origin/main', 'HEAD')
    writeFileSync(join(root, 'docs/specs/task.md'), 'AC-01: fixed public behavior\n')
    writeFileSync(join(root, contractPath), currentContract)
    writeFileSync(join(root, lessonsPath), currentLessons)
    rmSync(join(root, legacyLessonsPath))
    git('add', '.'); git('commit', '-m', 'implement fixture')
    const body = join(root, '.runtime-body.md')
    // Body is deliberately outside the tracked tree, as in normal verified-pr usage.
    git('config', 'core.excludesFile', join(root, 'ignore'))
    writeFileSync(join(root, 'ignore'), '.runtime-body.md\nignore\nbin/\n')
    writeFileSync(body, '关联 #1012\nSpec: docs/specs/task.md\n验收范围: AC-01\n')
    const comments = [[{ id: 101, body: 'original failure retained\n' + '证据'.repeat(600_000) }]]
    const commentsFile = join(root, '.runtime/comments.json')
    mkdirSync(join(root, '.runtime'))
    writeFileSync(commentsFile, JSON.stringify(comments))
    process.env.REVIEW_FIXTURE_COMMENTS_FILE = commentsFile
    writeFileSync(join(root, 'bin/gh'), '#!/bin/sh\ncase "$1" in repo) echo fixture/repo;; issue) echo "{\\"number\\":1012,\\"body\\":\\"${REVIEW_FIXTURE_ISSUE:-fixed}\\"}";; api) cat "$REVIEW_FIXTURE_COMMENTS_FILE";; *) exit 1;; esac\n', { mode: 0o755 })
    writeFileSync(join(root, 'bin/codex'), `#!/usr/bin/env node
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
if(process.argv.includes('--version')){console.log(process.env.REVIEW_FIXTURE_VERSION||'codex-cli fixture-1');process.exit(0);}
if(process.argv.indexOf('--ignore-user-config')<process.argv.indexOf('exec')){process.stderr.write('ignore-user-config is an exec option');process.exit(2);}
let input='';for await(const chunk of process.stdin)input+=chunk;
if(input.length>1048576){process.stderr.write('input too large');process.exit(97);}
const identity=JSON.parse(input.match(/身份必须原样回填：(.*)\\n/)[1]);
const snapshot=process.argv[process.argv.indexOf('-C')+1];
const material=JSON.parse(readFileSync(snapshot+'/.pr-review-input/requirements.json','utf8'));
const patch=readFileSync(snapshot+'/.pr-review-input/diff.patch','utf8');
const standards=material.standards,baselineStandards=material.baselineStandards;
if(!standards.some(item=>item.path==='docs/agents/spec-contract.md')||!standards.some(item=>item.path==='LESSONS.md')||!baselineStandards.some(item=>item.path==='docs/agents/spec-contract.md')||!input.includes('baselineStandards')||!input.includes('LESSON-001')||!input.includes('候选条目仅是风险线索')||!input.includes('Done right')){process.stderr.write('missing review lessons or baseline policy');process.exit(99);}
appendFileSync(${JSON.stringify(join(root, '.runtime/materials'))},JSON.stringify({standards,baselineStandards})+'\\n');
if(require('node:crypto').createHash('sha256').update(JSON.stringify(material)).digest('hex')!==identity.requirementsHash||material.issues[0].comments[0].body!==JSON.parse(readFileSync(process.env.REVIEW_FIXTURE_COMMENTS_FILE,'utf8'))[0][0].body||!patch.includes('fixed public behavior')){process.stderr.write('incomplete immutable review input');process.exit(98);}
appendFileSync(${JSON.stringify(join(root, '.runtime/input-lengths'))},JSON.stringify({prompt:input.length,requirements:JSON.stringify(material).length})+'\\n');
const spec=input.includes('审查轴：Spec。');
appendFileSync(${JSON.stringify(join(root, '.runtime/calls'))},(spec?'spec':'standards')+'\\n');
appendFileSync(${JSON.stringify(join(root, '.runtime/argv'))},JSON.stringify(process.argv.slice(2))+'\\n');
if(process.env.REVIEW_FIXTURE_MODE==='cli-fail'){process.stderr.write('unsupported model fixture');process.exit(2);}
const failed=process.env.REVIEW_FIXTURE_MODE==='fail'&&spec;
const report={...identity,verdict:failed?'fail':'pass',findings:failed?[{priority:'P1',message:'public boundary lacks evidence',evidence:'fixture actual interface'}]:[],criteria:spec?[{id:'AC-01',verdict:failed?'not_verified':'pass',evidence:'fixed fixture public result'}]:[],limitations:[]};
if(material.followUp){if(!input.includes('本轮是增量复核')||input.includes('必须读取快照内 .pr-review-input/requirements.json 的完整PR'))throw Error('not scoped follow-up');report.resolutions=process.env.REVIEW_FIXTURE_MODE==='missing-resolution'?[]:material.followUp.parent[spec?'spec':'standards'].findings.map((_,i)=>({id:(spec?'spec':'standards')+':'+i,evidence:'verified current public boundary result'}));}
writeFileSync(process.argv[process.argv.indexOf('--output-last-message')+1],JSON.stringify(report));
`, { mode: 0o755 })
    // Extensionless fake CLI defaults to CJS, so use require rather than import.
    const stub = readFileSync(join(root, 'bin/codex'), 'utf8').replace("import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';", "const {readFileSync,writeFileSync,appendFileSync}=require('node:fs');(async()=>{") + '\n})().catch(()=>process.exit(1));\n'
    writeFileSync(join(root, 'bin/codex'), stub, { mode: 0o755 })
    process.env.PATH = `${root}/bin:${savedPath}`
    process.env.PR_REVIEW_CODEX_BIN = join(root, 'bin/codex')
    delete process.env.PR_REVIEW_MODEL; delete process.env.PR_REVIEW_REASONING; delete process.env.REVIEW_FIXTURE_VERSION
    process.env.REVIEW_FIXTURE_MODE = 'cli-fail'
    await assert.rejects(review(root, body), /独立审查进程失败\(2\)/)
    process.env.REVIEW_FIXTURE_MODE = 'fail'
    await assert.rejects(review(root, body), /spec 审查未通过/)
    process.env.REVIEW_FIXTURE_MODE = 'pass'
    let receipt = await review(root, body)
    assert.doesNotThrow(() => verify(root, body, receipt))
    assert.deepEqual(readFileSync(join(root, '.runtime/calls'), 'utf8').trim().split('\n').sort(), ['spec', 'spec', 'spec', 'standards', 'standards', 'standards'])
    const runtime = JSON.parse(readFileSync(receipt, 'utf8')).runtime
    // No formal CI fixture exists: a read-only review can precede that gate.
    const calls = () => readFileSync(join(root, '.runtime/calls'), 'utf8').trim().split('\n').length
    assert.equal(await review(root, body), receipt)
    assert.equal(calls(), 6, 'identical input must reuse both reviewers')
    const expired = JSON.parse(readFileSync(receipt, 'utf8'))
    expired.reviewedAt = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString()
    writeFileSync(receipt, JSON.stringify(expired))
    assert.throws(() => verify(root, body, receipt), /过期/)
    const renewed = await review(root, body)
    assert.equal(calls(), 8, 'expired receipt must rerun')
    writeFileSync(join(renewed, '../spec.json'), '{}')
    const untampered = await review(root, body)
    assert.equal(calls(), 10, 'tampered reviewer artifact must rerun')
    const failedReport = JSON.parse(readFileSync(untampered, 'utf8'))
    failedReport.spec.verdict = 'fail'
    writeFileSync(untampered, JSON.stringify(failedReport))
    process.env.REVIEW_FIXTURE_MODE = 'fail'
    await assert.rejects(review(root, body), /spec 审查未通过/)
    assert.equal(calls(), 12, 'newest failed input must not fall back to an older success')
    process.env.REVIEW_FIXTURE_MODE = 'pass'
    receipt = await review(root, body)
    assert.equal(calls(), 14)
    for (const input of readFileSync(join(root, '.runtime/input-lengths'), 'utf8').trim().split('\n').map(JSON.parse)) {
      assert.ok(input.prompt < 1048576)
      assert.ok(input.requirements > 1048576)
    }
    const capturedRequirements = JSON.parse(readFileSync(join(receipt, '../requirements.json'), 'utf8'))
    assert.deepEqual(capturedRequirements.issues[0].comments, comments[0])
    const expectedMaterials = {
      standards: [{ path: 'AGENTS.md', content: 'Scoped changes only.' }, { path: contractPath, content: currentContract.trim() }, { path: lessonsPath, content: currentLessons.trim() }],
      baselineStandards: [{ path: 'AGENTS.md', content: 'Scoped changes only.' }, { path: contractPath, content: baseContract.trim() }, { path: lessonsPath, sourcePath: legacyLessonsPath, content: 'legacy lesson evidence' }],
    }
    assert.deepEqual({ standards: capturedRequirements.standards, baselineStandards: capturedRequirements.baselineStandards }, expectedMaterials)
    for (const material of readFileSync(join(root, '.runtime/materials'), 'utf8').trim().split('\n').map(JSON.parse)) {
      assert.deepEqual(material, expectedMaterials, 'both reviewer processes must receive current and base materials, including the newly added lesson book')
    }
    assert.deepEqual(runtime, { binary: join(root, 'bin/codex'), cliVersion: 'codex-cli fixture-1', model: 'gpt-6.1-sol', reasoningEffort: 'high' })
    for (const args of readFileSync(join(root, '.runtime/argv'), 'utf8').trim().split('\n').map(JSON.parse)) {
      assert.deepEqual(args.slice(0, 4), ['-a', 'never', 'exec', '--ignore-user-config'])
      assert.equal(args[args.indexOf('-m') + 1], 'gpt-6.1-sol')
      for (const setting of ['model_reasoning_effort="high"', 'features.apps=false', 'features.multi_agent=false']) {
        assert.ok(args.some((arg, index) => arg === '-c' && args[index + 1] === setting))
      }
      assert.equal(args[args.indexOf('-s') + 1], 'read-only')
    }
    for (const [key, value] of [['PR_REVIEW_MODEL', 'another-model'], ['PR_REVIEW_REASONING', 'medium'], ['REVIEW_FIXTURE_VERSION', 'codex-cli fixture-2']]) {
      process.env[key] = value
      assert.throws(() => verify(root, body, receipt), /运行配置/)
      delete process.env[key]
    }
    copyFileSync(join(root, 'bin/codex'), join(root, 'bin/codex-other'))
    process.env.PR_REVIEW_CODEX_BIN = join(root, 'bin/codex-other')
    assert.throws(() => verify(root, body, receipt), /运行配置/)
    process.env.PR_REVIEW_CODEX_BIN = join(root, 'bin/missing-codex')
    assert.throws(() => verify(root, body, receipt), /ENOENT/)
    process.env.PR_REVIEW_CODEX_BIN = join(root, 'bin/codex')
    process.env.PR_REVIEW_MODEL = 'available-model'; process.env.PR_REVIEW_REASONING = 'medium'
    const selectedReceipt = await review(root, body)
    assert.deepEqual(JSON.parse(readFileSync(selectedReceipt, 'utf8')).runtime, { binary: join(root, 'bin/codex'), cliVersion: 'codex-cli fixture-1', model: 'available-model', reasoningEffort: 'medium' })
    for (const args of readFileSync(join(root, '.runtime/argv'), 'utf8').trim().split('\n').slice(-2).map(JSON.parse)) {
      assert.equal(args[args.indexOf('-m') + 1], 'available-model')
      assert.ok(args.some((arg, index) => arg === '-c' && args[index + 1] === 'model_reasoning_effort="medium"'))
    }
    delete process.env.PR_REVIEW_MODEL; delete process.env.PR_REVIEW_REASONING
    // Large-input behavior is proved above; keep later identity cases small.
    comments[0][0].body = 'original failure retained\n证据'
    writeFileSync(commentsFile, JSON.stringify(comments))
    receipt = await review(root, body)
    process.env.REVIEW_FIXTURE_ISSUE = 'changed'
    assert.throws(() => verify(root, body, receipt), /requirementsHash/)
    let current = await review(root, body)
    assert.equal(calls(), 20, 'Issue changes must rerun even at identical HEAD')
    const interrupted = join(root, '.runtime/pr-agent-review', git('rev-parse', 'HEAD') + '-' + Date.now())
    cpSync(join(current, '..'), interrupted, { recursive: true })
    rmSync(join(interrupted, 'receipt.json'))
    assert.throws(() => verify(root, body, current), /最新/, 'a newer incomplete attempt must revoke the old receipt')
    current = await review(root, body)
    const failedAttempt = join(root, '.runtime/pr-agent-review', git('rev-parse', 'HEAD') + '-' + Date.now())
    cpSync(join(current, '..'), failedAttempt, { recursive: true })
    const failedReceipt = JSON.parse(readFileSync(join(failedAttempt, 'receipt.json'), 'utf8'))
    failedReceipt.spec.verdict = 'fail'
    writeFileSync(join(failedAttempt, 'receipt.json'), JSON.stringify(failedReceipt))
    writeFileSync(join(failedAttempt, 'spec.json'), JSON.stringify(failedReceipt.spec))
    assert.throws(() => verify(root, body, current), /最新/, 'a newer failed attempt must revoke the old receipt')
    current = await review(root, body)
    for (const value of ['{}', 'null', '{"identity":{}}']) {
      const newer = join(root, '.runtime/pr-agent-review', git('rev-parse', 'HEAD') + '-' + Date.now())
      cpSync(join(current, '..'), newer, { recursive: true })
      writeFileSync(join(newer, 'identity.json'), value)
      const before = calls()
      current = await review(root, body)
      assert.equal(calls(), before + 2, 'parseable incomplete identity must not fall back to a valid older receipt')
    }
    const altered = join(root, '.runtime/pr-agent-review', git('rev-parse', 'HEAD') + '-' + Date.now())
    cpSync(join(current, '..'), altered, { recursive: true })
    const alteredIdentity = JSON.parse(readFileSync(join(altered, 'identity.json'), 'utf8'))
    alteredIdentity.identity.requirementsHash = 'f'.repeat(64)
    writeFileSync(join(altered, 'identity.json'), JSON.stringify(alteredIdentity))
    const beforeAltered = calls()
    current = await review(root, body)
    assert.equal(calls(), beforeAltered + 2, 'complete altered identity must agree with its captured materials')
    for (const [file, value] of [['requirements.json', '{}'], ['diff.patch', 'tampered'], ['identity.json', '{'], ['identity.json', '{}']]) {
      writeFileSync(join(current, '..', file), value)
      const before = calls()
      current = await review(root, body)
      assert.equal(calls(), before + 2, file + ' damage must not reuse an older success')
    }
    const policyReport = JSON.parse(readFileSync(current, 'utf8'))
    policyReport.reviewPolicyHash = 'outdated'
    writeFileSync(current, JSON.stringify(policyReport))
    assert.throws(() => verify(root, body, current), /reviewPolicyHash/)
    const beforePolicy = calls()
    current = await review(root, body)
    assert.equal(calls(), beforePolicy + 2)
    writeFileSync(body, readFileSync(body, 'utf8') + '范围说明更新\n')
    const beforeBody = calls()
    current = await review(root, body)
    assert.equal(calls(), beforeBody + 2, 'PR body changes must rerun')
    writeFileSync(commentsFile, JSON.stringify([[...comments[0], { id: 102, body: 'new confirmed requirement' }]]))
    const beforeComments = calls()
    current = await review(root, body)
    assert.equal(calls(), beforeComments + 2, 'new paginated Issue comments must rerun')
    const main = git('rev-parse', 'origin/main')
    const advanced = git('commit-tree', git('rev-parse', main + '^{tree}'), '-p', main, '-m', 'advance main fixture')
    git('update-ref', 'refs/remotes/origin/main', advanced)
    assert.throws(() => verify(root, body, current), /main 已变化/)
    const beforeMain = calls()
    current = await review(root, body)
    assert.equal(calls(), beforeMain + 2, 'main changes must rerun even when merge base stays the same')
    for (const path of [contractPath, lessonsPath]) {
      const previousReceipt = current
      const previousHash = JSON.parse(readFileSync(current, 'utf8')).requirementsHash
      writeFileSync(join(root, path), readFileSync(join(root, path), 'utf8') + 'Updated evidence for this review.\n')
      git('add', path); git('commit', '-m', 'update review material fixture')
      assert.throws(() => verify(root, body, previousReceipt), /审查身份失效/)
      const before = calls()
      current = await review(root, body)
      assert.equal(calls(), before + 2, path + ' changes must rerun both reviewers')
      assert.notEqual(JSON.parse(readFileSync(current, 'utf8')).requirementsHash, previousHash, path + ' content must participate in requirementsHash')
      const requirements = JSON.parse(readFileSync(join(current, '../requirements.json'), 'utf8'))
      assert.equal(requirements.standards.find(item => item.path === path).content, readFileSync(join(root, path), 'utf8').trim())
      for (const material of readFileSync(join(root, '.runtime/materials'), 'utf8').trim().split('\n').slice(-2).map(JSON.parse)) {
        assert.deepEqual(material, { standards: requirements.standards, baselineStandards: requirements.baselineStandards })
      }
    }
    const baseWithLessons = git('rev-parse', 'HEAD')
    git('update-ref', 'refs/remotes/origin/main', baseWithLessons)
    writeFileSync(join(root, 'docs/specs/task.md'), 'AC-01: fixed public behavior and follow-up\n')
    git('add', 'docs/specs/task.md'); git('commit', '-m', 'follow-up review fixture')
    current = await review(root, body)
    const withBaselineLessons = JSON.parse(readFileSync(join(current, '../requirements.json'), 'utf8'))
    for (const path of [contractPath, lessonsPath]) {
      assert.equal(withBaselineLessons.baselineStandards.find(item => item.path === path).content, git('show', `${baseWithLessons}:${path}`))
    }
    for (const material of readFileSync(join(root, '.runtime/materials'), 'utf8').trim().split('\n').slice(-2).map(JSON.parse)) {
      assert.deepEqual(material.baselineStandards, withBaselineLessons.baselineStandards, 'existing base lesson evidence must reach both reviewers')
    }
    // A failed formal review is evidence, not a passing receipt. A follow-up
    // must preserve its finding and independently resolve it on the new tree.
    writeFileSync(body, readFileSync(body, 'utf8') + 'Follow-up fixture scope retained.\n')
    process.env.REVIEW_FIXTURE_MODE = 'fail'
    await assert.rejects(review(root, body), /spec 审查未通过/)
    const reviewRoot = join(root, '.runtime/pr-agent-review')
    const parentDirectory = join(reviewRoot, readdirSync(reviewRoot).filter(name => existsSync(join(reviewRoot, name, 'receipt.json')))
      .sort((a, b) => Number(b.split('-').at(-1)) - Number(a.split('-').at(-1)))[0])
    assert.equal(JSON.parse(readFileSync(join(parentDirectory, 'spec.json'), 'utf8')).findings[0].priority, 'P1')
    writeFileSync(join(root, 'docs/specs/task.md'), readFileSync(join(root, 'docs/specs/task.md'), 'utf8') + 'Correction: verify the public response.\n')
    git('add', 'docs/specs/task.md'); git('commit', '-m', 'fix the reviewed boundary')
    writeFileSync(commentsFile, JSON.stringify([[...comments[0], { id: 102, body: 'new confirmed requirement' }, { id: 103, body: 'actual correction evidence' }]]))
    delete process.env.PR_REVIEW_FOLLOWUP // latest matching prior failure is selected automatically
    process.env.REVIEW_FIXTURE_MODE = 'missing-resolution'
    await assert.rejects(review(root, body), /未逐项复核原审查问题/)
    const incompleteDirectory = join(reviewRoot, readdirSync(reviewRoot).filter(name => existsSync(join(reviewRoot, name, 'receipt.json')))
      .sort((a, b) => Number(b.split('-').at(-1)) - Number(a.split('-').at(-1)))[0])
    const beforeIncompleteBaseline = calls()
    process.env.PR_REVIEW_FOLLOWUP = incompleteDirectory
    await assert.rejects(review(root, body), /未逐项复核原审查问题/)
    assert.equal(calls(), beforeIncompleteBaseline, 'a rejected follow-up cannot discard ancestor findings by becoming the next baseline')
    process.env.PR_REVIEW_FOLLOWUP = parentDirectory
    process.env.REVIEW_FIXTURE_MODE = 'pass'
    const beforeFollowUp = calls(), followUpReceipt = await review(root, body)
    assert.equal(calls(), beforeFollowUp + 2)
    const followUp = JSON.parse(readFileSync(join(followUpReceipt, '../requirements.json'), 'utf8')).followUp
    assert.equal(followUp.parent.spec.verdict, 'fail')
    assert.equal(followUp.parent.spec.findings[0].priority, 'P1')
    assert.match(followUp.sourceDelta, /Correction: verify the public response/)
    assert.deepEqual(followUp.requirementsDelta.issues[0].comments, [{ id: 103, before: null, after: { id: 103, body: 'actual correction evidence' } }])
    assert.equal(await review(root, body), followUpReceipt)
    assert.equal(calls(), beforeFollowUp + 2, 'a matching incremental result must be reused')
    delete process.env.PR_REVIEW_FOLLOWUP
    assert.doesNotThrow(() => verify(root, body, followUpReceipt), 'automatic baseline must preserve the exact follow-up identity')
    assert.equal(await review(root, body), followUpReceipt, 'automatic follow-up must reuse the same-head receipt')
    process.env.PR_REVIEW_FOLLOWUP = parentDirectory
    const baselineSpec = readFileSync(join(parentDirectory, 'spec.json'), 'utf8')
    writeFileSync(join(parentDirectory, 'spec.json'), '{}')
    await assert.rejects(review(root, body), /增量复核基线/)
    assert.equal(calls(), beforeFollowUp + 2, 'damaged baseline must stop before launching or falling back to full review')
    writeFileSync(join(parentDirectory, 'spec.json'), baselineSpec)
    const followUpFile = join(followUpReceipt, '../follow-up.json'), followUpBytes = readFileSync(followUpFile, 'utf8')
    rmSync(followUpFile); writeFileSync(followUpFile, '{}')
    assert.throws(() => verify(root, body, followUpReceipt), /最新/)
    rmSync(followUpFile); writeFileSync(followUpFile, followUpBytes, { mode: 0o400 })
    assert.doesNotThrow(() => verify(root, body, followUpReceipt))
    delete process.env.PR_REVIEW_FOLLOWUP
    current = await review(root, body)
    writeFileSync(join(root, 'bin/git'), `#!/usr/bin/env node
if(process.argv[2]==='show'&&process.argv[3]===${JSON.stringify(`${baseWithLessons}:${lessonsPath}`)}){process.stderr.write('fixture baseline lesson read failed');process.exit(73);}
require('node:child_process').execFileSync(${JSON.stringify(gitBinary)},process.argv.slice(2),{stdio:'inherit'});
`, { mode: 0o755 })
    const beforeUnreadableBase = calls()
    await assert.rejects(review(root, body), /fixture baseline lesson read failed/)
    assert.throws(() => verify(root, body, current), /fixture baseline lesson read failed/)
    assert.equal(calls(), beforeUnreadableBase, 'an existing unreadable base lesson must not be mistaken for an absent new file')
    rmSync(join(root, 'bin/git'))
    for (const path of [contractPath, lessonsPath]) {
      const content = readFileSync(join(root, path), 'utf8')
      rmSync(join(root, path)); git('add', path); git('commit', '-m', 'remove required material fixture')
      const before = calls()
      await assert.rejects(review(root, body), error => error.message.includes(path))
      assert.throws(() => verify(root, body, current), error => error.message.includes(path))
      assert.equal(calls(), before, 'missing current material must stop before invoking reviewers')
      writeFileSync(join(root, path), content); git('add', path); git('commit', '-m', 'restore required material fixture')
    }
    const contract = readFileSync(join(root, contractPath), 'utf8')
    rmSync(join(root, contractPath)); git('add', contractPath); git('commit', '-m', 'missing baseline contract fixture')
    git('update-ref', 'refs/remotes/origin/main', 'HEAD')
    writeFileSync(join(root, contractPath), contract); git('add', contractPath); git('commit', '-m', 'restore current contract fixture')
    const beforeMissingBase = calls()
    await assert.rejects(review(root, body), error => error.message.includes(contractPath))
    assert.equal(calls(), beforeMissingBase, 'a missing base contract is not the optional new lesson book')
    delete process.env.REVIEW_FIXTURE_ISSUE
    writeFileSync(join(root, 'AGENTS.md'), 'modified after review')
    assert.throws(() => verify(root, body, receipt), /干净/)
  } finally {
    process.env.PATH = savedPath
    if (previousMode === undefined) delete process.env.REVIEW_FIXTURE_MODE; else process.env.REVIEW_FIXTURE_MODE = previousMode
    if (previousIssue === undefined) delete process.env.REVIEW_FIXTURE_ISSUE; else process.env.REVIEW_FIXTURE_ISSUE = previousIssue
    if (previousModel === undefined) delete process.env.PR_REVIEW_MODEL; else process.env.PR_REVIEW_MODEL = previousModel
    if (previousReasoning === undefined) delete process.env.PR_REVIEW_REASONING; else process.env.PR_REVIEW_REASONING = previousReasoning
    if (previousVersion === undefined) delete process.env.REVIEW_FIXTURE_VERSION; else process.env.REVIEW_FIXTURE_VERSION = previousVersion
    if (previousBinary === undefined) delete process.env.PR_REVIEW_CODEX_BIN; else process.env.PR_REVIEW_CODEX_BIN = previousBinary
    if (previousComments === undefined) delete process.env.REVIEW_FIXTURE_COMMENTS_FILE; else process.env.REVIEW_FIXTURE_COMMENTS_FILE = previousComments
    if (previousFollowUp === undefined) delete process.env.PR_REVIEW_FOLLOWUP; else process.env.PR_REVIEW_FOLLOWUP = previousFollowUp
    rmSync(root, { recursive: true, force: true })
  }
})

test('timeout kills a reviewer that ignores SIGTERM and waits for it to exit', async t => {
  const root = mkdtempSync(join(tmpdir(), 'review-timeout-'))
  const savedPath = process.env.PATH
  const previousBinary = process.env.PR_REVIEW_CODEX_BIN
  let timedOut
  t.mock.timers.enable({ apis: ['setTimeout'] })
  try {
    mkdirSync(join(root, 'bin'))
    const pidFile = join(root, 'pid')
    writeFileSync(join(root, 'bin/codex'), `#!/bin/bash\ntrap '' TERM\necho $$ > '${pidFile}.ready'\n/bin/mv '${pidFile}.ready' '${pidFile}'\nwhile true; do sleep 1; done\n`, { mode: 0o755 })
    process.env.PATH = `${root}/bin:${savedPath}`
    process.env.PR_REVIEW_CODEX_BIN = join(root, 'bin/codex')
    timedOut = assert.rejects(invokeCodex(root, 'fixture', join(root, 'schema'), join(root, 'out'), join(root, 'log'), 1000), /超时/)
    void timedOut.catch(() => {})
    // Start the timeout assertion after the fixture has installed its TERM trap.
    const startedBy = Date.now() + 10_000
    while (!existsSync(pidFile)) {
      assert.ok(Date.now() < startedBy, 'reviewer fixture did not become ready')
      await new Promise(resolve => setImmediate(resolve))
    }
    const pid = Number(readFileSync(pidFile, 'utf8'))
    t.mock.timers.tick(1000)
    assert.doesNotThrow(() => process.kill(pid, 0), 'the TERM-ignoring reviewer must survive until forced kill')
    t.mock.timers.tick(1000)
    await timedOut
    assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH')
  } finally {
    t.mock.timers.tick(2000)
    await timedOut?.catch(() => {})
    t.mock.timers.reset()
    process.env.PATH = savedPath
    if (previousBinary === undefined) delete process.env.PR_REVIEW_CODEX_BIN; else process.env.PR_REVIEW_CODEX_BIN = previousBinary
    rmSync(root, { recursive: true, force: true })
  }
})

test('explicit review scope rejects omitted behavior and binds both CLI processes to the installed Skill', async t => {
  const root = mkdtempSync(join(tmpdir(), 'review-scoped-runtime-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const saved = Object.fromEntries(['PATH', 'PR_REVIEW_CODEX_BIN', 'PR_REVIEW_FOLLOWUP', 'PR_REVIEW_AUTO_FOLLOWUP'].map(key => [key, process.env[key]]))
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' }).trim()
  const write = (path, value, options) => writeFileSync(join(root, path), value, options)
  for (const path of ['docs/agents/module', 'docs/specs', 'scripts', 'bin', '.runtime/pr-review-skills/engineering/pr-review', '.runtime/pr-review-skills/engineering/dependency']) {
    mkdirSync(join(root, path), { recursive: true })
  }
  write('.gitignore', '.runtime/\nbin/\n')
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Scoped Review Fixture')
  git('config', 'user.email', 'fixture@example.invalid')
  write('docs/agents/spec-contract.md', 'original contract\n')
  write('docs/agents/pr-agent-review.md', 'review method before\n')
  write('docs/agents/module/AGENTS.md', 'approved module rules before [contract](../../../CONTRACT.md)\n')
  write('CONTRACT.md', 'root contract before\n')
  write('LESSONS.md', 'original lessons\n')
  copyFileSync(new URL('../pr-agent-review.mjs', import.meta.url), join(root, 'scripts/pr-agent-review.mjs'))
  write('subject.txt', 'original retained behavior\n')
  git('add', '.'); git('commit', '-qm', 'base fixture')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  const scope = { moduleEntrypoints: ['docs/agents/module/AGENTS.md'], preservedBehaviors: [{
    id: 'PB-ORIGINAL', acIds: ['AC-01'], behavior: 'original retained behavior',
    source: 'fixture requirement', verification: 'exact old and new output',
  }], noPreservationReason: '' }
  write('docs/specs/task.md', 'AC-01: preserve the original behavior with a new result\n\x60\x60\x60review-scope\n' + JSON.stringify(scope) + '\n\x60\x60\x60\n')
  write('docs/agents/module/AGENTS.md', 'approved module rules after [contract](../../../CONTRACT.md)\n')
  write('CONTRACT.md', 'root contract after\n')
  write('subject.txt', 'original retained behavior\nnew required result\n')
  git('add', '.'); git('commit', '-qm', 'scoped fixture')
  write('.runtime/body.md', '关联 #1\nSpec: docs/specs/task.md\n验收范围: AC-01\n')
  const body = join(root, '.runtime/body.md')
  write('bin/gh', `#!/bin/sh
case "$1" in
 repo) printf 'test/repo\\n' ;;
 issue) printf '{"number":1}\\n' ;;
 api) printf '[[]]\\n' ;;
 *) exit 1 ;;
esac
`, { mode: 0o755 })
  write('bin/codex', `#!/usr/bin/env node
const fs=require('node:fs'), p=require('node:path');
if (process.argv.includes('--version')) { console.log('fixture scoped 1'); process.exit(); }
const prompt=fs.readFileSync(0,'utf8'), snapshot=process.argv[process.argv.indexOf('-C')+1];
const at=name=>p.join(snapshot,'.pr-review-input',name);
const material=JSON.parse(fs.readFileSync(at('requirements.json'),'utf8'));
const identity=JSON.parse(prompt.match(/身份必须原样回填：(.*)\\n/)[1]);
const spec=prompt.includes('审查轴：Spec。');
const out={...identity, verdict:'pass', findings:[], criteria:spec?[{id:'AC-01',verdict:'pass',evidence:'actual fixture result'}]:[], limitations:[]};
if (material.reviewScope) {
  if (JSON.parse(fs.readFileSync(at('context.json'),'utf8')).changeUnits) throw Error('implementation leaked into first read');
  if (!prompt.includes('第一阶段') || !prompt.includes('第二阶段') || prompt.indexOf('第一阶段') > prompt.indexOf('第二阶段')) throw Error('review order missing');
  if (fs.readFileSync(at('skills/engineering/pr-review/SKILL.md'),'utf8') !== '[verification](verification.md)\\n') throw Error('Skill incorrect');
  if (fs.readFileSync(at('skills/engineering/dependency/SKILL.md'),'utf8') !== 'shared attachment\\n') throw Error('relative attachment missing');
  if (!material.modules[0].content.includes('approved module rules after') || !material.baselineModules[0].content.includes('approved module rules before')) throw Error('module baseline missing');
  if (material.modules.find(item=>item.path==='CONTRACT.md').content !== 'root contract after\\n' || material.baselineModules.find(item=>item.path==='CONTRACT.md').content !== 'root contract before\\n') throw Error('referenced root contract missing');
  out.changes=spec?material.changeUnits.map(unit=>({unitIds:[unit.id],behavior:'fixture',kind:'direct',acIds:['AC-01'],basis:'fixture approval',necessity:'',verdict:'pass',evidence:'actual fixture result'})):[];
  out.preservedBehaviors=spec?[{id:'PB-ORIGINAL',verdict:'pass',evidence:'original result still present'}]:[];
  if (spec && fs.existsSync(p.join(${JSON.stringify(root)},'.runtime/omit'))) out.changes.pop();
  if (material.followUp) out.resolutions=[];
}
fs.writeFileSync(process.argv[process.argv.indexOf('--output-last-message')+1],JSON.stringify(out));
`, { mode: 0o755 })
  process.env.PATH = join(root, 'bin') + ':' + saved.PATH
  process.env.PR_REVIEW_CODEX_BIN = join(root, 'bin/codex')
  delete process.env.PR_REVIEW_FOLLOWUP
  delete process.env.PR_REVIEW_AUTO_FOLLOWUP
  await assert.rejects(review(root, body), /PR review Skill/)
  write('.runtime/pr-review-skills/engineering/pr-review/SKILL.md', '[verification](verification.md)\n')
  write('.runtime/pr-review-skills/engineering/pr-review/verification.md', '[dependent](../dependency/SKILL.md)\n')
  write('.runtime/pr-review-skills/engineering/dependency/SKILL.md', 'shared attachment\n')
  write('.runtime/omit', 'omit last change')
  await assert.rejects(review(root, body), /未覆盖全部变更单元/)
  rmSync(join(root, '.runtime/omit'))
  const reviewRoot = join(root, '.runtime/pr-agent-review')
  process.env.PR_REVIEW_FOLLOWUP = join(reviewRoot, readdirSync(reviewRoot)[0])
  await assert.rejects(review(root, body), /未覆盖全部变更单元/, 'a rejected scoped result cannot become a passing follow-up baseline')
  delete process.env.PR_REVIEW_FOLLOWUP
  const receipt = await review(root, body)
  assert.doesNotThrow(() => verify(root, body, receipt))
  assert.equal(await review(root, body), receipt)
  write('.runtime/pr-review-skills/engineering/pr-review/verification.md', '[dependent](../dependency/SKILL.md)\nnew instructions\n')
  assert.throws(() => verify(root, body, receipt), /requirementsHash/)
  const rereview = await review(root, body)
  assert.notEqual(rereview, receipt)
  assert.doesNotThrow(() => verify(root, body, rereview))
  process.env.PR_REVIEW_FOLLOWUP = join(rereview, '..')
  write('subject.txt', 'original retained behavior\nnew required result\nfollow-up evidence\n')
  git('add', 'subject.txt'); git('commit', '-qm', 'scoped follow-up')
  const followUpReceipt = await review(root, body)
  assert.doesNotThrow(() => verify(root, body, followUpReceipt))
  const previousContext = join(followUpReceipt, '../context.json')
  writeFileSync(previousContext, '{}')
  assert.throws(() => verify(root, body, followUpReceipt), /材料损坏/)
  delete process.env.PR_REVIEW_FOLLOWUP
  rmSync(join(root, 'CONTRACT.md'))
  symlinkSync('LESSONS.md', join(root, 'CONTRACT.md'))
  git('add', 'CONTRACT.md'); git('commit', '-qm', 'non-regular current contract')
  await assert.rejects(review(root, body), /普通跟踪文件.*CONTRACT.md/)
  rmSync(join(root, '.runtime/pr-review-skills/engineering/dependency/SKILL.md'))
  assert.throws(() => verify(root, body, followUpReceipt), /PR review Skill.*dependency/)
})
