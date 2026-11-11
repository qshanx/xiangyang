import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { frontendAssetCacheControl } from '../src/frontend-static-cache'

test('hashed frontend assets stay cached while the application shell stays fresh', () => {
  assert.equal(frontendAssetCacheControl('/srv/frontend/dist/assets/index-BAEgLMXd.js'), 'public, max-age=31536000, immutable')
  assert.equal(frontendAssetCacheControl('/srv/frontend/dist/assets/index-B7g_uVSJ.css'), 'public, max-age=31536000, immutable')
  assert.equal(frontendAssetCacheControl('/srv/frontend/dist/index.html'), 'no-cache')
  assert.equal(frontendAssetCacheControl('/srv/frontend/dist/service-worker.js'), 'no-cache')
  assert.equal(frontendAssetCacheControl('/srv/frontend/dist/manifest.webmanifest'), 'no-cache')
  assert.equal(frontendAssetCacheControl('/srv/frontend/dist/icons/xiangyang-192.png'), undefined)

  const main = readFileSync(resolve(__dirname, '../src/main.ts'), 'utf8')
  assert.match(main, /setHeaders\(response, filePath\)/)
  assert.match(main, /frontendAssetCacheControl\(filePath\)/)
  assert.match(main, /frontendAssetCacheControl\(join\(frontendDist, 'index.html'\)\)/)
})
