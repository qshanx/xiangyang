import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  defaultLocalStagingPorts,
  localStagingTarget,
  managedLocalStaging,
  managedStagingPaths,
  parseLocalStagingPorts,
  verifyManagedStagingDatabase,
} from './local-staging.mjs'
import { target } from './target.mjs'

const defaultTargetOptions = {
  ports: defaultLocalStagingPorts,
  backendSource: 'DATABASE_URL=postgresql://xiangyang_staging@127.0.0.1:55433/xiangyang_staging\n',
  realpathSync: path => path,
}

test('local staging ports only accept the declared numeric overrides', () => {
  assert.deepEqual(parseLocalStagingPorts(''), defaultLocalStagingPorts)
  assert.deepEqual(parseLocalStagingPorts('LOCAL_STAGING_PG_PORT=55437\nLOCAL_STAGING_BACKEND_PORT="3012"\nexport LOCAL_STAGING_FRONTEND_PORT=5182\n'), {
    postgres: 55437,
    backend: 3012,
    frontend: 5182,
  })
  assert.throws(() => parseLocalStagingPorts('LOCAL_STAGING_BACKEND_PORT=3012; curl example.test'))
  assert.throws(() => parseLocalStagingPorts('LOCAL_STAGING_FRONTEND_PORT=80'))
  assert.throws(() => parseLocalStagingPorts('LOCAL_STAGING_PG_PORT=55437\nLOCAL_STAGING_PG_PORT=55438'))
})

test('local target and account API endpoint use one paired managed staging configuration', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'xiangyang-e2e-staging-'))
  const staging = join(temp, '.local-staging')
  const backendEnv = join(staging, 'backend.env')
  await mkdir(staging)
  await writeFile(join(staging, 'instance.env'), 'LOCAL_STAGING_PG_PORT=55437\nLOCAL_STAGING_BACKEND_PORT=3012\nLOCAL_STAGING_FRONTEND_PORT=5182\n')
  await writeFile(backendEnv, 'DATABASE_URL=postgresql://xiangyang_staging@127.0.0.1:55437/xiangyang_staging?schema=public\n')
  t.after(() => rm(temp, { recursive: true, force: true }))

  const env = { E2E_STAGING_ENV: backendEnv }
  const stagingTarget = await managedLocalStaging(env)
  assert.equal(stagingTarget.baseURL, 'http://127.0.0.1:5182')
  assert.equal(stagingTarget.apiURL, 'http://127.0.0.1:3012')
  assert.deepEqual(stagingTarget.ports, { postgres: 55437, backend: 3012, frontend: 5182 })
  const selected = target(env)
  assert.equal(selected.baseURL, stagingTarget.baseURL)
  assert.equal(selected.apiURL, stagingTarget.apiURL)
  assert.throws(() => target({ ...env, E2E_BASE_URL: 'http://127.0.0.1:5181' }))
})

test('only a managed local staging path and matching isolated database are accepted', () => {
  assert.throws(() => managedStagingPaths({ E2E_STAGING_ENV: '/tmp/backend.env' }))
  assert.throws(() => managedStagingPaths({ E2E_STAGING_ENV: '/tmp/.local-staging/other.env' }))
  const ports = { postgres: 55437, backend: 3012, frontend: 5182 }
  assert.doesNotThrow(() => verifyManagedStagingDatabase('DATABASE_URL=postgresql://xiangyang_staging@127.0.0.1:55437/xiangyang_staging\n', ports))
  assert.throws(() => verifyManagedStagingDatabase('DATABASE_URL=postgresql://xiangyang_staging@localhost:55437/xiangyang_staging\n', ports))
  assert.throws(() => verifyManagedStagingDatabase('DATABASE_URL=postgresql://xiangyang_staging@127.0.0.1:55437/other\n', ports))
  assert.throws(() => verifyManagedStagingDatabase('DATABASE_URL=postgresql://xiangyang_staging@127.0.0.1:55433/xiangyang_staging\n', ports))
  assert.throws(() => localStagingTarget({}, { ...defaultTargetOptions, ports, backendSource: 'DATABASE_URL=postgresql://xiangyang_staging@localhost:55437/xiangyang_staging\n' }))
  assert.throws(() => localStagingTarget({}, { ...defaultTargetOptions, ports, realpathSync: () => '/tmp/unmanaged/backend.env' }))
  assert.deepEqual(localStagingTarget({}, { ...defaultTargetOptions, ports, backendSource: 'DATABASE_URL=postgresql://xiangyang_staging@127.0.0.1:55437/xiangyang_staging\n' }), {
    baseURL: 'http://127.0.0.1:5182',
    apiURL: 'http://127.0.0.1:3012',
    ports,
  })
})
