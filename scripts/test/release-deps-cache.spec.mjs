import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, appendFileSync, chmodSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
const { cacheKey, restore, save } = createRequire(import.meta.url)('../../deploy/scripts/release-deps-cache.cjs')
function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'release-deps-')), backend=join(root,'backend'), cache=join(root,'cache'), bin=join(root,'bin'), home=join(root,'home')
  for (const dir of [backend, bin, home, join(backend,'node_modules/example')]) mkdirSync(dir,{recursive:true})
  writeFileSync(join(backend,'package.json'),'{"name":"fixture"}')
  writeFileSync(join(backend,'package-lock.json'),'{"lockfileVersion":3}')
  writeFileSync(join(backend,'node_modules/.package-lock.json'),'{}')
  writeFileSync(join(backend,'node_modules/example/index.js'),'module.exports=42')
  writeFileSync(join(bin,'npm'),`#!/bin/sh\nif [ "$1" = --version ]; then echo 10.0.0; elif [ "$3" = userconfig ]; then echo "$HOME/.npmrc"; else echo /nonexistent/fixture-npmrc; fi\n`,{mode:0o755})
  writeFileSync(join(bin,'ldd'),'#!/bin/sh\necho fixture-libc\n',{mode:0o755})
  const env={PATH:`${bin}:${process.env.PATH}`,HOME:home,LANG:'C',TEST_FLAG:'same'}
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  return {root,backend,cache,env}
}
test('locked dependency archive restores without reinstall and rejects changed inputs or corruption', t => {
  const f=fixture(t)
  save(f.backend,f.cache,f.env)
  rmSync(join(f.backend,'node_modules'),{recursive:true})
  assert.equal(restore(f.backend,f.cache,f.env),true)
  assert.equal(readFileSync(join(f.backend,'node_modules/example/index.js'),'utf8'),'module.exports=42')
  assert.equal(restore(f.backend,f.cache,{...f.env,TEST_FLAG:'changed'}),false)
  writeFileSync(join(f.backend,'package-lock.json'),'{"lockfileVersion":99}')
  assert.equal(restore(f.backend,f.cache,f.env),false)
  writeFileSync(join(f.backend,'package-lock.json'),'{"lockfileVersion":3}')
  appendFileSync(join(f.cache,'dependencies.tar'),'corruption')
  assert.equal(restore(f.backend,f.cache,f.env),false)
  assert.equal(readFileSync(join(f.backend,'node_modules/example/index.js'),'utf8'),'module.exports=42')
})
test('unsafe cache permissions disable restore and saving', t => {
  const f=fixture(t)
  save(f.backend,f.cache,f.env)
  chmodSync(f.cache,0o755)
  assert.equal(restore(f.backend,f.cache,f.env),false)
  assert.throws(()=>cacheKey(f.backend,f.cache,f.env),/unsafe cache directory/)
})

test('a subsequent release can restore the same dependencies', t => {
  const f=fixture(t), next=join(f.root,'next-backend')
  save(f.backend,f.cache,f.env)
  mkdirSync(next)
  for (const file of ['package.json','package-lock.json']) copyFileSync(join(f.backend,file),join(next,file))
  assert.equal(restore(next,f.cache,f.env),true)
  assert.equal(readFileSync(join(next,'node_modules/example/index.js'),'utf8'),'module.exports=42')
  writeFileSync(join(next,'.npmrc'),'setting=true')
  assert.equal(restore(next,f.cache,f.env),false)
})
