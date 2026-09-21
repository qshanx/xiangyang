import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const audit = resolve('scripts/audit-release-protection.sh')
const repo = 'fixture/repo'

function fixture() {
  return {
    [`repos/${repo}/branches/main/protection`]: {
      required_status_checks: { strict: true, contexts: ['local-ci'] },
      required_pull_request_reviews: {}, enforce_admins: { enabled: true },
      allow_force_pushes: { enabled: false }, allow_deletions: { enabled: false },
    },
    [`repos/${repo}/rulesets`]: [{ id: 1 }],
    [`repos/${repo}/rulesets/1`]: {
      target: 'tag', enforcement: 'active', bypass_actors: [],
      conditions: { ref_name: { include: ['refs/tags/release-*'], exclude: [] } },
      rules: [{ type: 'deletion' }, { type: 'non_fast_forward' }],
    },
    [`repos/${repo}/environments`]: { environments: [{ name: 'production' }] },
    [`repos/${repo}/environments/production`]: {
      protection_rules: [{
        type: 'required_reviewers',
        reviewers: [{ type: 'User', reviewer: { id: 7, login: 'reviewer' } }],
      }],
      deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
      can_admins_bypass: false,
    },
    [`repos/${repo}/environments/production/deployment-branch-policies?per_page=100`]: {
      total_count: 1, branch_policies: [{ id: 9, name: 'release-*', type: 'tag' }],
    },
    [`repos/${repo}/actions/permissions`]: { allowed_actions: 'all', sha_pinning_required: false },
  }
}

function run(mutate = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'xiangyang-protection-audit-'))
  try {
    const responses = fixture()
    mutate(responses)
    const responsesPath = join(root, 'responses.json')
    writeFileSync(responsesPath, JSON.stringify(responses))
    writeFileSync(join(root, 'gh'), `#!/usr/bin/env node
const { readFileSync } = require('node:fs')
const responses = JSON.parse(readFileSync(process.env.MOCK_GH_RESPONSES, 'utf8'))
const endpoint = process.argv.at(-1)
if (!(endpoint in responses)) process.exit(2)
process.stdout.write(JSON.stringify(responses[endpoint]))
`, { mode: 0o755 })
    return spawnSync('bash', [audit, repo], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${root}:${process.env.PATH}`, MOCK_GH_RESPONSES: responsesPath },
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('release protection audit validates tag coverage, bypasses, reviewers and deployment sources', () => {
  const valid = run()
  assert.equal(valid.status, 0, valid.stdout + valid.stderr)

  const cases = [
    ['missing required CI check', responses => {
      delete responses[`repos/${repo}/branches/main/protection`].required_status_checks
    }],
    ['a different required check', responses => {
      responses[`repos/${repo}/branches/main/protection`].required_status_checks.contexts = ['lint']
    }],
    ['stale base allowed', responses => {
      responses[`repos/${repo}/branches/main/protection`].required_status_checks.strict = false
    }],
    ['a similarly named non-release pattern', responses => {
      responses[`repos/${repo}/rulesets/1`].conditions.ref_name.include = ['refs/tags/not-release-*']
    }],
    ['an excluded release pattern', responses => {
      responses[`repos/${repo}/rulesets/1`].conditions.ref_name.exclude = ['refs/tags/release-*']
    }],
    ['a ruleset bypass actor', responses => {
      responses[`repos/${repo}/rulesets/1`].bypass_actors = [{ actor_type: 'Team', actor_id: 1 }]
    }],
    ['a wait timer without required reviewers', responses => {
      responses[`repos/${repo}/environments/production`].protection_rules = [{ type: 'wait_timer', wait_timer: 10 }]
    }],
    ['a deployment source outside release tags', responses => {
      responses[`repos/${repo}/environments/production/deployment-branch-policies?per_page=100`]
        .branch_policies.push({ id: 10, name: 'main', type: 'branch' })
    }],
  ]
  for (const [label, mutate] of cases) {
    const result = run(mutate)
    assert.notEqual(result.status, 0, `${label} must fail the audit\n${result.stdout}${result.stderr}`)
  }
})
