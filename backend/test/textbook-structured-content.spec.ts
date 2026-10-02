import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readTextbookStructure, structuredSourceIdentityMatches } from '../src/courses-admin/textbook-structured-content'
const source={documentVersionRef:'document-version:398:1',sectionVersionRef:'section:1-4'}
function value(){return {textbookStructure:{schemaVersion:1,title:'利用三角形全等测距离',sectionCode:'1-4',batchId:'test',status:'pending_human_review',source:{pdfDocumentId:397,contentDocumentVersionRef:'document-version:515:1',pdfHash:'a'.repeat(64),manifestHash:'b'.repeat(64),bindingDocumentVersionRef:source.documentVersionRef,bindingSectionVersionRef:source.sectionVersionRef},blocks:[{key:'b',text:'在△ABC和△DEC中，∠ACB=∠DCE，所以△ABC≌△DEC。',column:'尝试·思考',pageNumber:41,role:'explanation',figureKeys:['f']}],figures:[{key:'f',caption:'图1-42',state:'source_checked',pageNumber:41,labels:['A','B','C','D','E']}],knowledgePoints:[{key:'kp',name:'对应边相等',state:'pending',blockKeys:['b']}],questions:[{key:'q',blockKeys:['b'],knowledgePointKeys:['kp'],scoreable:false,answerState:'missing'}],issues:[]}}}
test('pending candidate references full blocks without inheriting approval',()=>{assert.ok(readTextbookStructure(value(),source));assert.equal(readTextbookStructure(value(),null),null);assert.equal(readTextbookStructure(value(),{...source,documentVersionRef:'other'}),null)})
test('malformed historical JSON is closed, not a detail endpoint crash',()=>{for(const invalid of [null,[],{}, {textbookStructure:null}])assert.equal(readTextbookStructure(invalid,source),null);for(const key of ['blocks','figures','questions','knowledgePoints']){for(const entry of [null,1,{},'x']){const fixture:any=value();fixture.textbookStructure[key]=[entry];assert.equal(readTextbookStructure(fixture,source),null)}}})
test('dangling relations and scoreable answerless candidate are rejected',()=>{const fixture:any=value();fixture.textbookStructure.questions[0].scoreable=true;assert.equal(readTextbookStructure(fixture,source),null);fixture.textbookStructure.questions[0].scoreable=false;fixture.textbookStructure.questions[0].knowledgePointKeys=['missing'];assert.equal(readTextbookStructure(fixture,source),null);fixture.textbookStructure.questions[0].knowledgePointKeys=['kp'];fixture.textbookStructure.blocks[0].figureKeys=['missing'];assert.equal(readTextbookStructure(fixture,source),null)})

test('trusted same-base PDF registration and current OCR version prevent hash substitution',()=>{const candidate:any=value().textbookStructure;const original={id:397,knowledgeBaseId:51,fileType:'pdf',fileHash:'a'.repeat(64)};const version={id:8,versionRef:'document-version:515:1',sourceFileHash:'b'.repeat(64),status:'ready',document:{knowledgeBaseId:51,currentReadyVersionId:8}};assert.equal(structuredSourceIdentityMatches(candidate,51,original,version),true);assert.equal(structuredSourceIdentityMatches(candidate,51,{...original,knowledgeBaseId:98},version),false);assert.equal(structuredSourceIdentityMatches(candidate,51,{...original,fileHash:'c'.repeat(64)},version),false);assert.equal(structuredSourceIdentityMatches(candidate,51,original,{...version,document:{knowledgeBaseId:51,currentReadyVersionId:9}}),false)})

