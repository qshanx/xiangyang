import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { changes } from './local-ci-plan.mjs'
import { componentCovers, normalizeComponents } from './local-ci-modules.mjs'
import { revokedComponents, proofEnvironment, verifyCurrentProof } from './local-ci-proof.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const file = '.runtime/local-ci/coverage.json'
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const covers = (selected, required) => required.every(component =>
  component === 'docs' || selected.some(candidate => componentCovers(candidate, component)))

try {
  switch (process.argv[2]) {
    case 'select': {
      const required = read(0)
      const components = normalizeComponents(process.argv[3].split(','))
      if (required.blocked || !covers(components, required.components)) {
        throw Error(`部分 CI 未覆盖必需范围：${required.reason || required.components.join(',')}；请使用默认自动规划。`)
      }
      console.log(JSON.stringify({ ...required, scope: 'partial', components,
        reason: process.argv[4], explicitSelection: true }))
      break
    }
    case 'record': {
      const plan = read(process.argv[3])
      const base = plan.base ? git('rev-parse', `${plan.base}^{commit}`) : null
      if (!base && plan.scope !== 'full') throw Error('部分 CI 缺少验证基线，不能签发证明。')
      if (plan.components?.includes('frontend-browser-files') && (!plan.browserFiles?.length || plan.browserFiles.some((_, i) => !existsSync(join(dirname(process.argv[3]), `browser-file-${i}.log`))))) throw Error('单文件 CI 缺少执行日志。')
      writeFileSync(file, JSON.stringify({ sha: git('rev-parse', 'HEAD'), tree: git('rev-parse', 'HEAD^{tree}'),
        node: process.version, scope: plan.scope, components: plan.components, base, environment: proofEnvironment(),
        checks: plan.components?.includes('frontend-browser-files') ? ['frontend-browser-files'] : plan.releaseFlow && existsSync(join(dirname(process.argv[3]), 'release-flow.log')) ? ['release-flow'] : undefined,
        browserFiles: plan.browserFiles, reuseContext: /^[a-f0-9]{64}$/.test(process.env.LOCAL_CI_TREE_REUSE_CONTEXT || '') ? process.env.LOCAL_CI_TREE_REUSE_CONTEXT : undefined }))
      break
    }
    case 'verify': {
      if (revokedComponents() !== null) throw Error('共享 CI 证明已撤销，请重新运行本地 CI。')
      verifyCurrentProof()
      const proof = read(file)
      if (proof.sha !== git('rev-parse', 'HEAD') || proof.tree !== git('rev-parse', 'HEAD^{tree}')
        || proof.node !== process.version || proof.scope !== readFileSync('.runtime/local-ci/scope', 'utf8').trim()
        || proof.environment !== proofEnvironment()) {
        throw Error('CI 证明与当前提交、代码树或运行环境不一致。')
      }
      if (proof.scope === 'full' && proof.components.length === 1 && proof.components[0] === 'full') break
      if (!proof.base || proof.components.includes('full')) throw Error('部分 CI 证明缺少有效基线或组件。')
      const required = changes(proof.base, 'coverage')
      if (!covers(proof.components, required.components)) throw Error('CI 证明未覆盖当前代码树所需组件。')
      if (required.browserFiles?.length && proof.components.includes('frontend-browser-files') && JSON.stringify(proof.browserFiles) !== JSON.stringify(required.browserFiles)) throw Error('单文件 CI 证明与实际变更文件不一致。')
      break
    }
    default: throw Error('Use select, record or verify')
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 2
}
