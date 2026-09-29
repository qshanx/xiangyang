import { defineConfig } from '@playwright/test'
const run=process.env.E2E_RUN_ID||'manual'
if(!/^[a-zA-Z0-9_-]+$/.test(run))throw new Error('Invalid E2E_RUN_ID')
export default defineConfig({
 testDir:'./specs',fullyParallel:false,workers:1,retries:0,forbidOnly:true,
 timeout:480000,expect:{timeout:15000},
 outputDir:`.runtime/runs/${run}/runner/playwright`,
 reporter:[['list'],['json',{outputFile:`.runtime/runs/${run}/runner/playwright-results.json`}],['html',{outputFolder:`.runtime/runs/${run}/runner/html`,open:'never'}]],
 use:{baseURL:'http://127.0.0.1:5181',channel:'chrome',headless:true,viewport:{width:1440,height:1000},actionTimeout:15000,navigationTimeout:30000,trace:'off',screenshot:'only-on-failure'},
 // Full services are managed ONLY by scripts/local-staging.sh. No webServer bypass.
})
