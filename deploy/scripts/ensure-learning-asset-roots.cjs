#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');

const [envPath, backupPath, assetRoot, legacySourceRoot] = process.argv.slice(2);

if (!envPath || !backupPath || !assetRoot || !legacySourceRoot || !path.isAbsolute(assetRoot) || !path.isAbsolute(legacySourceRoot)) {
  throw new Error('usage: ensure-learning-asset-roots.cjs <env-path> <backup-path> <absolute-asset-root> <legacy-source-root>');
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
  DOCUMENT_VERSION_SOURCE_INCOMING_ROOT: path.join(assetRoot, 'document-version-incoming'),
  DOCUMENT_VERSION_SOURCE_STAGING_ROOT: path.join(assetRoot, 'document-version-staging'),
  DOCUMENT_VERSION_SOURCE_ROOT: path.join(assetRoot, 'document-version-source'),
};
const roots = Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, valueFor(key) || fallback]));

for (const root of Object.values(roots)) {
  if (!path.isAbsolute(root)) throw new Error('learning_asset_root_must_be_absolute');
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  fs.chmodSync(root, 0o700);
}

const canonicalRoots = Object.values(roots).map((root) => fs.realpathSync(root));
const inside = (parent, target) => {
  const part = path.relative(parent, target);
  return part !== '' && !part.startsWith('..') && !path.isAbsolute(part);
};
for (let index = 0; index < canonicalRoots.length; index += 1) {
  for (let compared = index + 1; compared < canonicalRoots.length; compared += 1) {
    if (canonicalRoots[index] === canonicalRoots[compared] || inside(canonicalRoots[index], canonicalRoots[compared]) || inside(canonicalRoots[compared], canonicalRoots[index])) {
      throw new Error('learning_asset_storage_roots_overlap');
    }
  }
}
const legacyRoot = fs.realpathSync(legacySourceRoot);
if (!fs.statSync(legacyRoot).isDirectory()) throw new Error('document_version_legacy_source_root_invalid');

let updated = source;
for (const [key, root] of Object.entries(roots)) {
  if (!valueFor(key)) updated = upsert(updated, key, root);
}
if (!valueFor('DOCUMENT_VERSION_BACKFILL_SOURCE_ROOT')) updated = upsert(updated, 'DOCUMENT_VERSION_BACKFILL_SOURCE_ROOT', legacyRoot);
const minimumDocumentVersionSourceBytes = 256 * 1024 * 1024;
const configuredDocumentVersionSourceBytes = Number(valueFor('DOCUMENT_VERSION_SOURCE_MAX_BYTES'));
if (!Number.isSafeInteger(configuredDocumentVersionSourceBytes) || configuredDocumentVersionSourceBytes < minimumDocumentVersionSourceBytes) {
  updated = upsert(updated, 'DOCUMENT_VERSION_SOURCE_MAX_BYTES', String(minimumDocumentVersionSourceBytes));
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
