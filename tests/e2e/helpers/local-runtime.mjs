import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))

export function verifiedLocalBuild(build, expectedCommit) {
 if(!/^[a-f0-9]{40}$/i.test(build?.commit||'')||build.dirty!==false||build.commit!==expectedCommit) throw new Error('Local staging build does not match this E2E commit; rebuild from the same commit before live testing')
 return {commit:build.commit,path:build.path,builtAt:build.builtAt}
}

export async function localRuntime(env=process.env) {
 const stagingEnv=env.E2E_STAGING_ENV||join(root,'../../.local-staging/backend.env')
 const build=JSON.parse(await readFile(join(dirname(stagingEnv),'runtime/backend-build.json'),'utf8'))
 const expected=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim()
 const value=verifiedLocalBuild(build,expected)
 if(execFileSync('git',['-C',value.path,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==expected)throw new Error('Local staging source checkout moved after backend build')
 if(execFileSync('git',['-C',value.path,'status','--porcelain','--','backend/src','frontend/src','frontend/public','backend/package.json','frontend/package.json'],{encoding:'utf8'}).trim())throw new Error('Local staging application source has uncommitted changes')
 return value
}
