/** Explicit UI preview: synthetic data only, with no calls to production test APIs. */
const query = new URLSearchParams(window.location.search)
export const testCenterPreviewEnabled = window.location.pathname === '/prototype/test-center'
  && query.get('preview') !== '0'
  && import.meta.env.VITE_TEST_CENTER_LIVE_ENABLED !== 'true'
const storageKey = 'xy-test-center-ui-preview-v1'
const id = () => crypto.randomUUID()
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const questions = () => [
  { id: id(), number: '一、1', type: 'single', material: '', stem: '计算 $\\frac{3}{4} + \\frac{1}{6}$，结果是（　）。', options: [{label:'A',content:'$\\frac{4}{10}$'},{label:'B',content:'$\\frac{11}{12}$'},{label:'C',content:'$\\frac{2}{3}$'},{label:'D',content:'$\\frac{5}{6}$'}], answer: 'B', analysis: '先通分：$\\frac{3}{4}=\\frac{9}{12}$，$\\frac{1}{6}=\\frac{2}{12}$，相加得到 $\\frac{11}{12}$。', rubric: '选择正确得 5 分。', maxCenti: 500, imageIds: [], warnings: [], source: {assetId:'original-math',page:1,region:'第一题'} },
  { id: id(), number: '一、2', type: 'blank', material: '', stem: '一个数的 $25\\%$ 是 18，这个数是 ______。', options: [], answer: '72', analysis: '设这个数为 $x$，则 $0.25x=18$，所以 $x=72$。', rubric: '答案正确得 5 分。', maxCenti: 500, imageIds: [], warnings: [], source: {assetId:'original-math',page:1,region:'第二题'} },
  { id: id(), number: '二、3', type: 'written', material: '', stem: '如图，三角形的底为 8 cm，高为 6 cm。求三角形的面积，并写出计算过程。', options: [], answer: '$8×6÷2=24$ 平方厘米。', analysis: '三角形面积等于底乘高再除以 2。注意最后写出面积单位。', rubric: '公式 3 分，计算 5 分，单位 2 分。', maxCenti: 1000, imageIds: ['figure-triangle'], warnings: [], source: {assetId:'original-math',page:1,region:'第三题配图'} },
]
function seed() {
 const math = questions(), english = [{...questions()[0],id:id(),number:'1',stem:'Choose the correct answer.\n\nShe ____ a book every evening.',options:[{label:'A',content:'read'},{label:'B',content:'reads'},{label:'C',content:'reading'},{label:'D',content:'to read'}],answer:'B',analysis:'主语 She 为第三人称单数，动词用 reads。',source:{assetId:'original-english',page:1,region:'第一题'},warnings:['请核对第 1 题的答案与原卷是否一致']}]
 const chinese = [{...questions()[2],id:id(),number:'1',stem:'阅读材料中，作者为什么反复描写“窗前的树”？请结合文本简要分析。',material:'窗前有一棵树。春天，它把嫩绿送进窗来；夏天，它筛下细碎的光；秋天，叶子落在书页上。我渐渐明白，时间从未离开，它只是换了一种模样。',imageIds:[],answer:'树在四季中的变化串联时间，寄托作者对生活与成长的感受。',analysis:'从结构和情感两个角度分析。'}]
 const now=new Date().toISOString()
 const papers:any[]=[{id:'paper-math',title:'分数与几何 · 单元巩固',subject:'数学',state:'ready',revision:1,draft:{questions:math},assets:[{id:'original-math',name:'分数与几何单元试卷.pdf',kind:'questions',mime:'image/svg+xml',createdAt:now}],updatedAt:now},{id:'paper-english',title:'英语时态 · 基础练习',subject:'英语',state:'draft',revision:1,draft:{questions:english},assets:[{id:'original-english',name:'英语练习题.jpg',kind:'questions',mime:'image/svg+xml',createdAt:now}],updatedAt:now},{id:'paper-chinese',title:'窗前的树 · 阅读理解',subject:'语文',state:'ready',revision:1,draft:{questions:chinese},assets:[],updatedAt:now}]
 const snap={title:papers[0].title,subject:'数学',questions:math}
 const a1={id:'attempt-review',studentId:101,name:'林小满',state:'submitted',revision:1,answers:math.map((q,i)=>({questionId:q.id,text:['B','72','8 × 6 = 48 平方厘米'][i],imageIds:[]})),preliminary:math.map((q,i)=>({questionId:q.id,earnedCenti:i===2?500:500,comment:i===2?'底与高识别正确，但计算时遗漏除以 2，建议得 5 分。':'答案正确。',recognizedText:''})),gradingState:'done',snapshot:snap,deadline:null}
 const a2={id:'attempt-open',studentId:101,name:'林小满',state:'assigned',revision:1,answers:[],snapshot:{...snap,title:'分数与几何 · 自主检测'},deadline:null}
 const done={...clone(a1),id:'attempt-done',state:'published',finalGrades:clone(a1.preliminary),totalCenti:1500,snapshot:{...snap,title:'上周练习 · 学习回顾'}}
 const tasks:any[]=[{id:'task-review',deadline:null,withdrawnAt:null,createdAt:now,version:{snapshot:snap},attempts:[{id:a1.id,studentId:101,name:'林小满',state:'submitted',totalCenti:null},{id:'attempt-other',studentId:102,name:'陈一诺',state:'answering',totalCenti:null}]}]
 return {papers,tasks,attempts:[a1,a2,done],classes:[{id:1,name:'六年级一班',students:[{student:{id:101,name:'林小满'}},{student:{id:102,name:'陈一诺'}},{student:{id:103,name:'许知远'}},{student:{id:104,name:'沈星禾'}}]},{id:2,name:'六年级二班',students:[{student:{id:105,name:'周晨'}},{student:{id:106,name:'唐悦'}}]}]}
}
let state:any
try { state=JSON.parse(sessionStorage.getItem(storageKey)||'null')||seed() } catch { state=seed() }
function persist(){sessionStorage.setItem(storageKey,JSON.stringify(state))}
export function resetTestCenterPreview(){state=seed();persist()}
export function previewAssetUrl(assetId:string){return assetId==='figure-triangle'||assetId.startsWith('crop-')?'/test-center-preview/triangle.svg':assetId==='original-english'?'/test-center-preview/english-paper.svg':'/test-center-preview/math-paper.svg'}
function updateAttempt(a:any){for(const t of state.tasks){const r=t.attempts.find((r:any)=>r.id===a.id);if(r){r.state=a.state;r.totalCenti=a.totalCenti}}}
export async function previewRequest(method:string,url:string,body?:any):Promise<any>{
 const role=url.startsWith('/teacher/')?'teacher':'student',path=url.replace(/^\/(teacher|student)\/test-center\//,'').split('/')
 const paper=state.papers.find((p:any)=>p.id===path[1]),attempt=state.attempts.find((a:any)=>a.id===path[1])
 let result:any
 if(path[0]==='classes')result=state.classes
 else if(path[0]==='papers'&&method==='GET')result=paper||state.papers.map((p:any)=>({...p,versions:[{_count:{tasks:state.tasks.filter((t:any)=>t.version.snapshot.title===p.title).length}}]}))
 else if(path[0]==='papers'&&method==='POST'&&path.length===1){result={id:id(),...body,state:'draft',revision:1,draft:{questions:[]},assets:[],updatedAt:new Date().toISOString()};state.papers.unshift(result)}
 else if(paper&&method==='PATCH'){Object.assign(paper,{title:body.title,draft:clone(body.draft),revision:paper.revision+1,state:'draft'});result=paper}
 else if(paper&&path[2]==='assets'){result=(body as FormData).getAll('files').map((f:any)=>({id:id(),name:f.name,kind:body.get('kind'),mime:'image/svg+xml',createdAt:new Date().toISOString()}));paper.assets.push(...result)}
 else if(paper&&path[2]==='recognize'){await new Promise(resolve=>setTimeout(resolve,700));if(body.mode==='answers'){paper.draft.questions.forEach((q:any)=>{if(!q.answer)q.answer='请在此填写标准答案'})}else{paper.draft.questions.push(...questions().map(q=>({...q,warnings:['示例识别结果，请体验校对并确认'],source:{...q.source,assetId:paper.assets[0]?.id||'original-math'}})))}paper.state='draft';paper.revision++;result=paper}
 else if(paper&&path[2]==='crop'){result={id:'crop-'+id(),name:'示例配图',kind:'figure',mime:'image/svg+xml'};paper.assets.push(result)}
 else if(paper&&path[2]==='confirm'){if(!paper.draft.questions.length||paper.draft.questions.some((q:any)=>!q.stem.trim()||!q.answer.trim()||q.warnings.length))throw new Error('请补齐题干、答案，并确认识别疑点');paper.state='ready';result=paper}
 else if(paper&&path[2]==='dispatch'){const snapshot={title:paper.title,subject:paper.subject,questions:clone(paper.draft.questions)};const recipients=body.studentIds.map((studentId:number)=>{const student=state.classes.flatMap((c:any)=>c.students).find((s:any)=>s.student.id===studentId)?.student;const a={id:id(),studentId,name:student?.name,state:'assigned',revision:1,answers:[],snapshot,deadline:body.deadline};state.attempts.unshift(a);return {id:a.id,studentId,name:a.name,state:a.state}});result={id:id(),deadline:body.deadline,withdrawnAt:null,createdAt:new Date().toISOString(),version:{snapshot},attempts:recipients};state.tasks.unshift(result)}
 else if(path[0]==='tasks'&&method==='GET')result=role==='teacher'?state.tasks:state.attempts.filter((a:any)=>a.studentId===101).map((a:any)=>({id:a.id,title:a.snapshot.title,state:a.state,deadline:a.deadline,totalCenti:a.totalCenti}))
 else if(path[0]==='tasks'&&method==='PATCH'){const t=state.tasks.find((t:any)=>t.id===path[1]);if(body.action==='withdraw'){t.withdrawnAt=new Date().toISOString();state.attempts=state.attempts.filter((a:any)=>!t.attempts.some((r:any)=>r.id===a.id))}else{t.deadline=body.deadline;state.attempts.forEach((a:any)=>{if(t.attempts.some((r:any)=>r.id===a.id))a.deadline=body.deadline})}result={success:true}}
 else if(attempt&&method==='GET')result=attempt
 else if(attempt&&path[2]==='assets')result=(body as FormData).getAll('files').map((f:any)=>({id:id(),name:f.name}))
 else if(attempt&&(method==='PATCH'||path[2]==='submit')){attempt.answers=clone(body.answers);attempt.revision++;attempt.state=path[2]==='submit'?'submitted':'answering';updateAttempt(attempt);result={revision:attempt.revision,state:attempt.state}}
 else if(attempt&&path[2]==='grade'){attempt.preliminary=attempt.snapshot.questions.map((q:any)=>({questionId:q.id,earnedCenti:q.type==='written'?Math.round(q.maxCenti/2):(attempt.answers.find((a:any)=>a.questionId===q.id)?.text===q.answer?q.maxCenti:0),comment:q.type==='written'?'示例初评：过程部分正确，请复核评分。':'请对照标准答案复核。',recognizedText:''}));attempt.gradingState='done';attempt.revision++;result=attempt}
 else if(attempt&&path[2]==='publish'){attempt.finalGrades=clone(body.grades);attempt.totalCenti=body.grades.reduce((n:number,g:any)=>n+g.earnedCenti,0);attempt.state='published';attempt.revision++;updateAttempt(attempt);result={success:true,totalCenti:attempt.totalCenti}}
 else throw new Error('该操作暂未包含在界面预览中')
 persist();return clone(result)
}
