import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readTextbookStructure, structuredSourceIdentityMatches } from '../src/courses-admin/textbook-structured-content'
const source={documentVersionRef:'document-version:398:1',sectionVersionRef:'section:1-4'}
function value(){return {textbookStructure:{schemaVersion:1,title:'利用三角形全等测距离',sectionCode:'1-4',batchId:'test',status:'pending_human_review',source:{pdfDocumentId:397,contentDocumentVersionRef:'document-version:515:1',pdfHash:'a'.repeat(64),manifestHash:'b'.repeat(64),bindingDocumentVersionRef:source.documentVersionRef,bindingSectionVersionRef:source.sectionVersionRef},blocks:[{key:'b',text:'在△ABC和△DEC中，∠ACB=∠DCE，所以△ABC≌△DEC。',column:'尝试·思考',pageNumber:41,role:'explanation',figureKeys:['f']}],figures:[{key:'f',caption:'图1-42',state:'source_checked',pageNumber:41,labels:['A','B','C','D','E']}],knowledgePoints:[{key:'kp',name:'对应边相等',state:'pending',blockKeys:['b']}],questions:[{key:'q',blockKeys:['b'],knowledgePointKeys:['kp'],scoreable:false,answerState:'missing',relationState:'needs_review'}],issues:[]}}}
test('pending candidate references full blocks without inheriting approval',()=>{assert.ok(readTextbookStructure(value(),source));assert.equal(readTextbookStructure(value(),null),null);assert.equal(readTextbookStructure(value(),{...source,documentVersionRef:'other'}),null)})
test('teaching themes only group existing pending knowledge points',()=>{
 const fixture:any=value();fixture.textbookStructure.teachingThemes=[{key:'theme:basics',order:1,name:'基本概念',knowledgePointKeys:['kp'],state:'pending_human_review'}]
 assert.ok(readTextbookStructure(fixture,source));fixture.textbookStructure.teachingThemes[0].knowledgePointKeys=['missing'];assert.equal(readTextbookStructure(fixture,source),null)
 fixture.textbookStructure.teachingThemes[0].knowledgePointKeys=['kp','kp'];assert.equal(readTextbookStructure(fixture,source),null)
 fixture.textbookStructure.teachingThemes=[{key:'theme:basics',order:1,name:'基本概念',knowledgePointKeys:['kp'],state:'pending_human_review'},{key:'theme:next',order:1,name:'下一主题',knowledgePointKeys:['kp'],state:'pending_human_review'}];assert.equal(readTextbookStructure(fixture,source),null)
 fixture.textbookStructure.teachingThemes=[{key:'theme:basics',order:1,name:'基本概念',knowledgePointKeys:['kp'],state:'pending_human_review'},{key:'theme:next',order:2,name:'下一主题',knowledgePointKeys:['kp'],state:'pending_human_review'}];assert.equal(readTextbookStructure(fixture,source),null)
})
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

