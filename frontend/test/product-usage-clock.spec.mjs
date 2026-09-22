import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const source = ts.transpileModule(readFileSync(new URL('../src/modules/product-usage-clock.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
const { createActiveUsageClock } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
test('counts foreground chunks, caps idle at 60 seconds and resumes on input', () => {
 const events=[]; const clock=createActiveUsageClock(n=>events.push(n),0,true)
 for(let t=5000;t<=90000;t+=5000) clock.tick(t)
 assert.equal(events.reduce((a,b)=>a+b,0),60)
 clock.interact(90000); clock.flush(93000)
 assert.equal(events.reduce((a,b)=>a+b,0),63)
 assert.ok(events.every(n=>n>=1&&n<=15))
})
test('hidden periods and suspended timer gaps do not count; fractions survive flush',()=>{
 const events=[]; const clock=createActiveUsageClock(n=>events.push(n),0,true)
 clock.setEligible(2500,false);clock.tick(10000);clock.setEligible(11000,true);clock.flush(11500)
 assert.equal(events.reduce((a,b)=>a+b,0),3)
 clock.tick(100000);clock.flush(100000)
 assert.equal(events.reduce((a,b)=>a+b,0),3)
})
