import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, cpSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { review, verify, invokeCodex, captureReviewSkill, reviewContext } from '../pr-agent-review.mjs'

test('fresh CLI reviewers are automatic, failure blocks, and changed Issue invalidates receipt', async () => {
  const root = mkdtempSync(join(tmpdir(), 'review-runtime-'))
  const skillRoot = mkdtempSync(join(tmpdir(), 'review-skills-'))
  const savedPath = process.env.PATH
  const previousMode = process.env.REVIEW_FIXTURE_MODE
  const previousIssue = process.env.REVIEW_FIXTURE_ISSUE
  const previousModel = process.env.PR_REVIEW_MODEL
  const previousReasoning = process.env.PR_REVIEW_REASONING
  const previousVersion = process.env.REVIEW_FIXTURE_VERSION
  const previousBinary = process.env.PR_REVIEW_CODEX_BIN
  const previousComments = process.env.REVIEW_FIXTURE_COMMENTS_FILE
  try {
    mkdirSync(join(root, 'bin')); mkdirSync(join(root, 'docs/specs'), { recursive: true }); mkdirSync(join(root, 'docs/agents'))
    const gitBinary = execFileSync('which', ['git'], { encoding: 'utf8' }).trim()
    const git = (...args) => execFileSync(gitBinary, args, { cwd: root, stdio: 'pipe' }).toString().trim()
    git('init'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'Fixture')
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    writeFileSync(join(root, 'AGENTS.md'), 'Scoped changes only.\n')
    const contractPath = 'docs/agents/spec-contract.md', lessonsPath = 'docs/agents/pr-review-lessons.md', methodPath = 'docs/agents/pr-agent-review.md'
    const baseContract = 'Baseline verification contract: execute the protected behavior.\n'
    const currentContract = 'LESSON-001: exercise the branch and assert the restored result.\n'
    const currentLessons = 'LESSON-001 Seen 3; LESSON-002 candidate Seen 2; Done right: read authoritative state.\n'
    const currentMethod = 'Review method fixture: approved requirements and formal standards govern; candidate lessons are review clues. Read current and baseline materials, map behavior changes, and preserve existing contracts.\n'
    const modulePath = 'docs/agents/fixture/AGENTS.md', contextPath = 'docs/agents/fixture/CONTEXT.md', taskPath = 'docs/specs/task.md'
    mkdirSync(join(root, 'docs/agents/fixture'))
    writeFileSync(join(root, modulePath), 'Baseline module: retain card input.\n')
    writeFileSync(join(root, contextPath), 'Card input is separate from global chat.\n')
    writeFileSync(join(root, contractPath), baseContract)
    git('add', '.'); git('commit', '-m', 'baseline'); git('update-ref', 'refs/remotes/origin/main', 'HEAD')
    const task = 'AC-01: fixed public behavior\nAC-02: outside current scope\n```review-scope\n' + JSON.stringify({ moduleEntrypoints: [modulePath], preservedBehaviors: [
      { id: 'PB-01', acIds: ['AC-01'], behavior: 'Retain card input', source: 'Confirmed baseline rule', verification: 'Same input test passes before and after' },
      { id: 'PB-02', acIds: ['AC-02'], behavior: 'Another independent path', source: 'Separate AC-02', verification: 'Other path test' },
    ], noPreservationReason: '' }) + '\n```\n'
    writeFileSync(join(root, taskPath), task)
    writeFileSync(join(root, modulePath), 'Current module: retain card input and baseline protected actions.\n')
    writeFileSync(join(root, contractPath), currentContract)
    writeFileSync(join(root, lessonsPath), currentLessons)
    writeFileSync(join(root, methodPath), currentMethod)
    git('add', '.'); git('commit', '-m', 'implement fixture')
    const body = join(root, '.runtime-body.md')
    // Body is deliberately outside the tracked tree, as in normal verified-pr usage.
    git('config', 'core.excludesFile', join(root, 'ignore'))
    writeFileSync(join(root, 'ignore'), '.runtime-body.md\nignore\nbin/\n')
    writeFileSync(body, '关联 #1012\nSpec: docs/specs/task.md\n验收范围: AC-01\n')
    const comments = [[{ id: 101, body: 'original failure retained\n' + '证据'.repeat(600_000) }]]
    const commentsFile = join(root, '.runtime/comments.json')
    mkdirSync(join(root, '.runtime'))
    const skillPath = 'engineering/pr-review/SKILL.md', verificationPath = 'engineering/pr-review/verification.md', attachmentPath = 'engineering/shared/evidence.md'
    mkdirSync(join(skillRoot, 'engineering/pr-review'), { recursive: true }); mkdirSync(join(skillRoot, 'engineering/shared'))
    writeFileSync(join(skillRoot, skillPath), '# Local PR review\nRead [verification](verification.md), think before inspecting the implementation, then review it.\n')
    writeFileSync(join(skillRoot, verificationPath), 'Use [evidence guidance](../shared/evidence.md).\n')
    writeFileSync(join(skillRoot, attachmentPath), 'Keep original failures and separate facts from assumptions.\n')
    writeFileSync(join(skillRoot, 'LICENSE'), 'Fixture permission notice.\n')
    writeFileSync(join(skillRoot, 'ignored.json'), '{"not":"markdown"}\n')
    symlinkSync(skillRoot, join(root, '.runtime/pr-review-skills'), 'dir')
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
const context=JSON.parse(readFileSync(snapshot+'/.pr-review-input/context.json','utf8'));
const skillMetadata=context.reviewSkill,skillDirectory=snapshot+'/.pr-review-input/skills/';
if(Object.hasOwn(context,'changeUnits')||!skillMetadata||Object.hasOwn(skillMetadata,'files')){process.stderr.write('first-stage context leaks patch units or full Skill package');process.exit(91);}
if(skillMetadata.entrypoint!=='${skillPath}'||!input.includes('.pr-review-input/skills/'+skillMetadata.entrypoint)||!input.includes('verification.md')||!input.includes('.pr-review-input/context.json')||!input.includes('在审查日志中写出不依赖实现的简短独立思路')||!input.includes('此前不得读取 requirements.json、diff.patch 或实现源码')||!input.includes('禁止直接输出整份 requirements.json')||!input.includes('只核查已有执行证据')){process.stderr.write('local review Skill or execution adaptation missing');process.exit(94);}
const skillText=readFileSync(skillDirectory+skillMetadata.entrypoint,'utf8');
const verificationFile=require('node:path').resolve(skillDirectory,require('node:path').dirname(skillMetadata.entrypoint),skillText.match(/\\[verification\\]\\(([^)]+)\\)/)[1]);
const verificationText=readFileSync(verificationFile,'utf8');
const relativeAttachment=require('node:path').resolve(require('node:path').dirname(verificationFile),verificationText.match(/\\[evidence guidance\\]\\(([^)]+)\\)/)[1]);
const attachmentText=readFileSync(relativeAttachment,'utf8');
const material=JSON.parse(readFileSync(snapshot+'/.pr-review-input/requirements.json','utf8'));
const skill=material.reviewSkill,expectedContext={...material,reviewSkill:{...skill}};
delete expectedContext.changeUnits;delete expectedContext.reviewSkill.files;
if(JSON.stringify(context)!==JSON.stringify(expectedContext)){process.stderr.write('first-stage context differs from complete captured project inputs');process.exit(90);}
for(const file of skill.files){const frozen=skillDirectory+file.path;if(require('node:fs').lstatSync(frozen).isSymbolicLink()||readFileSync(frozen,'utf8')!==file.content){process.stderr.write('Skill must be frozen as captured ordinary files');process.exit(93);}}
if(attachmentText!==skill.files.find(file=>file.path==='${attachmentPath}').content){process.stderr.write('frozen relative Skill link broken');process.exit(92);}
appendFileSync(${JSON.stringify(join(root, '.runtime/skill-materials'))},JSON.stringify(skill)+'\\n');
const patch=readFileSync(snapshot+'/.pr-review-input/diff.patch','utf8');
const standards=material.standards,baselineStandards=material.baselineStandards;
const requiredSources=['${contractPath}','${lessonsPath}','${methodPath}'];
if(requiredSources.some(path=>!standards.some(item=>item.path===path)||!input.includes(path))||!baselineStandards.some(item=>item.path==='${contractPath}')||!input.includes('baselineStandards')){process.stderr.write('missing review method, source routing or baseline policy');process.exit(99);}
const method=standards.find(item=>item.path==='${methodPath}');
if(method.content!==readFileSync(snapshot+'/${methodPath}','utf8').trim()){process.stderr.write('review method snapshot differs from captured input');process.exit(95);}
appendFileSync(${JSON.stringify(join(root, '.runtime/materials'))},JSON.stringify({standards,baselineStandards})+'\\n');
if(material.reviewScope.preservedBehaviors.length!==1||material.reviewScope.preservedBehaviors[0].id!=='PB-01'||!material.baselineSpecs.length||!material.modules.some(item=>item.path==='${modulePath}')||!material.baselineModules.some(item=>item.path==='${modulePath}')||!material.changeUnits.length||['specs/baselineSpecs','modules/baselineModules','reviewScope','changeUnits'].some(key=>!input.includes(key))){process.stderr.write('missing scope input or source routing');process.exit(96);}
if(require('node:crypto').createHash('sha256').update(JSON.stringify(material)).digest('hex')!==identity.requirementsHash||material.issues[0].comments[0].body!==JSON.parse(readFileSync(process.env.REVIEW_FIXTURE_COMMENTS_FILE,'utf8'))[0][0].body||!patch.includes('fixed public behavior')){process.stderr.write('incomplete immutable review input');process.exit(98);}
appendFileSync(${JSON.stringify(join(root, '.runtime/input-lengths'))},JSON.stringify({prompt:input.length,requirements:JSON.stringify(material).length})+'\\n');
const spec=input.includes('审查轴：Spec。');
if(spec&&process.env.REVIEW_FIXTURE_MODE==='mutate-skill')appendFileSync(${JSON.stringify(join(skillRoot, skillPath))},'Skill changed during review.\\n');
appendFileSync(${JSON.stringify(join(root, '.runtime/calls'))},(spec?'spec':'standards')+'\\n');
appendFileSync(${JSON.stringify(join(root, '.runtime/argv'))},JSON.stringify(process.argv.slice(2))+'\\n');
if(process.env.REVIEW_FIXTURE_MODE==='cli-fail'){process.stderr.write('unsupported model fixture');process.exit(2);}
const failed=process.env.REVIEW_FIXTURE_MODE==='fail'&&spec;
const report={...identity,verdict:failed?'fail':'pass',findings:[],criteria:spec?[{id:'AC-01',verdict:failed?'not_verified':'pass',evidence:'fixed fixture public result'}]:[],changes:spec?material.changeUnits.map(unit=>({unitIds:[unit.id],behavior:'Fixture scope behavior',kind:'supporting',acIds:['AC-01'],basis:'Confirmed fixture AC-01',necessity:'Required fixture implementation and evidence',verdict:'pass',evidence:'Fixture matched fixed diff'})):[],preservedBehaviors:spec?material.reviewScope.preservedBehaviors.map(item=>({id:item.id,verdict:'pass',evidence:'Same baseline and current protected action'})):[],limitations:[]};
if(spec&&process.env.REVIEW_FIXTURE_MODE==='missing-change')report.changes.pop();
if(spec&&process.env.REVIEW_FIXTURE_MODE==='missing-pb')report.preservedBehaviors=[];
if(spec&&process.env.REVIEW_FIXTURE_MODE==='changed-expectation')report.preservedBehaviors[0]={id:'PB-01',verdict:'not_verified',evidence:'Test expectation changed without independent decision'};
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
    const capturedContext = JSON.parse(readFileSync(join(receipt, '../context.json'), 'utf8'))
    assert.equal(Object.hasOwn(capturedContext, 'changeUnits'), false)
    assert.equal(Object.hasOwn(capturedContext.reviewSkill, 'files'), false)
    assert.deepEqual({ ...capturedContext, changeUnits: capturedRequirements.changeUnits, reviewSkill: capturedRequirements.reviewSkill }, capturedRequirements, 'first-stage context retains every project input without exposing patch units or the entire Skill package')
    const expectedSkill = captureReviewSkill(root)
    assert.equal(expectedSkill.sourceRoot, realpathSync(skillRoot))
    assert.deepEqual(expectedSkill.files.map(file => file.path), ['LICENSE', skillPath, verificationPath, attachmentPath])
    assert.deepEqual(capturedRequirements.reviewSkill, expectedSkill)
    for (const skill of readFileSync(join(root, '.runtime/skill-materials'), 'utf8').trim().split('\n').map(JSON.parse)) {
      assert.deepEqual(skill, expectedSkill, 'both reviewers must read the frozen Skill, verification and relative attachment')
    }
    const skillContext = reviewContext(root).reviewSkill
    assert.equal(skillContext.status, 'configured')
    assert.equal(skillContext.sourceRoot, expectedSkill.sourceRoot)
    assert.match(skillContext.sha256, /^[0-9a-f]{64}$/)
    assert.deepEqual(capturedRequirements.issues[0].comments, comments[0])
    assert.deepEqual(capturedRequirements.baselineSpecs, [{ path: taskPath, absent: true }])
    assert.equal(capturedRequirements.modules.find(item => item.path === modulePath).content, 'Current module: retain card input and baseline protected actions.')
    assert.equal(capturedRequirements.baselineModules.find(item => item.path === modulePath).content, 'Baseline module: retain card input.')
    assert.equal(capturedRequirements.modules.find(item => item.path === contextPath).content, 'Card input is separate from global chat.')
    assert.deepEqual(capturedRequirements.reviewScope.preservedBehaviors.map(item => item.id), ['PB-01'])
    const expectedMaterials = {
      standards: [{ path: 'AGENTS.md', content: 'Scoped changes only.' }, { path: contractPath, content: currentContract.trim() }, { path: lessonsPath, content: currentLessons.trim() }, { path: methodPath, content: currentMethod.trim() }],
      baselineStandards: [{ path: 'AGENTS.md', content: 'Scoped changes only.' }, { path: contractPath, content: baseContract.trim() }],
    }
    assert.deepEqual({ standards: capturedRequirements.standards, baselineStandards: capturedRequirements.baselineStandards }, expectedMaterials)
    for (const material of readFileSync(join(root, '.runtime/materials'), 'utf8').trim().split('\n').map(JSON.parse)) {
      assert.deepEqual(material, expectedMaterials, 'both reviewer processes must receive current and base materials, including the newly added lesson book and method document')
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
    process.env.REVIEW_FIXTURE_ISSUE = 'changed'
    assert.throws(() => verify(root, body, receipt), /requirementsHash/)
    let current = await review(root, body)
    assert.equal(calls(), 18, 'Issue changes must rerun even at identical HEAD')
    for (const path of [skillPath, verificationPath, attachmentPath, 'LICENSE']) {
      const previousHash = JSON.parse(readFileSync(current, 'utf8')).requirementsHash
      writeFileSync(join(skillRoot, path), readFileSync(join(skillRoot, path), 'utf8') + 'Updated local review guidance.\n')
      assert.throws(() => verify(root, body, current), /requirementsHash/)
      const before = calls()
      current = await review(root, body)
      assert.equal(calls(), before + 2, path + ' changes must rerun both reviewers at identical HEAD')
      assert.notEqual(JSON.parse(readFileSync(current, 'utf8')).requirementsHash, previousHash)
      assert.deepEqual(JSON.parse(readFileSync(join(current, '../requirements.json'), 'utf8')).reviewSkill, captureReviewSkill(root))
    }
    assert.notEqual(reviewContext(root).reviewSkill.sha256, skillContext.sha256)
    for (const path of [skillPath, verificationPath]) {
      const content = readFileSync(join(skillRoot, path), 'utf8'), before = calls()
      rmSync(join(skillRoot, path))
      await assert.rejects(review(root, body), error => error.message.includes(path))
      assert.throws(() => verify(root, body, current), error => error.message.includes(path))
      assert.equal(calls(), before, 'a required Skill source cannot silently fall back to the old prompt')
      assert.equal(reviewContext(root).reviewSkill.status, 'unavailable', 'context remains readable when the Skill is unavailable')
      writeFileSync(join(skillRoot, path), content)
    }
    const sourceLink = join(root, '.runtime/pr-review-skills'), beforeMissingSkill = calls()
    rmSync(sourceLink)
    await assert.rejects(review(root, body), /PR review Skill 根目录/)
    symlinkSync(join(skillRoot, 'missing'), sourceLink, 'dir')
    await assert.rejects(review(root, body), /PR review Skill 根目录/)
    assert.throws(() => verify(root, body, current), /PR review Skill 根目录/)
    assert.equal(reviewContext(root).reviewSkill.status, 'unavailable')
    assert.equal(calls(), beforeMissingSkill, 'missing or broken configured link stops before invoking reviewers')
    rmSync(sourceLink); symlinkSync(skillRoot, sourceLink, 'dir')
    for (const [name, target] of [['linked.md', join(skillRoot, skillPath)], ['linked-directory', root]]) {
      symlinkSync(target, join(skillRoot, name))
      await assert.rejects(review(root, body), /Skill 包内不能含软链接/)
      rmSync(join(skillRoot, name))
    }
    const unchangedSkill = readFileSync(join(skillRoot, skillPath), 'utf8')
    writeFileSync(body, readFileSync(body, 'utf8') + 'Review source race fixture.\n')
    process.env.REVIEW_FIXTURE_MODE = 'mutate-skill'
    await assert.rejects(review(root, body), /requirementsHash/, 'a Skill changed during review must invalidate the result at final verification')
    process.env.REVIEW_FIXTURE_MODE = 'pass'
    writeFileSync(join(skillRoot, skillPath), unchangedSkill)
    current = await review(root, body)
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
    for (const [file, value] of [['requirements.json', '{}'], ['context.json', '{}'], ['diff.patch', 'tampered'], ['identity.json', '{'], ['identity.json', '{}']]) {
      writeFileSync(join(current, '..', file), value)
      if (file === 'context.json') assert.throws(() => verify(root, body, current), /最新/, 'a tampered first-stage context must invalidate the receipt')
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
    for (const [mode, pattern] of [['missing-change', /全部 changeUnits/], ['missing-pb', /保护行为/], ['changed-expectation', /保护行为/]]) {
      process.env.REVIEW_FIXTURE_MODE = mode
      // New input prevents a previous valid receipt from hiding the controlled bad output.
      writeFileSync(body, readFileSync(body, 'utf8') + `\nfixture ${mode}\n`)
      await assert.rejects(review(root, body), pattern)
    }
    process.env.REVIEW_FIXTURE_MODE = 'pass'
    current = await review(root, body)
    for (const path of [contractPath, lessonsPath, methodPath, modulePath, contextPath, taskPath]) {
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
      assert.equal([...requirements.standards, ...requirements.modules, ...requirements.specs].find(item => item.path === path).content, readFileSync(join(root, path), 'utf8').trim())
      for (const material of readFileSync(join(root, '.runtime/materials'), 'utf8').trim().split('\n').slice(-2).map(JSON.parse)) {
        assert.deepEqual(material, { standards: requirements.standards, baselineStandards: requirements.baselineStandards })
      }
    }
    const baseWithLessons = git('rev-parse', 'HEAD')
    git('update-ref', 'refs/remotes/origin/main', baseWithLessons)
    writeFileSync(join(root, 'docs/specs/task.md'), task + 'Follow-up fixed public behavior.\n')
    git('add', 'docs/specs/task.md'); git('commit', '-m', 'follow-up review fixture')
    current = await review(root, body)
    const withBaselineLessons = JSON.parse(readFileSync(join(current, '../requirements.json'), 'utf8'))
    assert.equal(withBaselineLessons.baselineSpecs[0].content, git('show', `${baseWithLessons}:${taskPath}`))
    assert.equal(withBaselineLessons.baselineModules.find(item => item.path === modulePath).content, git('show', `${baseWithLessons}:${modulePath}`))
    for (const path of [contractPath, lessonsPath, methodPath, modulePath, taskPath]) {
      assert.equal([...withBaselineLessons.baselineStandards, ...withBaselineLessons.baselineModules, ...withBaselineLessons.baselineSpecs].find(item => item.path === path).content, git('show', `${baseWithLessons}:${path}`))
    }
    for (const material of readFileSync(join(root, '.runtime/materials'), 'utf8').trim().split('\n').slice(-2).map(JSON.parse)) {
      assert.deepEqual(material.baselineStandards, withBaselineLessons.baselineStandards, 'existing baseline lesson and method evidence must reach both reviewers')
    }
    for (const path of [lessonsPath, methodPath, modulePath, taskPath]) {
      writeFileSync(join(root, 'bin/git'), `#!/usr/bin/env node
if(process.argv[2]==='show'&&process.argv[3]===${JSON.stringify(`${baseWithLessons}:${path}`)}){process.stderr.write('fixture baseline source read failed');process.exit(73);}
require('node:child_process').execFileSync(${JSON.stringify(gitBinary)},process.argv.slice(2),{stdio:'inherit'});
`, { mode: 0o755 })
      const beforeUnreadableBase = calls()
      await assert.rejects(review(root, body), /fixture baseline source read failed/)
      assert.throws(() => verify(root, body, current), /fixture baseline source read failed/)
      assert.equal(calls(), beforeUnreadableBase, 'an existing unreadable baseline must not be mistaken for an absent new file')
    }
    rmSync(join(root, 'bin/git'))
    for (const path of [contractPath, lessonsPath, methodPath, modulePath, taskPath]) {
      const content = readFileSync(join(root, path), 'utf8')
      rmSync(join(root, path)); git('add', path); git('commit', '-m', 'remove required material fixture')
      const before = calls()
      await assert.rejects(review(root, body), error => error.message.includes(path))
      assert.throws(() => verify(root, body, current), error => error.message.includes(path))
      assert.equal(calls(), before, 'missing current material must stop before invoking reviewers')
      writeFileSync(join(root, path), content); git('add', path); git('commit', '-m', 'restore required material fixture')
    }
    const beforeMigrationTask = readFileSync(join(root, taskPath), 'utf8'), beforeMigrationModule = readFileSync(join(root, modulePath), 'utf8')
    const migratedModulePath = 'docs/agents/renamed-fixture/AGENTS.md'
    mkdirSync(join(root, 'docs/agents/renamed-fixture'))
    writeFileSync(join(root, migratedModulePath), beforeMigrationModule)
    writeFileSync(join(root, taskPath), beforeMigrationTask.replace(modulePath, migratedModulePath))
    rmSync(join(root, modulePath)); git('add', '.'); git('commit', '-m', 'approved module entrypoint migration fixture')
    current = await review(root, body)
    const migrated = JSON.parse(readFileSync(join(current, '../requirements.json'), 'utf8'))
    assert.deepEqual(migrated.modules.find(item => item.path === modulePath), { path: modulePath, absent: true }, 'baseline-only module may be retired while preserving its baseline evidence')
    assert.equal(migrated.baselineModules.find(item => item.path === modulePath).content, git('show', `${baseWithLessons}:${modulePath}`))
    assert.deepEqual(migrated.baselineModules.find(item => item.path === migratedModulePath), { path: migratedModulePath, absent: true })
    assert.equal(migrated.modules.find(item => item.path === migratedModulePath).content, beforeMigrationModule.trim())
    writeFileSync(join(root, taskPath), beforeMigrationTask); writeFileSync(join(root, modulePath), beforeMigrationModule)
    rmSync(join(root, migratedModulePath)); git('add', '.'); git('commit', '-m', 'restore module entrypoint fixture')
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
    rmSync(root, { recursive: true, force: true })
    rmSync(skillRoot, { recursive: true, force: true })
  }
})

