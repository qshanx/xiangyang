import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

test('deployment keeps enough dated PM2 output to audit a 30-day compatibility window', () => {
  const pm2Config = readFileSync(join(process.cwd(), '../deploy-package/deploy/pm2.config.js'), 'utf8')
  const retention = readFileSync(join(process.cwd(), '../deploy-package/deploy/enable-pm2-log-retention.sh'), 'utf8')

  assert.match(pm2Config, /out_file:\s*'\.\/logs\/out\.log'/)
  assert.match(pm2Config, /log_date_format:\s*'YYYY-MM-DD HH:mm:ss'/)
  assert.match(retention, /pm2 install pm2-logrotate/)
  assert.match(retention, /pm2-logrotate:retain 180/)
  assert.match(retention, /pm2-logrotate:rotateInterval '0 0 \* \* \*'/)
  assert.match(retention, /pm2-logrotate:compress true/)
})
