#!/usr/bin/env node

const crypto = require('node:crypto');
const fs = require('node:fs');

const [envPath, backupPath] = process.argv.slice(2);
const key = 'LEARNER_COURSE_BROWSE_CURSOR_SECRET';

if (!envPath || !backupPath) {
  throw new Error('usage: ensure-learner-course-browse-cursor-secret.cjs <env-path> <backup-path>');
}

const source = fs.readFileSync(envPath, 'utf8');
const match = source.match(new RegExp(`^${key}=(.*)$`, 'm'));
const rawSecret = match?.[1].trim();
const currentSecret = rawSecret?.match(/^(['"])(.*)\1$/)?.[2] ?? rawSecret;

if (typeof currentSecret === 'string' && Buffer.byteLength(currentSecret, 'utf8') >= 32) {
  process.exit(0);
}

fs.copyFileSync(envPath, backupPath, fs.constants.COPYFILE_EXCL);
fs.chmodSync(backupPath, 0o600);

const nextLine = `${key}=${crypto.randomBytes(48).toString('hex')}`;
const updated = match
  ? source.replace(new RegExp(`^${key}=.*$`, 'm'), nextLine)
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

console.log(`已补齐 ${key}，并保留发布前配置备份。`);