test('timeout kills a reviewer that ignores SIGTERM and waits for it to exit', async () => {
  const root = mkdtempSync(join(tmpdir(), 'review-timeout-'))
  const savedPath = process.env.PATH
  const previousBinary = process.env.PR_REVIEW_CODEX_BIN
  try {
    mkdirSync(join(root, 'bin'))
    const pidFile = join(root, 'pid')
    writeFileSync(join(root, 'bin/codex'), `#!/bin/bash\ntrap '' TERM\necho $$ > '${pidFile}'\nwhile true; do sleep 1; done\n`, { mode: 0o755 })
    process.env.PATH = `${root}/bin:${savedPath}`
    process.env.PR_REVIEW_CODEX_BIN = join(root, 'bin/codex')
    await assert.rejects(invokeCodex(root, 'fixture', join(root, 'schema'), join(root, 'out'), join(root, 'log'), 1000), /超时/)
    const pid = Number(readFileSync(pidFile, 'utf8'))
    assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH')
  } finally {
    process.env.PATH = savedPath
    if (previousBinary === undefined) delete process.env.PR_REVIEW_CODEX_BIN; else process.env.PR_REVIEW_CODEX_BIN = previousBinary
    rmSync(root, { recursive: true, force: true })
  }
})

test('module entry contract pointers reach both stages and non-regular standards fail closed', async () => {
  const root = mkdtempSync(join(tmpdir(), 'review-runtime-contracts-'))
  const skillRoot = mkdtempSync(join(tmpdir(), 'review-skills-contracts-'))
  const savedPath = process.env.PATH
  const previousBinary = process.env.PR_REVIEW_CODEX_BIN
  const previousComments = process.env.REVIEW_FIXTURE_COMMENTS_FILE
  const previousModel = process.env.PR_REVIEW_MODEL
  const previousReasoning = process.env.PR_REVIEW_REASONING
  try {
    mkdirSync(join(root, 'bin')); mkdirSync(join(root, 'docs/specs'), { recursive: true })
    mkdirSync(join(root, 'docs/agents/module'), { recursive: true }); mkdirSync(join(root, '.runtime'))
    const gitBinary = execFileSync('which', ['git'], { encoding: 'utf8' }).trim()
    const git = (...args) => execFileSync(gitBinary, args, { cwd: root, stdio: 'pipe' }).toString().trim()
    git('init'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'Fixture')
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    git('config', 'core.excludesFile', join(root, 'ignore'))
    writeFileSync(join(root, 'ignore'), 'bin/\nignore\n')
    writeFileSync(join(root, 'AGENTS.md'), 'Scoped changes only.\n')
    const contractPath = 'docs/agents/spec-contract.md', lessonsPath = 'docs/agents/pr-review-lessons.md', methodPath = 'docs/agents/pr-agent-review.md'
    const modulePath = 'docs/agents/module/AGENTS.md', taskPath = 'docs/specs/task.md'
    const rootContracts = { 'CONTEXT.md': 'context', 'CONTRACT.md': 'contract', 'ARCHITECTURE.md': 'architecture' }
    for (const [name, kind] of Object.entries(rootContracts)) writeFileSync(join(root, name), `Baseline ${kind} text.\n`)
    writeFileSync(join(root, contractPath), 'Baseline contract fixture.\n')
    writeFileSync(join(root, modulePath), 'Baseline module reads [CONTEXT](../../../CONTEXT.md), [CONTRACT](../../../CONTRACT.md) and [ARCHITECTURE](../../../ARCHITECTURE.md).\n')
    git('add', '.'); git('commit', '-m', 'baseline'); git('update-ref', 'refs/remotes/origin/main', 'HEAD')
    const task = 'AC-01: fixed public behavior\n```review-scope\n' + JSON.stringify({ moduleEntrypoints: [modulePath], preservedBehaviors: [], noPreservationReason: 'Fixture module has no preserved behavior.' }) + '\n```\n'
    writeFileSync(join(root, taskPath), task)
    writeFileSync(join(root, contractPath), 'Current contract fixture.\n')
    writeFileSync(join(root, lessonsPath), 'Current lessons fixture.\n')
    writeFileSync(join(root, methodPath), 'Current method fixture.\n')
    for (const [name, kind] of Object.entries(rootContracts)) writeFileSync(join(root, name), `Current ${kind} text.\n`)
    writeFileSync(join(root, modulePath), 'Current module reads [CONTEXT](../../../CONTEXT.md), [CONTRACT](../../../CONTRACT.md) and [ARCHITECTURE](../../../ARCHITECTURE.md).\n')
    git('add', '.'); git('commit', '-m', 'implement fixture')
    const baseSha = git('rev-parse', 'origin/main')
    const body = join(skillRoot, 'body.md')
    writeFileSync(body, '关联 #1012\nSpec: docs/specs/task.md\n验收范围: AC-01\n')
    const commentsFile = join(root, '.runtime/comments.json')
    writeFileSync(commentsFile, '[]')
    const skillPath = 'engineering/pr-review/SKILL.md', verificationPath = 'engineering/pr-review/verification.md'
    mkdirSync(join(skillRoot, 'engineering/pr-review'), { recursive: true })
    writeFileSync(join(skillRoot, skillPath), '# Local PR review\nRead [verification](verification.md) first.\n')
    writeFileSync(join(skillRoot, verificationPath), 'Verify with fixed evidence only.\n')
    symlinkSync(skillRoot, join(root, '.runtime/pr-review-skills'), 'dir')
    writeFileSync(join(root, 'bin/gh'), '#!/bin/sh\ncase "$1" in repo) echo fixture/repo;; issue) echo "{\\"number\\":1012,\\"body\\":\\"fixed\\"}";; api) cat "$REVIEW_FIXTURE_COMMENTS_FILE";; *) exit 1;; esac\n', { mode: 0o755 })
    writeFileSync(join(root, 'bin/codex'), `#!/usr/bin/env node
const {readFileSync,writeFileSync,appendFileSync}=require('node:fs');
if(process.argv.includes('--version')){console.log('codex-cli fixture-1');process.exit(0);}
(async()=>{let input='';for await(const chunk of process.stdin)input+=chunk;
const identity=JSON.parse(input.match(/身份必须原样回填：(.*)\\n/)[1]);
const snapshot=process.argv[process.argv.indexOf('-C')+1];
const material=JSON.parse(readFileSync(snapshot+'/.pr-review-input/requirements.json','utf8'));
appendFileSync(process.env.REVIEW_MATERIALS_LOG,JSON.stringify({modules:material.modules,baselineModules:material.baselineModules})+'\\n');
const spec=input.includes('审查轴：Spec。');
const report={...identity,verdict:'pass',findings:[],criteria:spec?[{id:'AC-01',verdict:'pass',evidence:'fixture public result'}]:[],changes:spec?material.changeUnits.map(unit=>({unitIds:[unit.id],behavior:'Fixture behavior',kind:'direct',acIds:['AC-01'],basis:'Confirmed fixture rule',necessity:'',verdict:'pass',evidence:'Fixture matched the fixed diff'})):[],preservedBehaviors:[],limitations:[]};
writeFileSync(process.argv[process.argv.indexOf('--output-last-message')+1],JSON.stringify(report));})().catch(error=>{process.stderr.write(String((error&&error.message)||error));process.exit(1)});
`, { mode: 0o755 })
    process.env.PATH = `${root}/bin:${savedPath}`
    process.env.PR_REVIEW_CODEX_BIN = join(root, 'bin/codex')
    process.env.REVIEW_FIXTURE_COMMENTS_FILE = commentsFile
    process.env.REVIEW_MATERIALS_LOG = join(root, '.runtime', 'materials-log')
    delete process.env.PR_REVIEW_MODEL; delete process.env.PR_REVIEW_REASONING
    const receipt = await review(root, body)
    assert.doesNotThrow(() => verify(root, body, receipt))
    const requirements = JSON.parse(readFileSync(join(receipt, '../requirements.json'), 'utf8'))
    for (const [name, kind] of Object.entries(rootContracts)) {
      assert.equal(requirements.modules.find(item => item.path === name).content, `Current ${kind} text.`)
      assert.equal(requirements.baselineModules.find(item => item.path === name).content, `Baseline ${kind} text.`)
    }
    assert.ok(!requirements.modules.some(item => item.path === 'docs/agents/module/CONTEXT.md'), 'a root-context entry must not invent a sibling CONTEXT')
    for (const material of readFileSync(process.env.REVIEW_MATERIALS_LOG, 'utf8').trim().split('\n').map(JSON.parse)) {
      assert.ok(material.modules.some(item => item.path === 'CONTRACT.md') && material.baselineModules.some(item => item.path === 'CONTRACT.md'), 'both reviewers must receive the referenced contracts for head and base')
    }
    // A required standard replaced by a Git symlink must stop the review instead of reading link text.
    rmSync(join(root, lessonsPath)); symlinkSync('outside-target.md', join(root, lessonsPath))
    git('add', lessonsPath); git('commit', '-m', 'symlink required standard fixture')
    await assert.rejects(review(root, body), error => error.message.includes('缺少必要的普通跟踪文件') && error.message.includes(lessonsPath))
    // The same regular-file rule protects the baseline side of the standards.
    rmSync(join(root, lessonsPath)); writeFileSync(join(root, lessonsPath), 'Current lessons fixture.\n'); git('add', lessonsPath); git('commit', '-m', 'restore lessons fixture')
    writeFileSync(join(root, 'bin/git'), `#!/usr/bin/env node
if(process.argv[2]==='ls-tree'&&process.argv[3]==='${baseSha}'&&process.argv.some(argument=>argument==='${methodPath}')){process.stdout.write('120000 blob 0123456789abcdef0123456789abcdef01234567\\t${methodPath}\\n');process.exit(0);}
require('node:child_process').execFileSync(${JSON.stringify(gitBinary)},process.argv.slice(2),{stdio:'inherit'});
`, { mode: 0o755 })
    try {
      await assert.rejects(review(root, body), error => error.message.includes('缺少必要的普通跟踪文件') && error.message.includes(methodPath))
    } finally { rmSync(join(root, 'bin/git')) }
  } finally {
    process.env.PATH = savedPath
    if (previousBinary === undefined) delete process.env.PR_REVIEW_CODEX_BIN; else process.env.PR_REVIEW_CODEX_BIN = previousBinary
    if (previousComments === undefined) delete process.env.REVIEW_FIXTURE_COMMENTS_FILE; else process.env.REVIEW_FIXTURE_COMMENTS_FILE = previousComments
    if (previousModel === undefined) delete process.env.PR_REVIEW_MODEL; else process.env.PR_REVIEW_MODEL = previousModel
    if (previousReasoning === undefined) delete process.env.PR_REVIEW_REASONING; else process.env.PR_REVIEW_REASONING = previousReasoning
    rmSync(root, { recursive: true, force: true }); rmSync(skillRoot, { recursive: true, force: true })
  }
})
