import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], {encoding:'utf8'}).trim()
export function checkoutIdentity(root) {
  return { path: resolve(root), commit: git(root,'rev-parse','HEAD'), tree: git(root,'rev-parse','HEAD^{tree}'), branch: git(root,'branch','--show-current') || 'detached', dirty: !!git(root,'status','--porcelain','--untracked-files=normal') }
}
function sourceFingerprint(root, paths) {
  const files = git(root,'ls-files','--cached','--others','--exclude-standard','--',...paths).split('\n').filter(Boolean).sort()
  const hash=createHash('sha256')
  for(const file of files){hash.update(file+'\0');hash.update(existsSync(join(root,file))?readFileSync(join(root,file)):'<deleted>')}
  return hash.digest('hex')
}
const backendFingerprint = root => sourceFingerprint(root,['backend/src','backend/prisma/schema.prisma','backend/package.json','backend/package-lock.json','backend/tsconfig.json','backend/tsconfig.build.json','backend/nest-cli.json'])
const frontendFingerprint = root => sourceFingerprint(root,['frontend/src','frontend/public','frontend/package.json','frontend/package-lock.json','frontend/vite.config.ts','frontend/tsconfig.json','frontend/tsconfig.node.json','frontend/index.html'])
export function writeMetadata(path, value) {
  const temporary=path+'.tmp'
  writeFileSync(temporary,JSON.stringify(value,null,2)+'\n',{mode:0o600})
  renameSync(temporary,path)
}
export function recordBuild(root, path, now=new Date().toISOString()) {
  const value={...checkoutIdentity(root), backendFingerprint:backendFingerprint(root), frontendFingerprint:frontendFingerprint(root), builtAt:now}
  writeMetadata(path,value);return value
}
function readMetadata(path){try{return JSON.parse(readFileSync(path,'utf8'))}catch{return null}}
export function stagingIdentity(root, directory) {
  const checkout=checkoutIdentity(root),build=readMetadata(join(directory,'backend-build.json')),snapshot=readMetadata(join(directory,'database-snapshot.json'))
  return {checkout,build:build?{...build,sourceMatches:build.backendFingerprint===backendFingerprint(root)}:null,frontend:build?.frontendFingerprint?{path:build.path,commit:build.commit,tree:build.tree,dirty:build.dirty,startedAt:build.builtAt,startupSourceMatches:build.frontendFingerprint===frontendFingerprint(root)}:null,snapshot}
}
export function formatIdentity(value) {
  const {checkout,build,frontend,snapshot}=value
  return [
    `源码 checkout: ${checkout.path}`,
    `源码版本: ${checkout.branch} ${checkout.commit} · tree ${checkout.tree} (${checkout.dirty?'有未提交修改':'工作区干净'})`,
    build?`后端构建: ${build.path} · ${build.commit} · tree ${build.tree||'未记录'} (${build.dirty?'构建时有未提交修改':'干净提交'}) · ${build.builtAt} · ${build.sourceMatches?'与当前后端源码一致':'与当前后端源码不同，请重新 start'}`:'后端构建: 未记录，不能确认版本',
    frontend?`前端启动来源: ${frontend.path} · ${frontend.commit} · tree ${frontend.tree||'未记录'} (${frontend.dirty?'启动准备时有未提交修改':'干净提交'}) · ${frontend.startedAt} · ${frontend.startupSourceMatches?'与启动时前端源码一致':'与启动时前端源码不同，请重新 start 后验收'}（来源记录不代表浏览器验收）`:'前端启动来源: 未记录，不能确认启动源码；来源记录不代表浏览器验收',
    snapshot?`数据库快照: ${snapshot.snapshot} · SHA256 ${snapshot.sha256} · 恢复时间 ${snapshot.restoredAt}`:'数据库快照: 历史恢复信息未记录；保留现有数据库，不推断最近 dump 已恢复',
  ].join('\n')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [operation,root,directory,...args]=process.argv.slice(2)
  if(operation==='build')recordBuild(root,join(directory,'backend-build.json'))
  else if(operation==='snapshot')writeMetadata(join(directory,'database-snapshot.json'),{snapshot:args[0],sha256:args[1],restoredAt:new Date().toISOString()})
  else if(operation==='status')process.stdout.write(formatIdentity(stagingIdentity(root,directory))+'\n')
  else throw new Error('Usage: local-staging-provenance.mjs <build|snapshot|status> root runtime')
}
