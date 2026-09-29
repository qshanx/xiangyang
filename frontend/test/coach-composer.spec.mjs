import test from 'node:test'
import assert from 'node:assert/strict'
import { ref } from 'vue'
import { createCoachComposer } from '../src/modules/coach-composer.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
const attachment=name=>({fileName:name,type:'image',url:'/a/'+name,mimeType:'image/png',size:1})
function fixture(t){const scope=ref('session:1'),calls=[];const c=createCoachComposer({scope:()=>scope.value,upload:file=>{const d=deferred();calls.push(d);return d.promise}});t.after(()=>c.dispose());return {c,scope,calls}}
test('drafts isolate text and attachments and stale current cache does not warn after sending',t=>{
 const {c,scope}=fixture(t);c.text.value='A';c.attachments.value=[attachment('a')];c.save();scope.value='session:2';c.restore();assert.equal(c.text.value,'');assert.equal(c.hasUnsent(),true)
 c.text.value='B';c.save();scope.value='session:1';c.restore();assert.equal(c.text.value,'A');assert.equal(c.attachments.value[0].fileName,'a');c.clearCurrent();c.forget('session:2');assert.equal(c.hasUnsent(),false)
})
test('project revision updates materials while preserving text and attachment drafts',t=>{
 const {c,scope}=fixture(t);scope.value='project:9';c.text.value='keep';c.attachments.value=[attachment('a')];c.books.value=[{id:11}];c.version.value=1;c.save();assert.equal(c.restore({books:[{id:12}],version:2}),true);assert.equal(c.text.value,'keep');assert.equal(c.attachments.value.length,1);assert.deepEqual(c.books.value,[{id:12}]);assert.equal(c.version.value,2)
})
test('overlapping uploads remain busy until both finish; partial failures preserve successful files',async t=>{
 const {c,calls}=fixture(t);const a=c.upload([{name:'a'}]), b=c.upload([{name:'b'}]);calls[0].resolve(attachment('a'));assert.deepEqual(await a,[]);assert.equal(c.isUploading.value,true);calls[1].reject(Error('offline'));assert.deepEqual(await b,[{fileName:'b',message:'offline'}]);assert.equal(c.isUploading.value,false);assert.equal(c.attachments.value.length,1)
})
for(const event of ['navigation','identity','dispose'])test(`${event} discards late uploads and their errors`,async t=>{
 const {c,calls,scope}=fixture(t);const a=c.upload([{name:'a'}]);if(event==='navigation')scope.value='session:2';else if(event==='identity')invalidateSessionEpoch();else c.dispose();calls[0].resolve(attachment('a'));assert.deepEqual(await a,[]);assert.deepEqual(c.attachments.value,[]);assert.equal(c.isUploading.value,false)
})
test('account change clears every saved draft; clear conversations leaves live composer intact',t=>{
 const {c,scope}=fixture(t);c.text.value='a';c.save();scope.value='session:2';c.text.value='b';c.forgetSessions();assert.equal(c.text.value,'b');invalidateSessionEpoch();assert.equal(c.hasUnsent(),false);scope.value='session:1';c.restore();assert.equal(c.text.value,'')
})

for (const instruction of [undefined, null, '只给提示']) test(`project/history navigation preserves instruction ${String(instruction)}`, t => {
 const {c,scope}=fixture(t);scope.value='project:9';c.text.value='A';c.attachments.value=[attachment('A')];c.instruction.value=instruction;c.save()
 scope.value='project:10';c.restore();assert.equal(c.instruction.value,undefined);c.instruction.value='B';c.save()
 scope.value='session:3';c.restore();assert.equal(c.instruction.value,undefined)
 scope.value='project:9';c.restore();assert.equal(c.text.value,'A');assert.equal(c.attachments.value.length,1);assert.equal(c.instruction.value,instruction)
 scope.value='project:10';c.restore();assert.equal(c.instruction.value,'B')
})
for (const instruction of [undefined, null, '只给提示']) test(`project version refresh retains instruction semantics ${String(instruction)}`, t => {
 const {c,scope}=fixture(t);scope.value='project:9';c.version.value=1;c.instruction.value=instruction;c.save()
 assert.equal(c.restore({books:[{id:12}],version:2}),true);assert.equal(c.instruction.value,instruction)
 c.updateProject(9,{books:[{id:13}],version:3});c.restore({books:[{id:13}],version:3});assert.equal(c.instruction.value,instruction)
})
test('instruction-only drafts warn on leave and are cleared by send/account disposal', t => {
 const {c,scope}=fixture(t);scope.value='project:9';c.instruction.value=null;assert.equal(c.hasUnsent(),true);c.save()
 scope.value='project:10';c.restore();assert.equal(c.hasUnsent(),true);scope.value='project:9';c.restore();c.clearCurrent();assert.equal(c.hasUnsent(),false)
 c.instruction.value='private';c.save();invalidateSessionEpoch();assert.equal(c.instruction.value,undefined);c.restore();assert.equal(c.instruction.value,undefined);assert.equal(c.hasUnsent(),false)
})
test('successful creation forgets only its project override; another project draft remains', t => {
 const {c,scope}=fixture(t);scope.value='project:9';c.instruction.value='A';c.save();scope.value='project:10';c.restore();c.instruction.value=null;c.save()
 scope.value='project:9';c.restore();c.forget('project:9');scope.value='session:99';assert.equal(c.instruction.value,undefined)
 scope.value='project:9';c.restore();assert.equal(c.instruction.value,undefined);scope.value='project:10';c.restore();assert.equal(c.instruction.value,null)
})
