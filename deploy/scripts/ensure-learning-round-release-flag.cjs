#!/usr/bin/env node

const fs = require('node:fs');

const [envPath, backupPath, value] = process.argv.slice(2);
const key = 'AI_LEARNING_ROUND_ENABLED';

if (!envPath || !backupPath || !['true', 'false'].includes(value)) {
  throw new Error('usage: ensure-learning-round-release-flag.cjs <env-path> <backup-path> <true|false>');
}

const source = fs.readFileSync(envPath, 'utf8');
const expression = new RegExp(`^${key}=.*$`, 'm');
const nextLine = `${key}=${value}`;
const updated = expression.test(source)
  ? source.replace(expression, nextLine)
  : `${source}${source.endsWith('\n') ? '' : '\n'}${nextLine}\n`;

if (updated === source) process.exit(0);

fs.copyFileSync(envPath, backupPath, fs.constants.COPYFILE_EXCL);
fs.chmodSync(backupPath, 0o600);

const temporaryPath = `${envPath}.${process.pid}.tmp`;
const currentStats = fs.statSync(envPath);
try {
  fs.writeFileSync(temporaryPath, updated, { encoding: 'utf8', flag: 'wx', mode: currentStats.mode & 0o777 });
  fs.chownSync(temporaryPath, currentStats.uid, currentStats.gid);
  fs.renameSync(temporaryPath, envPath);
} finally {
  fs.rmSync(temporaryPath, { force: true });
}

console.log(`已将 ${key} 固定为 ${value}，并保留发布前配置备份。`);
