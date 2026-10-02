import {mkdir,readFile,writeFile,rm} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {target,verifiedHealth} from './helpers/target.mjs'
import {localRuntime} from './helpers/local-runtime.mjs'
const root=fileURLToPath(new URL('.',import.meta.url))
const args=process.argv.slice(2)
const runId=process.env.E2E_RUN_ID
const selected=target()
const datasetSha256=createHash('sha256').update(await readFile(root+'fixtures/cases.json')).digest('hex')
if(!args.includes('--list')&&(!runId||! /^[a-zA-Z0-9_-]+$/.test(runId)))throw new Error('Set a unique E2E_RUN_ID; real-model calls incur usage. See README.')
let health=null
let runtime=null
if(selected.mode==='local'&&!args.includes('--list')) runtime=await localRuntime()
if(selected.mode==='production'&&!args.includes('--list')){
 const response=await fetch(selected.baseURL+'/api/health',{signal:AbortSignal.timeout(15000)})
 if(!response.ok)throw new Error('Production health check failed: '+response.status)
 health=verifiedHealth(await response.json())
}
const lock=root+'.runtime/run.lock'
if(!args.includes('--list')){
 await mkdir(root+'.runtime',{recursive:true})
 await mkdir(root+'.runtime/runs',{recursive:true})
 await mkdir(lock).catch(()=>{throw new Error('Another E2E run may own .runtime/run.lock; verify its PID before cleanup.')})
 await writeFile(lock+'/owner.json',JSON.stringify({pid:process.pid,runId,at:new Date().toISOString(),target:selected.mode}))
 try{await mkdir(root+'.runtime/runs/'+runId)}catch(error){await rm(lock,{recursive:true,force:true});throw new Error('Run ID already exists; never overwrite first-run evidence: '+runId)}
 await writeFile(root+`.runtime/runs/${runId}/manifest.json`,JSON.stringify({runId,startedAt:new Date().toISOString(),datasetSha256,...selected,health,runtime},null,2)+'\n')
}
try{
 const cli=fileURLToPath(new URL('./node_modules/@playwright/test/cli.js',import.meta.url))
 const child=spawn(process.execPath,[cli,'test',...args],{cwd:root,stdio:'inherit',env:process.env})
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal))
 const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',(code,signal)=>resolve(code??(signal?130:1)))})
 process.exitCode=code
}finally{if(!args.includes('--list'))await rm(lock,{recursive:true,force:true})}
