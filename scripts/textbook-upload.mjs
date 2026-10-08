#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import contract from './textbook-upload-contract.cjs'
const { assert, hash, validateRequest, validatePackage } = contract
const DIRECTORY = path.dirname(fileURLToPath(import.meta.url))
export const quote = value => "'" + value.replaceAll("'", "'\\''") + "'"
export function loadConfig(file) {
  const configPath = fs.realpathSync(file)
  const c = JSON.parse(fs.readFileSync(configPath, 'utf8'))
  const resolve = value => { assert(typeof value === 'string' && value.length > 0, 'MISSING_LOCAL_PATH'); return path.resolve(path.dirname(configPath), value) }
  assert(c.schemaVersion === 1 && c.serverHost === '47.104.247.126' && c.serverPort === 22 && c.serverUser === 'root', 'SSH_TARGET_SCOPE_MISMATCH')
  assert(c.credentialsFile && c.packagePath && c.sourcePath && c.assetDirectory && c.receiptDirectory, 'MISSING_CONFIG_PATH')
  for (const name of ['credentialsFile', 'packagePath', 'sourcePath', 'assetDirectory', 'receiptDirectory']) c[name] = resolve(c[name])
  const packageBytes = fs.readFileSync(c.packagePath)
  assert(hash(packageBytes) === c.packageSHA, 'PACKAGE_HASH_MISMATCH')
  const pkg = JSON.parse(packageBytes)
  const r = validateRequest({ operation: 'preflight', sourceSHA: pkg.sourceSHA, packageSHA: c.packageSHA, sourcePages: pkg.sourcePages, batchId: pkg.batchId, candidateBatchId: c.candidateBatchId || pkg.batchId, serverBatchRoot: pkg.serverBatchRoot, grade: pkg.grade, subject: pkg.subject, candidateName: c.candidateName, actorId: c.actorId, expectedDatabase: c.expectedDatabase, expectedDatabaseUser: c.expectedDatabaseUser, targetDocumentId: c.targetDocumentId || null, expectedCurrentVersionRef: c.expectedCurrentVersionRef || null, idempotencyPrefix: c.idempotencyPrefix || 'textbook-upload-v1', files: [{ path: 'book-package.json', sizeBytes: packageBytes.length, sha256: c.packageSHA }, { path: 'original.pdf', sizeBytes: pkg.sourceSizeBytes, sha256: pkg.sourceSHA }, ...pkg.assetInventory] })
  validatePackage(pkg, r)
  const assetRoot = fs.realpathSync(c.assetDirectory)
  const localFiles = new Map([['book-package.json', c.packagePath], ['original.pdf', c.sourcePath]])
  for (const f of pkg.assetInventory) {
    const location = fs.realpathSync(path.resolve(assetRoot, f.path.slice('assets/'.length)))
    assert(location.startsWith(assetRoot + path.sep), 'LOCAL_ASSET_PATH_ESCAPE')
    localFiles.set(f.path, location)
  }
  return { config: c, request: r, pkg, localFiles }
}
export async function validateLocalFiles(context) {
  for (const descriptor of context.request.files) {
    const location = context.localFiles.get(descriptor.path)
    const info = fs.statSync(location); assert(info.isFile() && info.size === descriptor.sizeBytes, 'LOCAL_FILE_SIZE_MISMATCH')
    const { createHash } = await import('node:crypto'); const digest = createHash('sha256')
    for await (const bytes of fs.createReadStream(location)) digest.update(bytes)
    assert(digest.digest('hex') === descriptor.sha256, 'LOCAL_FILE_HASH_MISMATCH')
  }
}
function credentials(config) {
  const require = createRequire(path.join(path.dirname(config.credentialsFile), 'package.json'))
  const { parse } = require('dotenv')
  const values = parse(fs.readFileSync(config.credentialsFile, 'utf8').split(/\r?\n/).filter(l => /^\s*XIANGYANG_PROD_SSH_(HOST|PORT|USER|PASSWORD)\s*=/.test(l)).join('\n'))
  assert(values.XIANGYANG_PROD_SSH_HOST === config.serverHost && Number(values.XIANGYANG_PROD_SSH_PORT || 22) === config.serverPort && values.XIANGYANG_PROD_SSH_USER === config.serverUser && values.XIANGYANG_PROD_SSH_PASSWORD, 'SSH_CREDENTIAL_TARGET_MISMATCH')
  return { ...process.env, PATH: path.dirname(process.execPath) + path.delimiter + process.env.PATH, DISPLAY: process.env.DISPLAY || 'codex:0', SSH_ASKPASS: path.join(DIRECTORY, 'textbook-upload-askpass.cjs'), SSH_ASKPASS_REQUIRE: 'force', XIANGYANG_TEXTBOOK_SSH_PASSWORD: values.XIANGYANG_PROD_SSH_PASSWORD }
}
export function ssh(config, environment, command, input, timeout = 180000) {
  return new Promise((resolve, reject) => {
    const child = spawn('/usr/bin/ssh', ['-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=2', '-o', 'NumberOfPasswordPrompts=1', '-o', 'PreferredAuthentications=password,keyboard-interactive', '-o', 'PubkeyAuthentication=no', '-p', String(config.serverPort), config.serverUser + '@' + config.serverHost, command], { env: environment, stdio: ['pipe', 'pipe', 'pipe'] })
    const output = [], errors = []; let outputSize = 0, settled = false
    const timer = setTimeout(() => { child.kill('SIGTERM'); finish(new Error('SSH_OPERATION_TIMEOUT')) }, timeout)
    function finish(error, value) { if (settled) return; settled = true; clearTimeout(timer); error ? reject(error) : resolve(value) }
    child.stdout.on('data', b => { outputSize += b.length; if (outputSize > 2 * 1024 ** 2) { child.kill(); finish(new Error('SSH_RESPONSE_TOO_LARGE')) } else output.push(b) })
    child.stderr.on('data', b => { if (Buffer.concat(errors).length < 65536) errors.push(b) })
    child.on('error', () => finish(new Error('SSH_START_FAILED')))
    child.stdin.on('error', () => {}) // remote rejection may close stdin before the sender finishes
    child.on('close', code => {
      if (code !== 0) {
        let failure
        try { failure = JSON.parse(Buffer.concat(errors).toString('utf8').trim()) } catch {}
        finish(new Error(code === 75 ? 'BOOK_UPLOAD_BUSY' : /^[A-Z][A-Z0-9_]{0,100}$/.test(failure?.code || '') ? failure.code : 'SSH_OPERATION_FAILED'))
      } else {
        try { finish(null, JSON.parse(Buffer.concat(output).toString('utf8'))) } catch { finish(new Error('SSH_RESPONSE_NOT_JSON')) }
      }
    })
    ;(async () => {
      try {
        for await (const bytes of input) { if (!child.stdin.write(bytes)) await once(child.stdin, 'drain') }
        child.stdin.end()
      } catch { child.kill(); finish(new Error('TRANSFER_STREAM_FAILED')) }
    })()
  })
}
async function* bufferInput(bytes) { yield bytes }
async function install(config, environment, transport) {
  const names = ['textbook-upload-contract.cjs', 'textbook-upload-server.cjs']
  const sources = names.map(name => fs.readFileSync(path.join(DIRECTORY, name)))
  const version = hash(Buffer.concat(sources))
  const root = '/data/xiangyang/private-learning-assets/textbook-upload-tools/' + version
  for (let i = 0; i < names.length; i++) {
    const dest = root + '/' + names[i]; const temp = dest + '.tmp-' + randomUUID()
    const command = `set -eu\numask 077\nmkdir -p ${quote(root)}\ncat > ${quote(temp)}\ntest "$(sha256sum ${quote(temp)} | cut -d ' ' -f1)" = ${quote(hash(sources[i]))}\nmv ${quote(temp)} ${quote(dest)}\nprintf '{"installed":true}\\n'`
    await transport(config, environment, command, bufferInput(sources[i]))
  }
  return root + '/textbook-upload-server.cjs'
}
function commandFor(r, entry) {
  const lock = '/data/xiangyang/private-learning-assets/textbook-upload-locks/' + r.sourceSHA + '.lock'
  return `set -eu\numask 077\nmkdir -p ${quote(path.posix.dirname(lock))}\nflock -n -E 75 ${quote(lock)} node ${quote(entry)}`
}
export async function* requestInput(r, files, localFiles) {
  yield Buffer.from(JSON.stringify(r) + '\n')
  for (const name of files) for await (const bytes of fs.createReadStream(localFiles.get(name))) yield bytes
}
export async function runOperation(operation, context, call) {
  assert(['preflight', 'upload', 'status', 'verify'].includes(operation), 'INVALID_COMMAND')
  const base = { ...context.request, operation: operation === 'status' ? 'status' : 'preflight' }
  if (operation === 'verify') return call({ ...base, operation: 'verify' }, [])
  const preflight = await call(base, [])
  if (operation !== 'upload') return preflight
  // Replayed ready versions never take the transfer/write path.
  if (preflight.phase === 'ready') return { ...await call({ ...base, operation: 'verify' }, []), replayed: true, transferredFiles: 0 }
  const expectedRuntimeFingerprint = preflight.runtimeFingerprint
  const expectedTargetSnapshot = preflight.targetSnapshot
  if (preflight.missingFiles.length) await call({ ...base, operation: 'receive', transferFiles: preflight.missingFiles }, preflight.missingFiles)
  return { ...await call({ ...base, operation: 'write', expectedRuntimeFingerprint, expectedTargetSnapshot }, []), transferredFiles: preflight.missingFiles.length }
}
function saveReceipt(directory, operation, value) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
  const file = path.join(directory, operation + '.json'); const temporary = file + '.tmp-' + process.pid
  fs.writeFileSync(temporary, JSON.stringify({ checkedAt: new Date().toISOString(), operation, ...value }, null, 2) + '\n', { mode: 0o600 }); fs.renameSync(temporary, file)
}
export async function main(args = process.argv.slice(2)) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) { console.log('Usage: node scripts/textbook-upload.mjs <preflight|upload|status|verify> --config /absolute/batch-config.json'); return }
  assert(args.length === 3 && args[1] === '--config', 'USAGE_ERROR')
  const [operation, , configPath] = args
  const context = loadConfig(configPath)
  try {
    assert(['preflight', 'upload', 'status', 'verify'].includes(operation), 'INVALID_COMMAND')
    await validateLocalFiles(context)
    const environment = credentials(context.config)
    const entry = await install(context.config, environment, ssh)
    const value = await runOperation(operation, context, (r, files) => ssh(context.config, environment, commandFor(r, entry), requestInput(r, files, context.localFiles)))
    saveReceipt(context.config.receiptDirectory, operation, value)
    console.log(JSON.stringify(value))
    return value
  } catch (error) {
    const code = /^[A-Z][A-Z0-9_]{0,100}$/.test(error.message) ? error.message : 'TEXTBOOK_UPLOAD_FAILED'
    saveReceipt(context.config.receiptDirectory, operation, { phase: 'failed', code, sourceSHA: context.request.sourceSHA, packageSHA: context.request.packageSHA })
    throw new Error(code)
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main().catch(error => { console.error(JSON.stringify({ status: 'failed', code: /^[A-Z][A-Z0-9_]{0,100}$/.test(error.message) ? error.message : 'TEXTBOOK_UPLOAD_FAILED' })); process.exitCode = 1 })
