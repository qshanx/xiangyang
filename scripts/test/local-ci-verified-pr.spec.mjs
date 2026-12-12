import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { spawnSync } from 'node:child_process'

const sha = 'a'.repeat(40)
const nonUiBody = '关联 #1083\nTargeted release\n'
const uiFile = 'frontend/src/assets/styles/student-sage.scss'
const backendSource = 'backend/src/student/student.service.ts'
const photoFile = 'backend/src/student/photo-study/photo-study.service.ts'
const photoCase = 'WX-20261125-1888-Q23'
const noVisibleBody = '关联 #1283\n\n## UI 验收\n- 类型：无可见变化\n- 版本：' + sha + '\n- 原因：仅提取私有辅助函数，页面及操作结果相同。\n'
const evidenceBase = 'https://github.com/fixture/repo/blob/' + 'c'.repeat(40) + '/evidence/'
const comparisonUrl = evidenceBase + 'comparison.png?raw=true'
const h5Url = evidenceBase + 'README.md'
const videoUrl = 'https://github.com/user-attachments/assets/9f388ed1-7151-4113-9487-d40b17f36cc3'
const visualBody = `关联 #1283

## UI 验收

- 类型：视觉
- 版本：\`${sha}\`
- 环境：隔离 staging，Chrome 1440 px，合成数据
- 对照图：![创建中禁用态改前和改后](${comparisonUrl})
- H5：[浏览三个状态](${h5Url})
- 证据清单：${evidenceBase}ui-evidence.json
`
const recording = `- 录屏：[创建会话](${videoUrl})\n`
const interactionBody = visualBody.replace('类型：视觉', '类型：交互') + recording