test('wholebook typed parents keep nested parts, procedure and original partial answer boundaries',()=>{
 const fixture:any=value();const q=fixture.textbookStructure.questions[0];q.kind='exercise';q.stem='原题';q.parts=[{key:'q:part:3',label:'3',text:'第三问'},{key:'q:part:3:1',label:'①',text:'嵌套子问',parentKey:'q:part:3'}];q.procedureSteps=['一步','二步'];q.answerState='original_partial';q.originalSolutionText='原书部分思考';
 assert.ok(readTextbookStructure(fixture,source));q.parts[1].parentKey='missing';assert.equal(readTextbookStructure(fixture,source),null);q.parts[1].parentKey='q:part:3';delete q.originalSolutionText;assert.equal(readTextbookStructure(fixture,source),null);q.answerState='original_solution';assert.equal(readTextbookStructure(fixture,source),null)
})
test('offline recap sidecars require one complete committed textbook package',async()=>{
 const fs=await import('node:fs/promises'),os=await import('node:os'),path=await import('node:path'),crypto=await import('node:crypto');const {readPrivateOfflineStructureCandidate,readPrivateStructureCandidate,grade7RecapCommitFilename}=await import('../src/courses-admin/textbook-structure-candidate-storage');const root=await fs.mkdtemp(path.join(os.tmpdir(),'recap-private-')),before=process.env.DOCUMENT_VERSION_SOURCE_ROOT;process.env.DOCUMENT_VERSION_SOURCE_ROOT=root;
 const courseId=701,grade7PdfHash='6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea',grade7ManifestHash='f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f',recaps=['1-6','2-5','3-4','5-4'] as const
 const envelope=(payload:any,sectionCode=payload.sectionCode)=>({schemaVersion:1,courseId,lessonId:null,sectionCode,anchorLessonId:693,payloadHash:crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex'),payload})
 try{
  const dir=path.join(root,'teacher-structure-candidates',String(courseId)),markerPath=path.join(dir,grade7RecapCommitFilename),candidates=new Map<string,any>(),bytes=new Map<string,Buffer>();await fs.mkdir(dir,{recursive:true})
  for(const sectionCode of recaps){const candidate:any=value().textbookStructure;candidate.sectionCode=sectionCode;candidate.source.bindingScope='course_source_anchor';candidate.source.pdfHash=grade7PdfHash;candidate.source.manifestHash=grade7ManifestHash;candidates.set(sectionCode,candidate);const stored=Buffer.from(JSON.stringify(envelope(candidate)));bytes.set(sectionCode,stored);await fs.writeFile(path.join(dir,`offline-${sectionCode}.json`),stored)}
  const entries=recaps.map(sectionCode=>({sectionCode,candidateFilename:`offline-${sectionCode}.json`,envelopeSha256:crypto.createHash('sha256').update(bytes.get(sectionCode)!).digest('hex')}))
  const marker=(overrides:any={})=>({schemaVersion:1,action:'grade7_math_recaps_review_candidate_commit',packageRef:'grade7-upper-math-recaps-review-candidate-v1',courseId,anchorLessonId:693,source:{pdfSha256:grade7PdfHash,manifestSha256:grade7ManifestHash,contentDocumentVersionRef:candidates.get('1-6').source.contentDocumentVersionRef,bindingDocumentVersionRef:source.documentVersionRef,bindingSectionVersionRef:source.sectionVersionRef,sourceMode:'manifest'},entries,...overrides})
  for(const sectionCode of recaps)assert.equal(await readPrivateOfflineStructureCandidate(courseId,sectionCode),null,'no marker hides the whole group')
  await fs.writeFile(markerPath,JSON.stringify(marker({entries:entries.slice(0,3)})));assert.equal(await readPrivateOfflineStructureCandidate(courseId,'1-6'),null,'partial marker hides the whole group')
  await fs.writeFile(markerPath,'{');assert.equal(await readPrivateOfflineStructureCandidate(courseId,'1-6'),null,'invalid marker hides the whole group')
  await fs.writeFile(markerPath,JSON.stringify(marker({source:{...marker().source,manifestSha256:'c'.repeat(64)}})));assert.equal(await readPrivateOfflineStructureCandidate(courseId,'1-6'),null,'wrong textbook source hides the group')
  await fs.writeFile(markerPath,JSON.stringify(marker({courseId:702})));assert.equal(await readPrivateOfflineStructureCandidate(courseId,'1-6'),null,'wrong marker course hides the group')
  await fs.writeFile(markerPath,JSON.stringify(marker({entries:entries.map((entry,index)=>index===0?{...entry,envelopeSha256:'a'.repeat(64)}:entry)})));for(const sectionCode of recaps)assert.equal(await readPrivateOfflineStructureCandidate(courseId,sectionCode),null,'one mismatched envelope hash hides every recap')
  await fs.writeFile(markerPath,`${JSON.stringify(marker())}${' '.repeat(64*1024)}`);assert.equal(await readPrivateOfflineStructureCandidate(courseId,'1-6'),null,'oversized marker hides the group')
  const outside=path.join(root,'outside-marker.json');await fs.writeFile(outside,JSON.stringify(marker()));await fs.unlink(markerPath);await fs.symlink(outside,markerPath);assert.equal(await readPrivateOfflineStructureCandidate(courseId,'1-6'),null,'symlink marker hides the group');await fs.unlink(markerPath)
  await fs.writeFile(markerPath,JSON.stringify(marker()));for(const sectionCode of recaps)assert.ok(await readPrivateOfflineStructureCandidate(courseId,sectionCode),'complete marker exposes every recap')
  const payload=candidates.get('1-6'),file=path.join(dir,'offline-1-6.json'),valid=envelope(payload);assert.equal(await readPrivateOfflineStructureCandidate(62,'1-6'),null);assert.equal(await readPrivateOfflineStructureCandidate(courseId,'../../outside'),null)
  const foreignPayload={...payload,source:{...payload.source,pdfHash:'c'.repeat(64)}};await fs.writeFile(file,JSON.stringify(envelope(foreignPayload)));for(const sectionCode of recaps)assert.equal(await readPrivateOfflineStructureCandidate(courseId,sectionCode),null,'a changed sidecar hides every recap')
  const wrongCodePayload={...payload,sectionCode:'1-4'};await fs.writeFile(path.join(dir,'offline-1-4.json'),JSON.stringify(envelope(wrongCodePayload)));assert.equal(await readPrivateOfflineStructureCandidate(courseId,'1-4'),null)
  await fs.writeFile(path.join(dir,'693.json'),JSON.stringify({...valid,lessonId:693}));assert.equal(await readPrivateStructureCandidate(courseId,693,source),null)
 }finally{if(before===undefined)delete process.env.DOCUMENT_VERSION_SOURCE_ROOT;else process.env.DOCUMENT_VERSION_SOURCE_ROOT=before;await fs.rm(root,{recursive:true,force:true})}
})


test('registered PDF source mode requires trusted current PDF hash and the same binding version',()=>{
 const candidate:any=value().textbookStructure;candidate.source.sourceMode='registered_pdf';candidate.source.contentDocumentVersionRef=source.documentVersionRef
 const original={id:397,knowledgeBaseId:56,fileType:'pdf',fileHash:'a'.repeat(64)},version={id:6,versionRef:source.documentVersionRef,sourceFileType:'pdf',sourceFileHash:'a'.repeat(64),status:'ready',document:{knowledgeBaseId:56,currentReadyVersionId:6}}
 assert.equal(structuredSourceIdentityMatches(candidate,56,original,version),true)
 for(const wrong of [{...version,sourceFileType:'json'},{...version,sourceFileHash:'b'.repeat(64)},{...version,document:{knowledgeBaseId:55,currentReadyVersionId:6}},{...version,document:{knowledgeBaseId:56,currentReadyVersionId:7}}])assert.equal(structuredSourceIdentityMatches(candidate,56,original,wrong),false)
 candidate.source.bindingDocumentVersionRef='stale';assert.equal(structuredSourceIdentityMatches(candidate,56,original,version),false)
})
test('example analysis, optional subquestion and two original tables keep distinct bounded references',()=>{
 const fixture:any=value(),s=fixture.textbookStructure,q=s.questions[0];s.blocks.push({...s.blocks[0],key:'analysis',figureKeys:[],role:'explanation'});q.analysisBlockKeys=['analysis'];q.parts=[{key:'q:part:1',label:'1',text:'必做'},{key:'q:part:2',label:'2',text:'选做',optional:true,sourceMarker:'※'}];s.blocks[0].tables=[{headers:['x','y'],rows:[['','']]},{headers:['x','y'],rows:[['','']]}]
 assert.ok(readTextbookStructure(fixture,source));q.analysisBlockKeys=['missing'];assert.equal(readTextbookStructure(fixture,source),null);q.analysisBlockKeys=['analysis'];q.parts[1].sourceMarker='fake';assert.equal(readTextbookStructure(fixture,source),null);q.parts[1].sourceMarker='※';s.blocks[0].tables[1].rows=[[null,'']];assert.equal(readTextbookStructure(fixture,source),null)
})
test('offline code packages are keyed by immutable textbook source identity',async()=>{
 const {offlineStructureCodes}=await import('../src/courses-admin/textbook-structure-candidate-storage');const grade7PdfHash='6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea',grade8PdfHash='aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7'
 assert.deepEqual(offlineStructureCodes({pdfHash:grade7PdfHash}),['1-6','2-5','3-4','5-4']);assert.equal(offlineStructureCodes({pdfHash:grade8PdfHash}).length,15);assert.ok(offlineStructureCodes({pdfHash:grade8PdfHash}).includes('TOTAL-1'));assert.ok(offlineStructureCodes({pdfHash:grade8PdfHash}).includes('P1-2'));assert.deepEqual(offlineStructureCodes({pdfHash:'c'.repeat(64)}),[])
 const all=offlineStructureCodes();assert.equal(all.length,17);assert.ok(all.includes('1-6'));assert.ok(all.includes('TOTAL-1'))
})

test('cross-section original diagram keeps its actual earlier page',()=>{
 const fixture:any=value();fixture.textbookStructure.sectionCode='3-2';fixture.textbookStructure.blocks[0].pageNumber=82;fixture.textbookStructure.figures[0].key='3-1:figure:3-1';fixture.textbookStructure.figures[0].pageNumber=57;fixture.textbookStructure.blocks[0].figureKeys=['3-1:figure:3-1'];assert.ok(readTextbookStructure(fixture,source))
})