test('private teacher storage validates envelope, blocks symlinks and never reads lessonContent', async()=>{
  const fs=await import('node:fs/promises');const os=await import('node:os');const path=await import('node:path');const crypto=await import('node:crypto');const {readPrivateStructureCandidate}=await import('../src/courses-admin/textbook-structure-candidate-storage')
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'teacher-structure-test-'));const before=process.env.DOCUMENT_VERSION_SOURCE_ROOT;process.env.DOCUMENT_VERSION_SOURCE_ROOT=root
  try{const dir=path.join(root,'teacher-structure-candidates','62');await fs.mkdir(dir,{recursive:true});const payload=value().textbookStructure;const envelope={schemaVersion:1,courseId:62,lessonId:693,payloadHash:crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex'),payload};const file=path.join(dir,'693.json');await fs.writeFile(file,JSON.stringify(envelope));assert.ok(await readPrivateStructureCandidate(62,693,source));assert.equal(await readPrivateStructureCandidate(70,693,source),null);assert.equal(await readPrivateStructureCandidate(62,693,{...source,documentVersionRef:'stale'}),null);await fs.writeFile(file,JSON.stringify({...envelope,payloadHash:'bad'}));assert.equal(await readPrivateStructureCandidate(62,693,source),null);await fs.unlink(file);const outside=path.join(root,'outside.json');await fs.writeFile(outside,JSON.stringify(envelope));await fs.symlink(outside,file);assert.equal(await readPrivateStructureCandidate(62,693,source),null)}finally{if(before===undefined)delete process.env.DOCUMENT_VERSION_SOURCE_ROOT;else process.env.DOCUMENT_VERSION_SOURCE_ROOT=before;await fs.rm(root,{recursive:true,force:true})}
})

test('interrupted batch recovery accepts applied and untouched files, rejects third-state changes',async()=>{const {candidateRecoveryState}=await import('../src/courses-admin/textbook-structure-candidate-storage');assert.equal(candidateRecoveryState('new','new','old'),'applied');assert.equal(candidateRecoveryState('old','new','old'),'unchanged');assert.equal(candidateRecoveryState(null,'new',null),'unchanged');assert.equal(candidateRecoveryState('other','new','old'),'conflict');assert.equal(candidateRecoveryState(null,'new','old'),'conflict')})

test('empty teaching candidate never replaces original full text',()=>{const fixture=value();fixture.textbookStructure.blocks=[];fixture.textbookStructure.figures=[];fixture.textbookStructure.questions=[];fixture.textbookStructure.knowledgePoints=[];assert.equal(readTextbookStructure(fixture,source),null)})
test('same-page recap and review anchors stay separate and exclude next chapter intro',()=>{
 const {build}=require('../scripts/lib/build-textbook-structure')
 const chapter={chapterLabel:'第一章',sections:[{sectionCode:'1-6',sectionNo:'回顾与思考',sectionTitle:'回顾与思考'},{sectionCode:'1-7',sectionNo:'复习题',sectionTitle:'复习题'}]}
 const page=(pageNumber:number,text:string)=>({pageNumber,title:'复习题 复习题',sectionPath:['第一章','三角形','复习题 复习题'],text})
 const result=build({outline:[chapter],pages:[page(46,'第一章 | 三角形\n回顾与思考\n1. 请举例。\n复习题\n1. 三角形能有两个直角吗？\n2. 求锐角。'),page(47,'3. 下一题。'),page(50,'第二章\n轴对称\n下一章导语。')]},'b'.repeat(64))
 const recap=result.sections.find((s:any)=>s.sectionCode==='1-6');const review=result.sections.find((s:any)=>s.sectionCode==='1-7')
 assert.equal(recap.questions.length,1);assert.equal(review.questions.length,3);assert.ok(recap.blocks.length&&review.blocks.length);assert.deepEqual(result.excludedPhysicalPages,[50]);assert.equal(new Set(result.sections.flatMap((s:any)=>s.questions.map((q:any)=>q.key))).size,4)
})

