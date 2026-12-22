import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { changes } from './local-ci-plan.mjs'
import { componentCovers, moduleBrowserTests, moduleComponents, normalizeComponents } from './local-ci-modules.mjs'
import { revokedComponents, proofEnvironment, verifyCurrentProof, desktopModeDeclared, desktopProofMode } from './local-ci-proof.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const file = '.runtime/local-ci/coverage.json'
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const covers = (selected, required) => required.every(component =>
  component === 'docs' || selected.some(candidate => componentCovers(candidate, component)))

function requireReleaseBase(proof) {
  const base = process.env.LOCAL_CI_RELEASE_BASE
  if (base && proof.scope !== 'full' && proof.base !== base) throw Error('CI 证明未覆盖当前发布批次基线。')
}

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
      if (plan.desktopOnly !== undefined && typeof plan.desktopOnly !== 'boolean') throw Error('桌面 CI 计划标识无效。')
      if (plan.desktopOnly && (plan.scope !== 'partial' || !desktopModeDeclared())) throw Error('桌面 CI 只能在明确声明的部分检查模式下签发。')
      if (desktopModeDeclared() && !plan.desktopOnly) throw Error('桌面模式的检查计划必须明确标注手机未执行。')
      if (plan.desktopOnly) {
        const report = dirname(process.argv[3]), log = join(report, 'core-learning-desktop-postgres.log'), summary = join(report, 'summary.txt')
        if (!existsSync(log) || !existsSync(summary) || !readFileSync(log, 'utf8').includes('DESKTOP_ONLY_MOBILE_NOT_RUN') || !/^PASS core-learning-desktop-postgres \(\d+s\)$/m.test(readFileSync(summary, 'utf8'))) throw Error('桌面 CI 缺少实际通过的桌面数据库浏览器检查及手机未执行标记。')
      }
      if (plan.components?.includes('frontend-browser-files') && (!plan.browserFiles?.length || plan.browserFiles.some((_, i) => !existsSync(join(dirname(process.argv[3]), `browser-file-${i}.log`))))) throw Error('单文件 CI 缺少执行日志。')
      if (plan.desktopOnly || plan.components?.includes('frontend-browser-files')) {
        const { verifyDesktopViewports } = await import('../frontend/test/desktop-cases.mjs')
        const report = dirname(process.argv[3])
        const summary = readFileSync(join(report, 'summary.txt'), 'utf8')
        const verifyStage = (stage, files) => {
          if (!new RegExp(`^PASS ${stage} \\(\\d+s\\)$`, 'm').test(summary)) throw Error('缺少通过记录：' + stage)
          verifyDesktopViewports(readFileSync(join(report, stage + '.log'), 'utf8'), files)
        }
        if (plan.components.includes('frontend-browser-files')) {
          plan.browserFiles.forEach((file, index) => verifyStage('browser-file-' + index, [file]))
        }
        if (plan.desktopOnly) {
          const suites = read(new URL('./core-learning-suites.json', import.meta.url))
          const root = fileURLToPath(new URL('../', import.meta.url))
          const modules = plan.components.filter(c => c.startsWith('frontend-') && moduleComponents.includes(c))
          if (plan.components.includes('frontend')) verifyStage('browser', [
            ...suites.browser.filter(file => !/^test\/mobile[-.]/i.test(file)), ...moduleBrowserTests('frontend-student-learning', root),
          ])
          if (modules.length) verifyStage('student-learning-browser', modules.flatMap(c => moduleBrowserTests(c, root)))
          verifyStage('core-learning-desktop-postgres', [
            ...suites['browser-postgres'], 'photo-page-agent.browser.postgres.integration.spec.ts',
            'photo-page-agent-desktop-e2e.browser.postgres.integration.spec.ts',
          ])
          for (const file of readdirSync(report).filter(f => /^(?:frontend.*|.*browser.*)\.log$/.test(f))) {
            verifyDesktopViewports(readFileSync(join(report, file), 'utf8'), [])
          }
        }
      }
      const checks = plan.components?.includes('frontend-browser-files') ? ['frontend-browser-files'] : plan.releaseFlow && existsSync(join(dirname(process.argv[3]), 'release-flow.log')) ? ['release-flow'] : []
      if (plan.configGroup && existsSync(join(dirname(process.argv[3]), `config-${plan.configGroup}.log`))) {
        const required = changes(base, 'record-config-group')
        const summary = readFileSync(join(dirname(process.argv[3]), 'summary.txt'), 'utf8')
        if (required.configGroup !== plan.configGroup || !new RegExp(`^PASS config-${plan.configGroup} \\(\\d+s\\)$`, 'm').test(summary)) throw Error('配置细组与真实变更或通过日志不一致。')
        if (plan.configGroup === 'textbook' && !/^PASS configuration-postgres \([0-9]+s\)$/m.test(summary)) throw Error('教材配置缺少数据库检查。')
        checks.push(`config-group:${plan.configGroup}`)
      }
      if (plan.configGroup && !checks.some(check => check.startsWith('config-group:')) && !/^PASS configuration \([0-9]+s\)$/m.test(readFileSync(join(dirname(process.argv[3]), 'summary.txt'), 'utf8'))) throw Error('配置细组缺少通过记录。')
      if (plan.desktopOnly) checks.push('desktop-only', 'mobile-not-run')
      writeFileSync(file, JSON.stringify({ sha: git('rev-parse', 'HEAD'), tree: git('rev-parse', 'HEAD^{tree}'),
        node: process.version, scope: plan.scope, components: plan.components, base, environment: proofEnvironment(),
        checks: checks.length ? checks : undefined,
        browserFiles: plan.browserFiles, reuseContext: !plan.desktopOnly && /^[a-f0-9]{64}$/.test(process.env.LOCAL_CI_TREE_REUSE_CONTEXT || '') ? process.env.LOCAL_CI_TREE_REUSE_CONTEXT : undefined }))
      break
    }
    case 'restore': {
      if (git('status', '--porcelain', '--untracked-files=normal')) throw Error('只能在干净工作区恢复证明。')
      if (revokedComponents() !== null) throw Error('共享 CI 证明已撤销，不能恢复。')
      const proof = verifyCurrentProof()
      requireReleaseBase(proof)
      if (desktopProofMode(proof.scope, proof.checks) !== (desktopModeDeclared() ? 'desktop-only' : 'standard')) throw Error('CI 证明与请求的桌面模式不一致。')
      if (!Array.isArray(proof.components) || !proof.components.length || (proof.components.includes('frontend-browser-files') && (!(proof.checks || []).includes('frontend-browser-files') || !Array.isArray(proof.browserFiles) || !proof.browserFiles.length))) throw Error('缺少单文件覆盖明细，不能恢复。')
      if (proof.scope !== 'full') {
        if (!proof.base || proof.components.includes('full')) throw Error('部分证明缺少有效基线。')
        const required = changes(proof.base, 'restore')
        const groups = (proof.checks || []).filter(check => check.startsWith('config-group:'))
        if (required.blocked || !covers(proof.components, required.components)
          || groups.length > 1 || groups.length === 1 && groups[0] !== `config-group:${required.configGroup}`
          || (proof.checks || []).includes('release-flow') && !required.releaseFlow
          || proof.components.includes('frontend-browser-files') && JSON.stringify(proof.browserFiles) !== JSON.stringify(required.browserFiles)) throw Error('共享证明不能覆盖当前变更。')
      } else if (JSON.stringify(proof.components) !== '["full"]') throw Error('完整证明范围无效。')
      const coverage = { sha:proof.sha, tree:proof.tree, node:process.version, scope:proof.scope, components:proof.components, base:proof.base, environment:proof.environment, checks:proof.checks, browserFiles:proof.browserFiles, reuseContext:proof.reuseContext, reusedFrom:proof.reusedFrom }
      mkdirSync(dirname(file), { recursive:true })
      writeFileSync(file, JSON.stringify(coverage))
      writeFileSync('.runtime/local-ci/scope', proof.scope + '\n')
      writeFileSync('.runtime/local-ci/success', `${proof.sha} ${process.version}\n`)
      console.log(`恢复已有 CI 证明：${proof.sha}；原始阶段日志仍保留在原工作区（如存在）。`)
      break
    }
    case 'verify': {
      if (revokedComponents() !== null) throw Error('共享 CI 证明已撤销，请重新运行本地 CI。')
      const shared = verifyCurrentProof()
      const proof = read(file)
      requireReleaseBase(shared)
      requireReleaseBase(proof)
      if (proof.sha !== git('rev-parse', 'HEAD') || proof.tree !== git('rev-parse', 'HEAD^{tree}')
        || proof.node !== process.version || proof.scope !== readFileSync('.runtime/local-ci/scope', 'utf8').trim()
        || proof.environment !== proofEnvironment()) {
        throw Error('CI 证明与当前提交、代码树或运行环境不一致。')
      }
      if (desktopProofMode(proof.scope, proof.checks) === 'invalid' || desktopProofMode(proof.scope, proof.checks) !== desktopProofMode(shared.scope, shared.checks)) throw Error('CI 本地覆盖范围与共享证明不一致。')
      if (proof.scope === 'full' && proof.components.length === 1 && proof.components[0] === 'full') break
      if (!proof.base || proof.components.includes('full')) throw Error('部分 CI 证明缺少有效基线或组件。')
      const required = changes(proof.base, 'coverage')
      const groupChecks = (proof.checks || []).filter(check => check.startsWith('config-group:'))
      const sharedGroups = (shared.checks || []).filter(check => check.startsWith('config-group:'))
      if ((groupChecks.length || sharedGroups.length) && (groupChecks.length !== 1 || groupChecks[0] !== `config-group:${required.configGroup}` || JSON.stringify(groupChecks) !== JSON.stringify(sharedGroups))) throw Error('配置细组证明未覆盖当前变更。')
      if (!covers(proof.components, required.components)) throw Error('CI 证明未覆盖当前代码树所需组件。')
      if (required.browserFiles?.length && proof.components.includes('frontend-browser-files') && JSON.stringify(proof.browserFiles) !== JSON.stringify(required.browserFiles)) throw Error('单文件 CI 证明与实际变更文件不一致。')
      break
    }
    default: throw Error('Use select, record, restore or verify')
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 2
}
