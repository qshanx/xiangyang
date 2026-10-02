// Bootstrap only a new synthetic student on the explicitly isolated local staging service.
import { mkdir, readFile, writeFile, chmod } from 'node:fs/promises'
import { randomBytes, randomInt } from 'node:crypto'
import { fileURLToPath } from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const path=root+'.runtime/account.json'
const stagingEnv=await readFile(process.env.E2E_STAGING_ENV || root+'../../.local-staging/backend.env','utf8')
const databaseLine=stagingEnv.split('\n').find(line=>line.startsWith('DATABASE_URL='))
const database=new URL((databaseLine||'').slice('DATABASE_URL='.length).replace(/^["']|["']$/g,''))
if(database.hostname!=='127.0.0.1'||database.port!=='55433'||database.pathname!=='/xiangyang_staging')throw new Error('Refusing account setup: expected isolated staging database')
await mkdir(root+'.runtime',{recursive:true,mode:0o700})
try { const account=JSON.parse(await readFile(path,'utf8')); console.log(`Reusing dedicated eval student ${account.username}; credentials stay in ignored private file.`) }
catch(error) {
 if(error.code!=='ENOENT') throw error
 const phone='199'+String(randomInt(0,100000000)).padStart(8,'0')
 const account={username:phone,password:'Eval'+randomBytes(18).toString('base64url')+'9',name:'初中多科E2E专用',phone,role:'student'}
 const r=await fetch('http://127.0.0.1:3011/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(account),signal:AbortSignal.timeout(20000)})
 const body=await r.json();const data=body.data||body
 if(!r.ok||!data.user?.id) throw new Error(`Synthetic registration failed: ${r.status} ${body.message||''}`)
 await writeFile(path,JSON.stringify({...account,userId:data.user.id,createdAt:new Date().toISOString()},null,2)+'\n',{mode:0o600});await chmod(path,0o600)
 console.log(`Created dedicated eval student userId=${data.user.id}; no production account changed.`)
}
