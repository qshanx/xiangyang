import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('domestic frontend release is a fixed static-only target', () => {
  const target = source('../../deploy/scripts/deploy-target.sh')
  const release = source('../../deploy/scripts/deploy-domestic-frontend.sh')
  const bootstrap = source('../../deploy/server-bootstrap/domestic-release.sh')
  const workflow = source('../../.github/workflows/deploy-domestic-frontend.yml')
  const publicContract = 'backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts'
  const agentContract = 'backend/src/learning-core/public/v1/coach-agent-ui.ts'
  const diagramRenderer = 'backend/src/learning-core/coach-agent/diagram'
  const photoAgentContract = 'backend/src/student/photo-study/photo-agent-contract.ts'
  const photoChoiceOptions = 'backend/src/student/photo-study/photo-choice-options.ts'

  assert.match(target, /domestic-frontend\)/)
  assert.match(target, /deploy-domestic-frontend\.sh/)
  assert.match(bootstrap, /"\$TARGET" != domestic && "\$TARGET" != domestic-frontend/)
  assert.match(bootstrap, /\^\[0-9a-f\]\{40\}\$/)
  assert.match(bootstrap, /latest_main_sha="\$\(git -C "\$SOURCE_DIR" rev-parse origin\/main\)"/)
  assert.match(bootstrap, /"\$DEPLOY_SHA" != "\$latest_main_sha"/)
  assert.match(release, /PUBLIC_FRONTEND_DIR/)
  assert.match(release, /frontend-dist/)
  assert.match(release, /public-frontend-dist/)
  assert.match(release, /local-ci-build\.mjs" frontend .* --install/)
  assert.match(release, /release-artifact\.mjs" extract .* domestic-frontend/)
  assert.match(source('../../scripts/local-ci-build.mjs'), /execFileSync\('npm', \['ci'/)
  assert.match(source('../../scripts/local-ci-build.mjs'), /execFileSync\('npm', \['run', 'build'\]/)
  assert.match(release, /dist\.next/)
  assert.match(release, /trap rollback EXIT/)
  assert.match(release, /trap 'exit 1' HUP INT QUIT TERM/)
  assert.match(release, /had_frontend_dist/)
  assert.match(release, /had_public_frontend_dist/)
  const publicTypeArchive = /^[ \t]*git -C "\$PROJECT_DIR" archive "\$DEPLOY_SHA" frontend backend\/src\/learning-core\/learning-report\/public\/v1\/learning-report\.interface\.ts backend\/src\/learning-core\/public\/v1\/coach-agent-ui\.ts backend\/src\/learning-core\/coach-agent\/diagram backend\/src\/student\/photo-study\/photo-agent-contract\.ts backend\/src\/student\/photo-study\/photo-choice-options\.ts > "\$archive_file"$/m
  assert.match(release, publicTypeArchive)
  assert.match(release, /^[ \t]*archive_file="\$release_dir\/\.frontend-source\.tar"$/m)
  assert.match(release, /^[ \t]*tar -xf "\$archive_file" -C "\$release_dir"$/m)
  assert.match(release, /^[ \t]*rm -f "\$archive_file"$/m)
  assert.doesNotMatch(release.replace(publicTypeArchive, ''), /backend\//)
  assert.match(release, /git -C "\$PROJECT_DIR" archive "\$DEPLOY_SHA" frontend backend\/src\/learning-core\/learning-report\/public\/v1\/learning-report\.interface\.ts/)
  assert.deepEqual(release.match(/backend\/(?:[\w.-]+\/)*[\w.-]+/g), [publicContract, agentContract, diagramRenderer, photoAgentContract, photoChoiceOptions])
  assert.match(release, /deploy\/targets\/domestic-production\.env/)
  assert.doesNotMatch(release, /backend\/\.env|frontend\/\.env/)
  assert.doesNotMatch(release, /prisma/)
  assert.doesNotMatch(release, /pm2/)
  assert.doesNotMatch(release, /systemctl|docker|service\b/i)
  assert.doesNotMatch(release, /pg_dump|pg_restore|postgres/i)
  assert.doesNotMatch(release, /retry-all-errors/)
  assert.match(workflow, /commit_sha/)
  assert.match(workflow, /domestic-frontend/)
  assert.match(workflow, /bash scripts\/require-successful-ci\.sh/)
  assert.doesNotMatch(workflow, /npm run test:ci|npm run build/)
  assert.match(workflow, /非法 Git SHA/)
  assert.doesNotMatch(workflow, /xiangyang-release domestic '\$DEPLOY_SHA'/)
})

test('domestic releases retain cached Vite chunks while replacing the entry', () => {
  const scripts = [
    source('../../deploy/scripts/deploy-domestic.sh'),
    source('../../deploy/scripts/deploy-domestic-frontend.sh'),
  ]

  for (const script of scripts) {
    assert.match(script, /stage_frontend_dist\(\)/)
    assert.match(script, /cp -a "\$current" "\$next"/)
    assert.match(script, /cp -a "\$release_dir\/frontend\/dist\/\." "\$next\/"/)
  }
})
