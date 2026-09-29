import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
for (const failure of ['cleanup', 'backup']) test(`Pi upgrade restores old service after ${failure} failure`, () => {
  const dir = mkdtempSync(join(tmpdir(), 'pi-release-'));
  try {
    const root = join(dir, 'xiangyang-source'), runtime = join(dir, 'xiangyang-pi-report');
    const release = join(dir, 'xiangyang-releases', 'a'.repeat(40)), backup = join(dir, 'xiangyang-backups', 'case');
    for (const p of [root+'/deploy/scripts', runtime, release+'/deploy/pi-report', backup, dir+'/bin']) mkdirSync(p,{recursive:true});
    const script = readFileSync(new URL('./deploy-pi-report.sh', import.meta.url),'utf8').replaceAll('/data/',dir+'/').replace('^'+dir+'/', '^'+dir+'/');
    writeFileSync(root+'/deploy/scripts/deploy-pi-report.sh', script);
    writeFileSync(runtime+'/image-id','sha256:'+'b'.repeat(64));
    writeFileSync(runtime+'/compose.yml','old-compose');
    writeFileSync(release+'/deploy/pi-report/compose.yml','new-compose');
    writeFileSync(dir+'/bin/stat','#!/bin/sh\necho 0\n',{mode:0o755});
    writeFileSync(dir+'/bin/docker', `#!/bin/sh
printf '%s\\n' "$*" >> "$FIXTURE/log"
case "$*" in
 'image inspect '*) echo sha256:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc ;;
 'ps -aq '*) if [ "$FAILURE" = cleanup ] && [ ! -f "$FIXTURE/recover" ]; then echo fixture-task; fi ;;
 'rm -f fixture-task') exit 9 ;;
 'run '*'-czf '*) if [ "$FAILURE" = backup ]; then exit 9; fi ;;
esac
`,{mode:0o755});
    const env={...process.env,PATH:dir+'/bin:'+process.env.PATH,PI_REPORT_RELEASE_ENTRY:'domestic',FIXTURE:dir,FAILURE:failure};
    const run=action=>spawnSync('bash',[root+'/deploy/scripts/deploy-pi-report.sh',action,release,backup],{env,encoding:'utf8'});
    const start=run('start'); assert.notEqual(start.status,0,start.stdout+start.stderr);
    assert.equal(existsSync(backup+'/pi/changed'),true);
    writeFileSync(dir+'/recover','');
    const rollback=run('rollback');assert.equal(rollback.status,0,rollback.stdout+rollback.stderr);
    const log=readFileSync(dir+'/log','utf8');
    assert.match(log,new RegExp('compose -f '+runtime+'/compose.yml up -d'));
    assert.doesNotMatch(log,/-xzf/, 'unchanged credentials must not require incomplete backup');
    assert.equal(readFileSync(runtime+'/image-id','utf8'),'sha256:'+'b'.repeat(64));
  } finally {rmSync(dir,{recursive:true,force:true});}
});
