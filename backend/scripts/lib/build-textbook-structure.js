const { createHash } = require('node:crypto')
const hash = value => createHash('sha256').update(value).digest('hex')
const columnRole = value => /随堂练习|习题/.test(value) ? 'exercise' : /复习题|回顾/.test(value) ? 'review' : /尝试|思考|观察|交流|讨论|探究|做一做|议一议/.test(value) ? 'activity' : /例\s*\d/.test(value) ? 'example' : /^解[：:]/.test(value) ? 'solution' : 'unclassified'
const column = /^(尝试[•·・]思考|观察[•·・]交流|讨论[•·・]交流|随堂练习|习题\s*[\d.]+|知识技能|问题解决|复习题.*|回顾与思考|做一做|议一议|例\s*\d+.*|解[：:].*)$/
function build(manifest, manifestHash) {
 const sections = new Map(); const excluded = []
 const pages = manifest.pages.flatMap(page => {
  const lines=page.text.split('\n'); const recapIndex=lines.findIndex(line=>line.trim()==='回顾与思考')
  const prefix=lines.slice(0,recapIndex).filter(line=>line.trim()&&!/^(数学\s*七年级|第[一二三四五六]章)/.test(line.trim()))
  if(recapIndex<0||!prefix.length)return [page]
  const chapter=manifest.outline.find(ch=>ch.chapterLabel===page.sectionPath?.[0]);const recap=chapter?.sections.findIndex(sec=>sec.sectionTitle==='回顾与思考');const previous=chapter?.sections[(recap??0)-1]
  if(!previous)return [page]
  return [{...page,text:lines.slice(0,recapIndex).join('\n'),title:`${previous.sectionNo} ${previous.sectionTitle}`,sectionPath:[chapter.chapterLabel,chapter.chapterTitle,`${previous.sectionNo} ${previous.sectionTitle}`]},{...page,text:lines.slice(recapIndex).join('\n')}]
 })
 for (const page of pages) {
  const item = manifest.outline.flatMap(ch => ch.sections.map(sec => ({...sec, chapter:ch}))).find(sec => page.sectionPath?.[0] === sec.chapter.chapterLabel && (page.sectionPath?.at(-1) === `${sec.sectionNo} ${sec.sectionTitle}` || page.title === `${sec.sectionNo} ${sec.sectionTitle}`))
  if (item && !item.sectionCode && item.chapter.chapterLabel === '总复习题') item.sectionCode = 'TOTAL-1'
  if (item && page.text.split('\n').map(line=>line.trim()).some(line=>/^第[一二三四五六]章$/.test(line) && line!==item.chapter.chapterLabel)) { excluded.push(page.pageNumber); continue }
  if (!item || !item.sectionCode || item.sectionCode === 'APP-1') { excluded.push(page.pageNumber); continue }
  let section = sections.get(item.sectionCode)
  if (!section) { section={schemaVersion:1,batchId:`math-structure:${manifestHash.slice(0,16)}:v1`,sectionCode:item.sectionCode,title:item.sectionTitle,status:'pending_human_review',source:{pdfDocumentId:397,contentDocumentVersionRef:'document-version:515:1',pdfHash:'6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea',manifestHash,bindingDocumentVersionRef:'',bindingSectionVersionRef:''},blocks:[],figures:[],knowledgePoints:[],questions:[],issues:['自动候选：正文、题目边界、图形及知识点归属需要对照原书，未人工通过。']}; sections.set(item.sectionCode,section) }
  let activeColumn = section.blocks.at(-1)?.column || '正文'; let role=columnRole(activeColumn); let lines=[]
  const flush=()=>{if(!lines.length)return; const raw=lines.join('\n'); const key=`${item.sectionCode}:p${page.pageNumber}:b${section.blocks.length+1}`;const block={key,pageNumber:page.pageNumber,role,column:activeColumn,text:raw,sourceText:raw,figureKeys:[],state:'needs_review'};section.blocks.push(block);lines=[];if(['exercise','review'].includes(role) && /^\d+[.．、]/.test(raw)){section.questions.push({key:`${key}:q`,originalNumber:raw.match(/^\d+/)[0],column:activeColumn,blockKeys:[key],knowledgePointKeys:[],relationState:'needs_review',answerState:'missing',scoreable:false})}if(['unclassified','explanation'].includes(role)&& /叫做|称为|一般地|定义|定理|性质/.test(raw)){ section.knowledgePoints.push({key:`${key}:kp`,name:'未命名讲解候选（需确定知识点粒度）',blockKeys:[key],state:'pending'})}}
  for(const line of page.text.split('\n')) {
   const rawTrim=line.trim(); const trim=/^复习题[\d\s]*$/.test(rawTrim)?'复习题':rawTrim; if(!trim)continue
   if(/^\d{1,3}$/.test(trim)||/^(数学\s*七年级|第[一二三四五六]章[|｜]?)/.test(trim)|| (trim === item.sectionTitle && !column.test(trim))) {flush();continue}
   if(column.test(trim)){flush(); const previousRole=role;activeColumn=/^(知识技能|问题解决)$/.test(trim)?`${activeColumn.split(' · ')[0]} · ${trim}`:trim;role=/^(知识技能|问题解决)$/.test(trim)?(['exercise','review'].includes(previousRole)?previousRole:'exercise'):columnRole(trim);if(/^例|^解[：:]/.test(trim))lines.push(line);continue}
   if(/^(图\s*\d+[-－—]\d+|[（(]第\d+题[）)])$/.test(trim)) {const key=`${item.sectionCode}:p${page.pageNumber}:f${section.figures.length+1}`;section.figures.push({key,pageNumber:page.pageNumber,caption:/图|题/.test(trim)?trim:'图内标注候选',labels:/图|题/.test(trim)?[]:trim.split(/\s*/).filter(Boolean),state:'needs_review'});section.issues.push(`物理${page.pageNumber}页图形与阅读顺序待核`);continue}
   if(/^\d+[.．、]/.test(trim)&&['exercise','review'].includes(role))flush()
   lines.push(line)
  }
  flush()
 }
 for(const chapter of manifest.outline){
  const recap=chapter.sections.find(section=>section.sectionTitle==='回顾与思考')
  const review=chapter.sections.find(section=>section.sectionTitle==='复习题')
  if(!recap||!review||sections.has(recap.sectionCode))continue
  const section=sections.get(review.sectionCode);if(!section)continue
  const moved=section.blocks.filter(block=>block.column==='回顾与思考')
  if(!moved.length)continue
  const keys=new Set(moved.map(block=>block.key));const subset={...section,sectionCode:recap.sectionCode,title:recap.sectionTitle,blocks:moved,figures:[],knowledgePoints:section.knowledgePoints.filter(point=>point.blockKeys.some(key=>keys.has(key))),questions:section.questions.filter(question=>question.blockKeys.some(key=>keys.has(key))),issues:[...section.issues,'同页按“回顾与思考”与“复习题”原书栏目边界拆分；人工未核。']}
  section.blocks=section.blocks.filter(block=>!keys.has(block.key));section.questions=section.questions.filter(question=>!question.blockKeys.some(key=>keys.has(key)));section.knowledgePoints=section.knowledgePoints.filter(point=>!point.blockKeys.some(key=>keys.has(key)));sections.set(recap.sectionCode,subset)
 }
 for(const section of sections.values()){ section.issues=[...new Set(section.issues)] }
 return {schemaVersion:1,manifestHash,pdfHash:'6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea',sections:[...sections.values()],excludedPhysicalPages:excluded}
}
module.exports={build,hash}