test('1-1 semantic entities retain exact support, cross-page diagrams and original worked solutions',()=>{
 const sample=require('../scripts/policies/grade7-math-1-1-structure');const fixture:any=value().textbookStructure
 const candidate=sample({...fixture,sectionCode:'1-1',title:'认识三角形'},Array.from({length:14},(_,i)=>({pageNumber:i+9,text:'raw page'})))
 assert.equal(candidate.knowledgePoints.length,17);assert.equal(candidate.figures.length,39);assert.equal(candidate.questions.length,30);assert.equal(candidate.exampleSolutions.length,4)
 assert.ok(readTextbookStructure({textbookStructure:candidate},source))
 const median=candidate.knowledgePoints.find((point:any)=>point.key.endsWith('triangle-median-definition'))
 assert.ok(median.figureKeys.includes('1-1:figure:1-17'));assert.equal(candidate.figures.find((figure:any)=>figure.key==='1-1:figure:1-17').pageNumber,17)
 assert.equal(candidate.blocks.find((block:any)=>block.key==='1-1:block:median').pageNumber,18)
 const heights=candidate.knowledgePoints.find((point:any)=>point.key.endsWith('triangle-altitude-lines-concurrency'));assert.equal(heights.definition,'三角形的三条高所在的直线交于一点。')
 assert.ok(candidate.figures.some((figure:any)=>figure.key==='1-1:figure:angle-classification'))
 for(const point of candidate.knowledgePoints){assert.equal(point.aiExplanation.label,'AI整理');assert.equal(point.aiExplanation.state,'pending_human_review');assert.ok(!point.name.includes('未命名'))}
 assert.ok(candidate.questions.every((question:any)=>question.answerState==='missing'&&!question.scoreable))
 candidate.knowledgePoints[0].definition='原书没有说三角形四条边';assert.equal(readTextbookStructure({textbookStructure:candidate},source),null)
})
test('AI explanation, example-solution and unlocated page preview contracts fail closed',()=>{
 const invalid:any=value();invalid.textbookStructure.knowledgePoints[0].aiExplanation=null;assert.equal(readTextbookStructure(invalid,source),null)
 const invalidLink:any=value();invalidLink.textbookStructure.exampleSolutions=[{exampleBlockKey:'b',solutionBlockKey:'b',state:'source_checked'}];assert.equal(readTextbookStructure(invalidLink,source),null)
 const previews:any=value();previews.textbookStructure.pagePreviews=[{pageNumber:41,imageData:'data:image/png;base64,AA==',state:'needs_review',purpose:'whole_page_unlocated'}];assert.ok(readTextbookStructure(previews,source));previews.textbookStructure.pagePreviews.push(previews.textbookStructure.pagePreviews[0]);assert.equal(readTextbookStructure(previews,source),null)
})

test('book editorial references remain complete, review scopes reuse entities and renamed questions stay attached',()=>{
 const draft=require('../scripts/policies/grade7-math-book-editorial.json');const organize=require('../scripts/policies/grade7-math-book-semantic');const correct=require('../scripts/policies/grade7-math-semantic-source-corrections')
 const sections=draft.sections.map((item:any)=>({...value().textbookStructure,sectionCode:item.sectionCode,title:item.sectionCode,figures:[],questions:[],knowledgePoints:[],blocks:[...new Set(item.points.flatMap((point:any)=>point.blockKeys))].map((key:any)=>({key,text:'完整OCR支撑段落',sourceText:'完整OCR支撑段落',pageNumber:23,column:'原文',role:'explanation',figureKeys:[],state:'needs_review'}))}))
 const raw=Array.from({length:210},(_,i)=>({pageNumber:i+1,text:'原始OCR'}));const triangle=require('../scripts/policies/grade7-math-1-1-structure')({...value().textbookStructure,sectionCode:'1-1',title:'认识三角形'},raw);sections.push(triangle)
 const distance=require('../scripts/policies/grade7-math-1-4-structure')(value().textbookStructure,raw);sections[sections.findIndex((section:any)=>section.sectionCode==='1-4')]=distance
 const artifact={pdfHash:draft.pdfHash,sections};correct(artifact);organize(artifact)
 assert.equal(sections.reduce((n:number,s:any)=>n+s.knowledgePoints.length,0),84)
 for(const section of sections){for(const point of section.knowledgePoints){assert.ok(point.definition);assert.equal(point.aiExplanation.state,'pending_human_review');assert.ok(point.blockKeys.length)}for(const ref of section.reviewReferences||[]){assert.ok(sections.find((s:any)=>s.sectionCode===ref.sectionCode).knowledgePoints.some((p:any)=>p.key===ref.knowledgePointKey))}}
 assert.equal(distance.knowledgePoints.length,3);assert.ok(distance.questions.every((q:any)=>q.knowledgePointKeys.every((key:string)=>distance.knowledgePoints.some((point:any)=>point.key===key))))
 const checked=sections.find((s:any)=>s.sectionCode==='6-2').blocks.find((block:any)=>block.key==='6-2:p170:b21');assert.match(checked.text,/k≠0/);assert.match(checked.text,/y=\(4\/50\)x/);assert.equal(checked.sourceText,'完整OCR支撑段落')
})