function run(mode, { files = [], body = nonUiBody, remoteBody = body, photo, mergeCheck = false, extraArgs = [], ...overrides } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'verified-pr-'))
  try {
    mkdirSync(join(root, 'scripts')); mkdirSync(join(root, 'bin'))
    copyFileSync(new URL('../verified-pr.sh', import.meta.url), join(root, 'scripts/verified-pr.sh'))
    for (const name of ['pr-ui-evidence.mjs', 'photo-source-evidence.mjs', 'local-ci-attestation.mjs']) {
      copyFileSync(new URL('../' + name, import.meta.url), join(root, 'scripts', name))
    }
    mkdirSync(join(root, '.github'))
    writeFileSync(join(root, 'body.md'), body)
    writeFileSync(join(root, 'remote-body.md'), remoteBody)
    writeFileSync(join(root, 'changed-files'), files.map(file => file + '\0').join(''))
    writeFileSync(join(root, 'bin/git'), `#!/bin/bash
echo "git $*" >> "$CALLS"
case "$*" in
  'rev-parse HEAD') echo '${sha}' ;;
  'branch --show-current') echo codex/fixture ;;
  'status --porcelain --untracked-files=normal') [[ "$FAIL_STEP" != dirty ]] || echo ' M dirty' ;;
  'config --path --get core.hooksPath') echo .githooks ;;
  'merge-base --is-ancestor origin/main '*) [[ "$FAIL_STEP" != stale ]] ;;
  'diff --name-only -z --no-renames origin/main...'*' --') [[ "$FAIL_STEP" != diff ]] && cat "$CHANGED_FILES" ;;
  '-c core.hooksPath='*' push '*) [[ "$FAIL_STEP" != push ]] ;;
  'fetch origin main') [[ "$FAIL_STEP" != fetch ]] ;;
  'show origin/main:.github/photo-acceptance-sources.json') cat .github/photo-acceptance-sources.json ;;
  'show origin/main:.github/local-ci-trusted-signers.json') cat .github/local-ci-trusted-signers.json ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 })
    writeFileSync(join(root, 'bin/gh'), `#!/bin/bash
echo "gh $*" >> "$CALLS"
case "$*" in
  'repo view '*) echo fixture/repo ;;
  'api repos/fixture/repo/contents/evidence/ui-evidence.json?ref='*) [[ "$FAIL_STEP" != manifest ]] && echo "$UI_EVIDENCE" ;;
  'issue view '*) [[ "$FAIL_STEP" != issue ]] ;;
  'pr view '*'--json body'*) [[ "$FAIL_STEP" != body ]] && cat "$REMOTE_BODY" ;;
  'pr view '*) echo "$PR_META" ;;
  'pr create '*|'pr merge '*) [[ "$FAIL_STEP" != remote ]] ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 })
    const calls = join(root, 'calls')
    writeFileSync(calls, '')
    const candidate = mode === 'merge' ? remoteBody : body
    const uiEvidence = { head: sha, comparison: comparisonUrl, h5: h5Url, recording: candidate.includes(recording) ? videoUrl : null }
    let recorded
    if (photo) {
      const originalBytes = photo.original ? readFileSync(photo.original) : Buffer.from('fixture registered photo bytes')
      const actualBytes = photo.replacement ? readFileSync(photo.replacement) : originalBytes
      const digest = createHash('sha256').update(originalBytes).digest('hex')
      const key = generateKeyPairSync('ed25519')
      writeFileSync(join(root, 'private.pem'), key.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
      const policy = photo.original
        ? JSON.parse(readFileSync(new URL('../../.github/photo-acceptance-sources.json', import.meta.url)))
        : { defaultCase: photoCase, sources: { [photoCase]: digest } }
      writeFileSync(join(root, '.github/photo-acceptance-sources.json'), JSON.stringify(policy))
      writeFileSync(join(root, '.github/local-ci-trusted-signers.json'), JSON.stringify({ version: 1, signers: [{
        id: 'fixture', repositories: ['fixture/repo'], scopes: ['partial'], runners: ['fixture-runner'],
        notBefore: new Date(Date.now() - 60_000).toISOString(),
        notAfter: new Date(Date.now() + 8 * 86400_000).toISOString(),
        publicKey: key.publicKey.export({ type: 'spki', format: 'pem' }),
      }] }))
      const filename = 'input' + extname(photo.replacement ?? photo.original ?? 'fixture.png')
      writeFileSync(join(root, filename), actualBytes)
      recorded = spawnSync(process.execPath, ['--input-type=module', '-e', `
        import assert from 'node:assert/strict'
        import { createHash } from 'node:crypto'
        import { uploadRegisteredPhoto } from './scripts/photo-source-evidence.mjs'
        const origin = 'http://127.0.0.1:5010'
        const reply = { url: () => origin + '/api/student/photo-study/batches/demo/pages',
          request: () => ({ method: () => 'POST' }), ok: () => process.env.UPLOAD_FAILED !== '1',
          json: async () => ({ data: { uploadedPageId: 'recorded-photo-page' } }) }
        let uploaded
        const page = { url: () => origin + '/student/photo-study',
          waitForResponse: async accepts => { assert.equal(accepts(reply), true); return reply } }
        const input = { setInputFiles: async file => {
          uploaded = createHash('sha256').update(file.buffer).digest('hex')
          console.error('浏览器接收原图字节')
        } }
        const proof = await uploadRegisteredPhoto(page, input, { imagePath: process.env.PHOTO_INPUT,
          repository: 'fixture/repo', head: process.env.PHOTO_HEAD })
        assert.equal(uploaded, proof.imageSha256)
        console.log(JSON.stringify(proof))
      `], { cwd: root, encoding: 'utf8', env: { ...process.env, PATH: `${root}/bin:${process.env.PATH}`,
        CALLS: calls, LOCAL_CI_RUNNER_ID: 'fixture-runner', LOCAL_CI_SIGNER_ID: 'fixture',
        LOCAL_CI_SIGNING_KEY_FILE: join(root, 'private.pem'), PHOTO_HEAD: photo.head ?? sha, PHOTO_INPUT: filename,
        UPLOAD_FAILED: photo.uploadFailed ? '1' : '' } })
      if (recorded.status === 0) {
        uiEvidence.photoSource = { ...JSON.parse(recorded.stdout), ...photo.alter }
      }
    }
    const args = mode === 'create' ? ['create', 'Release', join(root, 'body.md')] : ['merge', '123', ...(mergeCheck ? ['--check'] : [])]
    const result = spawnSync('bash', ['scripts/verified-pr.sh', ...args, ...extraArgs], {
      cwd: root, encoding: 'utf8', env: { ...process.env, PATH: `${root}/bin:${process.env.PATH}`, CALLS: calls, CHANGED_FILES: join(root, 'changed-files'), REMOTE_BODY: join(root, 'remote-body.md'), FAIL_STEP: '', UI_EVIDENCE: Buffer.from(JSON.stringify(uiEvidence)).toString('base64'), PR_META: JSON.stringify({headRefOid: sha, baseRefName:'main', state:'OPEN', isDraft:false, isCrossRepository:false}), ...overrides },
    })
    return { ...result, calls: readFileSync(calls, 'utf8'), recorded }
  } finally { rmSync(root, { recursive: true, force: true }) }
}
test('clean task branch creates PR without running or claiming CI', () => {
  const result = run('create')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.calls, / push origin codex\/fixture/)
  assert.match(result.calls, /^gh pr create --repo fixture\/repo --base main --head codex\/fixture --title Release --body-file [^\s]+$/m)
  assert.doesNotMatch(result.calls, /--draft|local-ci|publish|pr-agent-review/)
})
test('create --draft passes the flag to gh after the usual checks and push', () => {
  const result = run('create', { body: interactionBody, files: [backendSource], extraArgs: ['--draft'] })
  assert.equal(result.status, 0, result.stderr)
  const calls = result.calls.split('\n')
  const issue = calls.findIndex(call => call.startsWith('gh issue view 1283 '))
  const evidence = calls.findIndex(call => call.startsWith('gh api repos/fixture/repo/contents/evidence/ui-evidence.json?ref='))
  const push = calls.findIndex(call => / push origin codex\/fixture$/.test(call))
  const create = calls.findIndex(call => /^gh pr create --repo fixture\/repo --base main --head codex\/fixture --title Release --body-file \S+ --draft$/.test(call))
  assert.ok(issue >= 0 && evidence > issue && push > evidence && create > push, result.calls)
  assert.equal(calls.filter(call => call.includes('--draft')).length, 1)
})

