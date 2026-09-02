#!/usr/bin/env node

const crypto = require('node:crypto');
const fs = require('node:fs');

const [envPath, backupPath] = process.argv.slice(2);

if (!envPath || !backupPath) {
  throw new Error('usage: ensure-document-version-cursor-secret.cjs <env-path> <backup-path>');
}

const source = fs.readFileSync(envPath, 'utf8');
const match = source.match(/^DOCUMENT_VERSION_CURSOR_HMAC_SECRET=(.*)$/m);
const rawSecret = match?.[1].trim();
const currentSecret = rawSecret?.match(/^(['"])(.*)\1$/)?.[2] ?? rawSecret;

if (typeof currentSecret === 'string' && currentSecret.length >= 32) {
  process.exit(0);
}

fs.copyFileSync(envPath, backupPath, fs.constants.COPYFILE_EXCL);
fs.chmodSync(backupPath, 0o600);

const nextSecret = crypto.randomBytes(48).toString('hex');
const nextLine = `DOCUMENT_VERSION_CURSOR_HMAC_SECRET=${nextSecret}`;
const updated = match
  ? source.replace(/^DOCUMENT_VERSION_CURSOR_HMAC_SECRET=.*$/m, nextLine)
  : `${source}${source.endsWith('\n') ? '' : '\n'}${nextLine}\n`;
const temporaryPath = `${envPath}.${process.pid}.tmp`;
const currentStats = fs.statSync(envPath);

try {
  fs.writeFileSync(temporaryPath, updated, { encoding: 'utf8', flag: 'wx', mode: currentStats.mode & 0o777 });
  fs.chownSync(temporaryPath, currentStats.uid, currentStats.gid);
  fs.renameSync(temporaryPath, envPath);
} finally {
  fs.rmSync(temporaryPath, { force: true });
}

console.log('已补齐 DOCUMENT_VERSION_CURSOR_HMAC_SECRET，并保留发布前配置备份。');
