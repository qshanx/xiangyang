import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, chmodSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { runStage } from '../local-ci-stage-cache.mjs'

test('real browser runner executes only the remaining file after a matching single-file result', async t => {
  const root = mkdtempSync(join(tmpdir(), 'browser-file-reuse-'))
  t.after(() => rmSync(root, { recursive:true, force:true }))
  const put = (path, value) => { mkdirSync(dirname(join(root,path)), { recursive:true }); writeFileSync(join(root,path), value) }
  const git = (...args) => execFileSync('git', args, { cwd:root, stdio:'pipe' })
  put('.gitignore', 'node_modules/\n.runtime/\nfrontend/dist/\nbin/\nartifacts/\n')
  put('frontend/package.json', '{}'); put('frontend/package-lock.json', '{}')
  put('frontend/node_modules/.package-lock.json', '{}'); put('frontend/dist/index.html', '<p>fixture</p>')
  for (const name of ['local-ci-modules.mjs','run-core-learning-tests.mjs']) {
    mkdirSync(join(root,'scripts'), {recursive:true}); copyFileSync(new URL('../'+name,import.meta.url), join(root,'scripts',name))
  }
  // This suite exercises the scheduler with synthetic test workers, without Chrome.
  mkdirSync(join(root, 'frontend/test'), { recursive: true })
  copyFileSync(new URL('../../frontend/test/desktop-cases.mjs', import.meta.url), join(root, 'frontend/test/desktop-cases.mjs'))
  writeFileSync(join(root, 'frontend/test/desktop-viewport.mjs'), `
    import { basename } from 'node:path'
    if (process.env.NODE_TEST_CONTEXT) console.log('XY_VIEWPORT ' + JSON.stringify({
      file: basename(process.argv[1]), target:'desktop', actual:'desktop', width:1440, isMobile:false, hasTouch:false,
    }))
  `)
  const names = ['photo-one.browser.integration.spec.mjs','photo-two.browser.integration.spec.mjs']
  put('scripts/core-learning-suites.json', JSON.stringify({frontend:names.map(n=>'test/'+n),browser:names.map(n=>'test/'+n)}))
  put('scripts/local-ci-frontend-suites.json', JSON.stringify({protectedBrowser:[], parentOnlyBrowser:['desktop-wrongbook.browser.integration.spec.mjs'], standaloneBrowser:[], components:{'frontend-photo-study':{sources:[],tests:[],browser:names}}}))
  put('frontend/test/desktop-wrongbook.browser.integration.spec.mjs', '// parent-only fixture')
  put('scripts/run-core-learning-browser.sh', '#!/bin/bash\nset -e\nif [[ "$1" == browser-file ]]; then node scripts/run-core-learning-tests.mjs browser --browser-file "$2"; else node scripts/run-core-learning-tests.mjs browser; fi\n')
  for (const [index,name] of names.entries()) put('frontend/test/'+name, `import test from 'node:test'; import {appendFileSync} from 'node:fs'; import assert from 'node:assert/strict'; test('fixture ${index}', () => { assert.equal(process.env.LOCAL_CI_DESKTOP_ONLY, undefined); appendFileSync(process.env.TRACK_FILE, '${index}\\n') })`)
  for (const name of ['npm','chrome']) { put('bin/'+name, '#!/bin/sh\necho fixture-version\n'); chmodSync(join(root,'bin',name),0o755) }
  git('init','-q'); git('config','user.name','Fixture'); git('config','user.email','fixture@example.invalid'); git('add','.'); git('commit','-qm','fixture')
  mkdirSync(join(root,'.runtime'),{recursive:true})
  const track = join(root,'.runtime/executed')
  const env = { PATH:`${join(root,'bin')}:${process.env.PATH}`, HOME:root, CI:'true', NODE_ENV:'test', LOCAL_CI_STRICT:'1', CHROME_EXECUTABLE_PATH:join(root,'bin/chrome'), TRACK_FILE:track }
  let output = ''
  const stream = { write(value) { output += value.toString() } }
  const options = extra => ({cwd:root,env:{...env,...extra},stdout:stream,stderr:stream})
  const single = ['bash','scripts/run-core-learning-browser.sh','browser-file','frontend/test/'+names[0]]
  assert.equal(await runStage('browser-file',single,options({LOCAL_CI_FORCE_RUN:'1'})),0,output)
  assert.equal(readFileSync(track,'utf8'),'0\n')
  output = ''
  assert.equal(await runStage('student-learning-browser',['bash','scripts/run-core-learning-browser.sh','browser'],options({LOCAL_CI_MODULE_COMPONENTS:'["frontend-photo-study"]',LOCAL_CI_DESKTOP_ONLY:'1',LOCAL_CI_REPORT:'.runtime/local-ci/final'})),0,output)
  assert.match(output,/REUSE browser-file/)
  assert.equal(readFileSync(track,'utf8'),'0\n1\n','the first test must not run twice')
  const reports=join(root,'artifacts/core-learning')
  assert.deepEqual(JSON.parse(readFileSync(join(reports,'browser-files.json'),'utf8')),names.map(n=>'test/'+n))
  assert.deepEqual(JSON.parse(readFileSync(join(reports,'browser-executed-files.json'),'utf8')),['test/'+names[1]])
})