test('unknown or repeated arguments are rejected before git or gh runs', () => {
  for (const [mode, extraArgs, mergeCheck] of [
    ['create', ['--check'], false],
    ['create', ['--draft', '--draft'], false],
    ['merge', ['--draft'], false],
    ['merge', ['--draft'], true],
  ]) {
    const result = run(mode, { extraArgs, mergeCheck })
    assert.equal(result.status, 2, result.stderr)
    assert.match(result.stderr, /用法/)
    assert.equal(result.calls, '')
  }
})

test('draft creation stops at the same association, evidence and push checks', () => {
  for (const [options, expected, mayReachPush] of [
    [{ body: 'Unlinked change' }, /PR 正文必须明确关联 Issue/, false],
    [{ FAIL_STEP: 'issue' }, /gh issue view 1083 /, false],
    [{ files: [backendSource] }, /UI 验收/, false],
    [{ FAIL_STEP: 'push' }, / push origin codex\/fixture/, true],
  ]) {
    const result = run('create', { ...options, extraArgs: ['--draft'] })
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stderr + result.calls, expected)
    assert.equal(/ push origin /.test(result.calls), mayReachPush)
    assert.doesNotMatch(result.calls, /gh pr create /)
  }
})

test('draft PRs are rejected by merge and merge --check', () => {
  const PR_META = JSON.stringify({ headRefOid: sha, baseRefName: 'main', state: 'OPEN', isDraft: true, isCrossRepository: false })
  for (const mergeCheck of [false, true]) {
    const result = run('merge', { PR_META, mergeCheck })
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stderr, /非草稿/)
    assert.doesNotMatch(result.calls, /gh pr merge /)
    assert.doesNotMatch(result.stdout, /合并前检查通过/)
  }
})

