import { localStagingTarget } from './local-staging.mjs'

const productionHost = 'xiangyang.rippa.com'

export function target(env = process.env, options = {}) {
  const mode = env.E2E_TARGET || 'local'
  if (!['local', 'production'].includes(mode)) throw new Error('E2E_TARGET must be local or production')
  const local = mode === 'local' ? localStagingTarget(env, options) : null
  const url = new URL(env.E2E_BASE_URL || (local ? local.baseURL : `https://${productionHost}`))
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('E2E_BASE_URL must be an origin without credentials, path, query or hash')
  if (mode === 'local' && url.origin !== local.baseURL) throw new Error('Local E2E only targets the isolated staging frontend')
  if (mode === 'production' && (url.protocol !== 'https:' || url.hostname !== productionHost || url.port)) throw new Error(`Production E2E only targets https://${productionHost}`)
  const suite = env.E2E_SUITE || 'matrix'
  if (!['smoke', 'matrix'].includes(suite)) throw new Error('E2E_SUITE must be smoke or matrix')
  if (mode === 'production') {
    if (!env.E2E_SUITE) throw new Error('Production E2E requires explicit E2E_SUITE=smoke or matrix')
    if (!/^[a-f0-9]{40}$/i.test(env.E2E_RELEASE_SHA || '')) throw new Error('Production E2E requires E2E_RELEASE_SHA (40-char deployed commit)')
    if (!env.E2E_USERNAME || !env.E2E_PASSWORD) throw new Error('Production E2E requires dedicated E2E_USERNAME and E2E_PASSWORD')
  }
  return { mode, baseURL: url.origin, apiURL: local?.apiURL || `https://${productionHost}`, suite, releaseSha: env.E2E_RELEASE_SHA || null }
}

export const smokeCases = new Set(['wrongbook-math-01', 'wrongbook-math-02', 'wrongbook-biology-03', 'wrongbook-geography-01', 'coach-math-01'])
export function plannedCases(cases, suite) {
  const all = cases.flatMap(c => [`wrongbook-${c.id}`, ...(c.coach ? [`coach-${c.id}`] : [])])
  return suite === 'smoke' ? all.filter(id => smokeCases.has(id)) : all
}

export function verifiedHealth(body) {
  const health = body?.data ?? body
  if (health?.status !== 'operational' || health?.checks?.database !== 'connected') throw new Error('Production health check is not operational')
  return { status: health.status, database: health.checks.database, timestamp: health.timestamp || null }
}
