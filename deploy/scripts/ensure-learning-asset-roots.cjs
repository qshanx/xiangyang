#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');

const [envPath, backupPath, assetRoot] = process.argv.slice(2);

if (!envPath || !backupPath || !assetRoot || !path.isAbsolute(assetRoot)) {
  throw new Error('usage: ensure-learning-asset-roots.cjs <env-path> <backup-path> <absolute-asset-root>');
}

const source = fs.readFileSync(envPath, 'utf8');
const valueFor = (key) => {
  const match = source.match(new RegExp(`^${key}=(.*)$`, 'm'));
  const value = match?.[1].trim();
  return value?.match(/^(['"])(.*)\1$/)?.[2] ?? value;
};
const upsert = (text, key, value) => {
  const expression = new RegExp(`^${key}=.*$`, 'm');
  return expression.test(text)
    ? text.replace(expression, `${key}=${value}`)
    : `${text}${text.endsWith('\n') ? '' : '\n'}${key}=${value}\n`;
};

const defaults = {
  LEARNING_ASSET_INGRESS_ROOT: path.join(assetRoot, 'ingress'),
  LEARNING_ASSET_STORAGE_ROOT: path.join(assetRoot, 'storage'),
};
const roots = Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, valueFor(key) || fallback]));

for (const root of Object.values(roots)) {
  if (!path.isAbsolute(root)) throw new Error('learning_asset_root_must_be_absolute');
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  fs.chmodSync(root, 0o700);
}

const [ingress, storage] = [roots.LEARNING_ASSET_INGRESS_ROOT, roots.LEARNING_ASSET_STORAGE_ROOT].map((root) => fs.realpathSync(root));
const inside = (parent, target) => {
  const part = path.relative(parent, target);
  return part !== '' && !part.startsWith('..') && !path.isAbsolute(part);
};
if (ingress === storage || inside(ingress, storage) || inside(storage, ingress)) {
  throw new Error('learning_asset_storage_roots_overlap');
}

let updated = source;
for (const [key, root] of Object.entries(roots)) {
  if (!valueFor(key)) updated = upsert(updated, key, root);
}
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

console.log('已补齐私有学习附件目录配置，并保留发布前配置备份。');
