#!/usr/bin/env node
// Root-owned, integrity-checked cache of complete Linux npm ci dependencies.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { execFileSync } = require('node:child_process')

const transient = new Set(['_', 'PWD', 'OLDPWD', 'SHLVL', 'SSH_CONNECTION', 'SSH_CLIENT', 'SSH_TTY', 'TERM', 'SUDO_COMMAND', 'XIANGYANG_RELEASE_ARTIFACT_FILE'])
function ensureCache(root) {
  fs.mkdirSync(root, { recursive: true, mode: 0o700 })
  const stat = fs.lstatSync(root)
  if (!stat.isDirectory() || stat.isSymbolicLink() || (stat.mode & 0o077) || stat.uid !== process.getuid()) throw Error('unsafe cache directory')
  const secret = path.join(root, 'key')
  try { fs.writeFileSync(secret, crypto.randomBytes(32), { flag: 'wx', mode: 0o600 }) } catch (e) { if (e.code !== 'EEXIST') throw e }
  const info = fs.lstatSync(secret)
  if (!info.isFile() || info.isSymbolicLink() || (info.mode & 0o077) || info.uid !== process.getuid()) throw Error('unsafe cache key')
  const key = fs.readFileSync(secret)
  if (key.length !== 32) throw Error('invalid cache key')
  return key
}
function cacheKey(backend, root, env = process.env) {
  const key = ensureCache(root), h = crypto.createHmac('sha256', key)
  const add = value => h.update(JSON.stringify(value) + '\n')
  const nodeStat=fs.statSync(process.execPath, { bigint:true })
  add(['v1', process.version, process.versions.modules, process.versions.openssl, process.platform, process.arch, process.execPath, String(nodeStat.ino), String(nodeStat.size), String(nodeStat.mtimeNs)])
  add(execFileSync('npm', ['--version'], { encoding: 'utf8', stdio: ['ignore','pipe','pipe'], env }).trim())
  add(execFileSync('ldd', ['--version'], { encoding: 'utf8', stdio: ['ignore','pipe','pipe'], env }).split('\n')[0])
  for (const name of ['package.json', 'package-lock.json']) add(crypto.createHash('sha256').update(fs.readFileSync(path.join(backend, name))).digest('hex'))
  const npmConfig = name => execFileSync('npm', ['config','get',name], { encoding:'utf8', stdio:['ignore','pipe','pipe'], env }).trim()
  // A project npmrc can vary between releases; conservatively disable reuse.
  if (fs.existsSync(path.join(backend, '.npmrc'))) throw Error('project npm config requires fresh install')
  for (const name of [...new Set([npmConfig('userconfig'), npmConfig('globalconfig'), '/etc/npmrc'])]) {
    try { const st=fs.lstatSync(name, { bigint:true }); if (!st.isFile() || st.isSymbolicLink()) throw Error('unsafe npm config'); add([name, String(st.ino), String(st.size), String(st.mtimeNs), String(st.ctimeNs)]) }
    catch(e) { if (e.code !== 'ENOENT') throw e; add([name,'absent']) }
  }
  add(Object.entries(env).filter(([name]) => !transient.has(name)).sort(([a],[b]) => a.localeCompare(b)))
  return h.digest('hex')
}
function sha(file) { return execFileSync('sha256sum', [file], { encoding:'utf8', stdio:['ignore','pipe','pipe'] }).slice(0,64) }
function safeFile(file) { const s=fs.lstatSync(file); return s.isFile() && !s.isSymbolicLink() && s.uid===process.getuid() && !(s.mode & 0o077) }
function restore(backend, root, env=process.env) {
  try {
    const expected=cacheKey(backend,root,env), archive=path.join(root,'dependencies.tar'), manifest=path.join(root,'manifest.json')
    if (!safeFile(archive) || !safeFile(manifest)) return false
    const record=JSON.parse(fs.readFileSync(manifest,'utf8'))
    if (record.key!==expected || !/^[a-f0-9]{64}$/.test(record.sha||'') || sha(archive)!==record.sha) return false
    const temp=fs.mkdtempSync(path.join(backend,'.deps-restore-'))
    try {
      execFileSync('tar',['-xf',archive,'-C',temp],{stdio:'ignore'})
      const installed=path.join(temp,'node_modules')
      if (!fs.lstatSync(installed).isDirectory() || !fs.existsSync(path.join(installed,'.package-lock.json'))) return false
      const target=path.join(backend,'node_modules')
      fs.rmSync(target,{recursive:true,force:true})
      fs.renameSync(installed,target)
      return true
    } finally { fs.rmSync(temp,{recursive:true,force:true}) }
  } catch { return false }
}
function save(backend, root, env=process.env) {
  const key=cacheKey(backend,root,env)
  if (!fs.existsSync(path.join(backend,'node_modules/.package-lock.json'))) throw Error('npm ci not complete')
  const temp=fs.mkdtempSync(path.join(root,'.write-'))
  try {
    const archive=path.join(temp,'dependencies.tar')
    execFileSync('tar',['-cf',archive,'-C',backend,'node_modules'],{stdio:'ignore'})
    fs.chmodSync(archive,0o600)
    fs.writeFileSync(path.join(temp,'manifest.json'),JSON.stringify({ key, sha:sha(archive) }),{mode:0o600})
    fs.renameSync(archive,path.join(root,'dependencies.tar'))
    fs.renameSync(path.join(temp,'manifest.json'),path.join(root,'manifest.json'))
  } finally { fs.rmSync(temp,{recursive:true,force:true}) }
}
module.exports={cacheKey,restore,save}
if (require.main===module) {
  const backend=process.cwd(), root=process.argv[3]
  if (!/^\/data\/xiangyang-releases\/[a-f0-9]{40}\/backend$/.test(backend) || root!=='/data/xiangyang-source/.runtime/release-deps-cache') process.exit(2)
  if (process.argv[2]==='restore') process.exit(restore(backend,root)?0:1)
  if (process.argv[2]==='save') { try { save(backend,root); process.exit(0) } catch { process.exit(1) } }
  process.exit(2)
}
