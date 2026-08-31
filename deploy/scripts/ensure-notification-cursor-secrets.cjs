#!/usr/bin/env node

const crypto = require('node:crypto');
const fs = require('node:fs');

const [envPath, backupPath] = process.argv.slice(2);
const keys = ['COLLABORATION_REMINDER_CURSOR_SECRET', 'PARENT_NOTIFICATION_FEED_CURSOR_SECRET'];

if (!envPath || !backupPath) {
  throw new Error('usage: ensure-notification-cursor-secrets.cjs <env-path> <backup-path>');
}

const source = fs.readFileSync(envPath, 'utf8');
const valueFor = (key) => {
  const match = source.match(new RegExp(`^${key}=(.*)$`, 'm'));
  const value = match?.[1].trim();
  return value?.match(/^(['"])(.*)\1$/)?.[2] ?? value;
};
const missing = keys.filter((key) => Buffer.byteLength(valueFor(key) || '', 'utf8') < 32);

if (missing.length === 0) process.exit(0);

fs.copyFileSync(envPath, backupPath, fs.constants.COPYFILE_EXCL);
fs.chmodSync(backupPath, 0o600);
let updated = source;
for (const key of missing) {
  const nextLine = `${key}=${crypto.randomBytes(48).toString('hex')}`;
  const expression = new RegExp(`^${key}=.*$`, 'm');
  updated = expression.test(updated)
    ? updated.replace(expression, nextLine)
    : `${updated}${updated.endsWith('\n') ? '' : '\n'}${nextLine}\n`;
}

const temporaryPath = `${envPath}.${process.pid}.tmp`;
const currentStats = fs.statSync(envPath);
try {
  fs.writeFileSync(temporaryPath, updated, { encoding: 'utf8', flag: 'wx', mode: currentStats.mode & 0o777 });
  fs.chownSync(temporaryPath, currentStats.uid, currentStats.gid);
  fs.renameSync(temporaryPath, envPath);
} finally {
  fs.rmSync(temporaryPath, { force: true });
}

console.log('已补齐协作与家长通知游标密钥，并保留发布前配置备份。');
