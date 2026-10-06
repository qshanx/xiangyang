import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, unlinkSync, rmdirSync, realpathSync, lstatSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { resolve, join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { candidateRecoveryState, offlineStructureCodes } from '../src/courses-admin/textbook-structure-candidate-storage'
import { readTextbookStructure, structuredSourceIdentityMatches } from '../src/courses-admin/textbook-structured-content'
const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex')
const args=process.argv.slice(2); const flag=(name:string)=>{const i=args.indexOf(`--${name}`);return i<0?undefined:args[i+1]}
const projectRoot=flag('project-root')!
const grade8=flag('book')==='grade8-math';if(flag('book')&&!grade8)throw Error('UNKNOWN_BOOK')
const book=grade8?{courseId:58,knowledgeBaseId:56,pdfDocumentId:391,contentVersionRef:'document-version:392:1',pdfHash:'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7',name:'八年级上册数学鲁教版（五·四学制）'}:{courseId:62,knowledgeBaseId:51,pdfDocumentId:397,contentVersionRef:'document-version:515:1',pdfHash:'6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea',name:'七年级上册数学·鲁教版（五·四学制）'}
const offlineCodes=offlineStructureCodes(book)
const prisma=new PrismaClient({datasources:{db:{url:'postgresql://xiangyang_staging@127.0.0.1:55433/xiangyang_staging?schema=public'}}})
function atomic(file:string,bytes:Buffer|string){const temp=`${file}.${randomUUID()}.tmp`;writeFileSync(temp,bytes,{flag:'wx',mode:0o600});renameSync(temp,file)}
async function main(){
 if(!projectRoot)throw Error('PROJECT_ROOT_REQUIRED')
 const identity=(await prisma.$queryRawUnsafe<any[]>("SELECT current_database() AS db,inet_server_port() AS port,current_setting('data_directory') AS data"))[0]
 if(identity.db!=='xiangyang_staging'||identity.port!==55433||identity.data!==resolve(projectRoot,'.local-staging/postgres/data'))throw Error('FIXED_STAGING_IDENTITY_MISMATCH')
 const defaultRoot=resolve(projectRoot,'.local-staging/private-assets/document-version-source')
 const storageRoot=resolve(flag('source-root')||defaultRoot)
 const currentMainRoot='/private/tmp/xiangyang-main-integration-knowledge/.local-staging/private-assets/document-version-source'
 if(![defaultRoot,currentMainRoot].includes(storageRoot)||realpathSync(storageRoot)!==storageRoot)throw Error('FIXED_SOURCE_ROOT_MISMATCH')
 const root=join(storageRoot,'teacher-structure-candidates');mkdirSync(root,{recursive:true,mode:0o700})
 if(realpathSync(root)!==root)throw Error('CANDIDATE_ROOT_SYMLINK_REJECTED')
 const courseDirectory=join(root,String(book.courseId));mkdirSync(courseDirectory,{recursive:true,mode:0o700});if(realpathSync(courseDirectory)!==courseDirectory)throw Error('CANDIDATE_COURSE_DIRECTORY_SYMLINK_REJECTED')
 const lock=join(root,'.import-lock');mkdirSync(lock,{mode:0o700})
 try{
  if(flag('rollback')){
   const backup=JSON.parse(readFileSync(flag('rollback')!,'utf8'));if(backup.schemaVersion!==1||!Array.isArray(backup.entries))throw Error('ROLLBACK_SCHEMA_INVALID')
   const states=backup.entries.map((entry:any)=>{
    if(entry.courseId!==book.courseId||!(Number.isSafeInteger(entry.lessonId)&&entry.lessonId>0 || entry.lessonId===null&&offlineCodes.includes(entry.sectionCode))||!(/^[a-f0-9]{64}$/.test(entry.appliedHash))||(entry.previous!==null&&typeof entry.previous!=='string'))throw Error('ROLLBACK_SCOPE_INVALID')
    const file=join(courseDirectory,entry.lessonId===null?`offline-${entry.sectionCode}.json`:`${entry.lessonId}.json`);let current:Buffer|null=null
    try{if(lstatSync(file).isSymbolicLink())throw Error('CANDIDATE_FILE_SYMLINK_REJECTED');current=readFileSync(file)}catch(error){if((error as any).code!=='ENOENT')throw error}
    const state=candidateRecoveryState(current?hash(current):null,entry.appliedHash,entry.previous===null?null:hash(Buffer.from(entry.previous,'base64')))
    if(state==='conflict')throw Error('ROLLBACK_CANDIDATE_CHANGED');return {entry,file,state}
   })
   if(args.includes('--rollback-dry-run')){console.log(JSON.stringify({recoverable:true,applied:states.filter((item:any)=>item.state==='applied').length,unchanged:states.filter((item:any)=>item.state==='unchanged').length,databaseWrites:0,fileWrites:0}));return}
   for(const {entry,file,state} of states){if(state==='unchanged')continue;if(entry.previous===null)unlinkSync(file);else atomic(file,Buffer.from(entry.previous,'base64'))}
   console.log(JSON.stringify({restored:states.filter((item:any)=>item.state==='applied').length,unchanged:states.filter((item:any)=>item.state==='unchanged').length,databaseWrites:0}));return
  }
  const expectedBackup=flag('expected-current-backup')?JSON.parse(readFileSync(flag('expected-current-backup')!,'utf8')):null
  if(expectedBackup&&(expectedBackup.schemaVersion!==1||!Array.isArray(expectedBackup.entries)))throw Error('EXPECTED_BACKUP_INVALID')
  const manifestBytes=readFileSync(flag('manifest')!);const artifact=JSON.parse(readFileSync(flag('artifact')!,'utf8'));const manifest=JSON.parse(manifestBytes.toString());const pdf=readFileSync(flag('pdf')!)
  if(hash(manifestBytes)!==artifact.manifestHash||manifest.source.sha256!==artifact.pdfHash||hash(pdf)!==artifact.pdfHash)throw Error('INPUT_SOURCE_HASH_MISMATCH')
  for(const candidate of artifact.sections){for(const ref of candidate.reviewReferences||[]){const referenced=artifact.sections.find((section:any)=>section.sectionCode===ref.sectionCode)?.knowledgePoints.find((point:any)=>point.key===ref.knowledgePointKey);if(!referenced||referenced.name!==ref.name)throw Error('REVIEW_REFERENCE_INVALID')}}
  const course=await prisma.course.findUniqueOrThrow({where:{id:book.courseId}});if(course.name!==book.name||course.defaultKnowledgeBaseId!==book.knowledgeBaseId)throw Error('TARGET_BOOK_MISMATCH')
  const original=await prisma.knowledgeDocument.findUnique({where:{id:book.pdfDocumentId}});const contentVersion=await prisma.knowledgeDocumentVersion.findUnique({where:{versionRef:book.contentVersionRef},include:{document:true}})
  const lessons=await prisma.chapter.findMany({where:{courseId:book.courseId,type:'lesson'}});const entries:any[]=[];const unboundSections:string[]=[]
  for(const candidate of artifact.sections.filter((s:any)=>!flag('section-code')||s.sectionCode===flag('section-code'))){const lesson=lessons.find(l=>grade8 ? l.title===candidate.title : l.title===`${candidate.sectionCode} ${candidate.title}`||(candidate.sectionCode==='TOTAL-1'&&l.title==='总复习题'));if(!lesson && !offlineCodes.includes(candidate.sectionCode))throw Error('UNKNOWN_UNBOUND_SECTION');const anchor=lesson||lessons[0];if(!anchor)throw Error('COURSE_SOURCE_ANCHOR_MISSING');if(!lesson)unboundSections.push(candidate.sectionCode)
   const bindings=await prisma.courseContentScopeBinding.findMany({where:{lessonId:anchor.id,status:'active'},include:{sectionVersion:true,documentVersion:{include:{document:true}}}})
   if(bindings.length!==1||!bindings[0].sectionVersion||bindings[0].documentVersion.document.knowledgeBaseId!==book.knowledgeBaseId||bindings[0].documentVersion.status!=='ready'||bindings[0].documentVersion.document.currentReadyVersionId!==bindings[0].documentVersion.id)throw Error('BINDING_INVALID')
   if(grade8&&lesson&&bindings[0].sectionVersion.sectionRef!==candidate.source.bindingSectionVersionRef)throw Error('SECTION_BINDING_MISMATCH')
   const source={documentVersionRef:bindings[0].documentVersion.versionRef,sectionVersionRef:bindings[0].sectionVersion!.sectionRef};candidate.source.bindingDocumentVersionRef=source.documentVersionRef;candidate.source.bindingSectionVersionRef=source.sectionVersionRef;if(!lesson)candidate.source.bindingScope='course_source_anchor'
   if(!readTextbookStructure({textbookStructure:candidate},source)||!structuredSourceIdentityMatches(candidate,book.knowledgeBaseId,original,contentVersion))throw Error('CANDIDATE_IDENTITY_INVALID')
   const file=join(courseDirectory,lesson?`${lesson.id}.json`:`offline-${candidate.sectionCode}.json`);if(existsSync(file)&&lstatSync(file).isSymbolicLink())throw Error('CANDIDATE_FILE_SYMLINK_REJECTED');const previous=existsSync(file)?readFileSync(file):null
   const payload=JSON.stringify({schemaVersion:1,courseId:book.courseId,lessonId:lesson?.id??null,...(!lesson?{sectionCode:candidate.sectionCode,anchorLessonId:anchor.id}:{}),payloadHash:hash(JSON.stringify(candidate)),payload:candidate})
   const expected=expectedBackup?.entries.find((entry:any)=>entry.courseId===book.courseId&&(lesson?entry.lessonId===lesson.id:entry.sectionCode===candidate.sectionCode))?.appliedHash??flag('expected-candidate-hash')
   if(previous&&previous.toString()!==payload&&expected!==hash(previous))throw Error('EXISTING_CANDIDATE_CONFLICT')
   entries.push({courseId:book.courseId,lessonId:lesson?.id??null,...(!lesson?{sectionCode:candidate.sectionCode}:{}),previous:previous?.toString('base64')??null,appliedHash:hash(payload),payload,file})
  }
  if(args.includes('--apply')){if(!flag('backup'))throw Error('BACKUP_REQUIRED');const backup={schemaVersion:1,entries:entries.map(({payload,file,...entry})=>entry),unboundSections};writeFileSync(flag('backup')!,JSON.stringify(backup,null,2),{flag:'wx',mode:0o600});mkdirSync(join(root,String(book.courseId)),{recursive:true,mode:0o700});
   for(const [digest,bytes] of [[artifact.pdfHash,pdf],[artifact.manifestHash,manifestBytes]] as [string,Buffer][]){const file=join(storageRoot,'sha256',digest.slice(0,2),digest);mkdirSync(resolve(file,'..'),{recursive:true,mode:0o700});if(existsSync(file)){if(hash(readFileSync(file))!==digest)throw Error('IMMUTABLE_SOURCE_CORRUPT')}else writeFileSync(file,bytes,{flag:'wx',mode:0o600})}
   for(const entry of entries)atomic(entry.file,entry.payload)
  }
  console.log(JSON.stringify({applied:args.includes('--apply'),lessons:entries.filter(e=>e.lessonId!==null).length,offlineSections:entries.filter(e=>e.lessonId===null).length,unboundSections,databaseWrites:0}))
 }finally{rmdirSync(lock)}
}
main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>prisma.$disconnect())