test('dirty branch, failed push or missing issue cannot create PR', () => {
  for (const step of ['dirty', 'fetch', 'issue', 'push']) {
    const result = run('create', { FAIL_STEP: step })
    assert.notEqual(result.status, 0, step)
    assert.doesNotMatch(result.calls, /gh pr create /)
  }
})
test('merge pins exact head and rejects stale or unrelated PRs', () => {
  const result = run('merge')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.calls, new RegExp(`gh pr merge 123 --repo fixture/repo --merge --match-head-commit ${sha}`))
  assert.doesNotMatch(result.calls, /local-ci|publish|pr-agent-review/)
  for (const override of [{headRefOid:'b'.repeat(40)}, {baseRefName:'other'}, {state:'MERGED'}, {isDraft:true}, {isCrossRepository:true}]) {
    const bad = run('merge', { PR_META: JSON.stringify({headRefOid:sha,baseRefName:'main',state:'OPEN',isDraft:false,isCrossRepository:false,...override}) })
    assert.notEqual(bad.status, 0)
    assert.doesNotMatch(bad.calls, /gh pr merge /)
  }
  for (const step of ['dirty','stale','body']) {
    const bad = run('merge', { FAIL_STEP: step })
    assert.notEqual(bad.status, 0, step)
    assert.doesNotMatch(bad.calls, /gh pr merge /)
  }
})

test('creates visual and interaction PRs and accepts explicit no-visible-change reasoning', () => {
  for (const body of [visualBody, interactionBody, noVisibleBody]) {
    const result = run('create', { files: [uiFile], body })
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.calls, / push origin codex\/fixture/)
    assert.match(result.calls, /gh pr create /)
  }
  const unrelated = run('create', { files: ['frontend/test/ui.spec.mjs', 'frontend/src/components/README.md', 'docs/local-ci.md'] })
  assert.equal(unrelated.status, 0, unrelated.stderr)
})

test('incomplete or stale evidence blocks before push even when markup appears elsewhere', () => {
  const cases = [
    [nonUiBody, /UI 验收/],
    [visualBody.replace(/^.*对照图.*\n/m, '') + '\n## 备注\n![图](https://example.com/before.png)\n', /对照图/],
    [visualBody.replace(/^.*对照图.*\n/m, line => `~~~md\n${line}~~~\n`), /对照图/],
    [visualBody.replace(/^.*H5.*\n/m, line => `<!--\n${line}-->\n`), /H5/],
    [visualBody.replace(sha, 'b'.repeat(40)), /版本/],
    [visualBody.replace(/^.*环境.*\n/m, ''), /环境/],
    [visualBody.replace('类型：视觉', '类型：交互'), /录屏/],
    [interactionBody.replace(videoUrl, h5Url), /不同/],
    [visualBody.replace(/^.*证据清单.*\n/m, ''), /证据清单/],
    [visualBody.replace(h5Url, 'https://example.com/mutable-preview'), /固定提交/],
    [visualBody.replace(comparisonUrl, evidenceBase + 'other.png?raw=true'), /证据清单不符/],
    [noVisibleBody.replace(/^.*原因.*\n/m, ''), /原因/],
  ]
  for (const [body, message] of cases) {
    const result = run('create', { files: [uiFile], body })
    assert.notEqual(result.status, 0, body)
    assert.match(result.stderr, message)
    assert.doesNotMatch(result.calls, / push |gh pr create /)
  }
  const frontendBuildChange = run('create', { files: ['frontend/tsconfig.json'] })
  assert.notEqual(frontendBuildChange.status, 0)
  assert.match(frontendBuildChange.stderr, /UI 验收/)
  assert.doesNotMatch(frontendBuildChange.calls, / push |gh pr create /)
  const unreadableDiff = run('create', { FAIL_STEP: 'diff' })
  assert.notEqual(unreadableDiff.status, 0)
  assert.doesNotMatch(unreadableDiff.calls, / push |gh pr create /)
})

test('merge rechecks the current remote PR body and declared backend-induced interaction', () => {
  const result = run('merge', { files: [uiFile], body: nonUiBody, remoteBody: interactionBody })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.calls, /gh pr merge /)
  for (const [files, remoteBody] of [
    [[uiFile], visualBody.replace(/^.*H5.*\n/m, '')],
    [[backendSource], interactionBody.replace(recording, '')],
  ]) {
    const bad = run('merge', { files, body: interactionBody, remoteBody })
    assert.notEqual(bad.status, 0)
    assert.doesNotMatch(bad.calls, /gh pr merge /)
  }
})

test('backend source also requires a declaration for the exact head before create or merge', () => {
  for (const mode of ['create', 'merge']) {
    for (const [body, error] of [[nonUiBody, /UI 验收/], [noVisibleBody.replace(sha, 'b'.repeat(40)), /版本/]]) {
      const bad = run(mode, { files: [backendSource], body })
      assert.notEqual(bad.status, 0, mode)
      assert.match(bad.stderr, error)
      assert.doesNotMatch(bad.calls, / push |gh pr create |gh pr merge /)
    }
    const accepted = run(mode, { files: [backendSource], body: noVisibleBody })
    assert.equal(accepted.status, 0, accepted.stderr)
    assert.match(accepted.calls, new RegExp('gh pr ' + mode + ' '))
  }
})


test('pre-push and pre-merge both reject evidence pinned to an earlier PR head', () => {
  const prior = { head: 'd'.repeat(40), comparison: comparisonUrl, h5: h5Url, recording: null }
  const UI_EVIDENCE = Buffer.from(JSON.stringify(prior)).toString('base64')
  for (const mode of ['create', 'merge']) {
    const result = run(mode, { body: visualBody, files: [uiFile], UI_EVIDENCE })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /证据清单属于其他提交/)
    assert.doesNotMatch(result.calls, / push |gh pr create |gh pr merge /)
  }
})

test('photo PR merge needs a fresh, signed receipt and creation can proceed before acceptance', () => {
  const create = run('create', { files: [photoFile], body: interactionBody })
  assert.equal(create.status, 0, create.stderr)
  const check = (photo, body = interactionBody) => run('merge', { files: [photoFile], body, photo })
  const passed = check({})
  assert.equal(passed.recorded.status, 0, passed.recorded.stderr)
  assert.equal(passed.status, 0, passed.stderr)
  assert.match(passed.calls, /gh pr merge /)

  const noVisible = noVisibleBody + `- 证据清单：${evidenceBase}ui-evidence.json\n`
  for (const [photo, body, message] of [
    [undefined, interactionBody, /缺少当前 PR head 的原图验收回执/],
    [undefined, noVisible, /缺少当前 PR head 的原图验收回执/],
    [{ head: 'b'.repeat(40) }, interactionBody, /缺少当前 PR head 的原图验收回执/],
    [{ alter: { uploadedPageId: 'substituted-page' } }, interactionBody, /签名无效/],
    [{ alter: { imageSha256: 'a'.repeat(64) } }, interactionBody, /SHA-256 与登记原图不一致/],
    [{ uploadFailed: true }, interactionBody, /缺少当前 PR head 的原图验收回执/],
  ]) {
    const stopped = check(photo, body)
    assert.notEqual(stopped.status, 0)
    assert.match(stopped.stderr, message)
    assert.doesNotMatch(stopped.calls, /gh pr merge /)
  }
})

const realOriginal = process.env.XIANGYANG_TEST_REAL_PHOTO23
const synthetic07 = process.env.XIANGYANG_TEST_SYNTHETIC_PHOTO07
test('registered WeChat 23 passes the merge gate while synthetic 07 stops before upload', {
  skip: !(realOriginal && synthetic07),
}, () => {
  const check = photo => run('merge', { files: [photoFile], body: interactionBody, photo })
  const actual = check({ original: realOriginal })
  assert.equal(actual.recorded.status, 0, actual.recorded.stderr)
  assert.equal(actual.status, 0, actual.stderr)
  assert.match(actual.calls, /gh pr merge /)

  const substituted = check({ original: realOriginal, replacement: synthetic07 })
  assert.notEqual(substituted.recorded.status, 0)
  assert.match(substituted.recorded.stderr, /实际上传文件的 SHA-256 与登记原图不一致/)
  assert.doesNotMatch(substituted.recorded.stderr, /浏览器接收原图字节/)
  assert.notEqual(substituted.status, 0)
  assert.doesNotMatch(substituted.calls, /gh pr merge /)
})

test('merge --check runs the same gate without changing remote state', () => {
  const options = { files: [photoFile], body: interactionBody, mergeCheck: true }
  const missing = run('merge', options)
  assert.notEqual(missing.status, 0)
  assert.match(missing.stderr, /缺少当前 PR head 的原图验收回执/)
  const valid = run('merge', { ...options, photo: {} })
  assert.equal(valid.status, 0, valid.stderr)
  assert.match(valid.stdout, /合并前检查通过/)
  assert.doesNotMatch(missing.calls + valid.calls, /--match-head-commit/)
})
