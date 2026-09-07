import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentWrongQuestionAiAnalysisService, learningDisplayText } from '../src/student/student-wrong-question-ai-analysis.service'
function fixture(value: any) {
 const calls:any[]=[]
 const service=new StudentWrongQuestionAiAnalysisService({aiModel:{findMany:async()=>[{provider:'openai',modelCode:'fixture'}]}} as any,{} as any,{complete:async(request:any)=>{calls.push(request);return{content:JSON.stringify(value)}}} as any,{resolve:()=> 'fixture'} as any)
 return{service,calls}
}
const triangle={type:'geometry',points:[{id:'A',label:'A',x:50,y:10},{id:'B',label:'B',x:10,y:85},{id:'C',label:'C',x:90,y:85}],segments:[{from:'A',to:'B'},{from:'B',to:'C'},{from:'C',to:'A'}]}
const variant={title:'如图三角形ABC，角A=60°，角B=50°，求角C。',type:'fill_blank',difficulty:1,correctAnswer:'70°',analysis:'180-60-50=70°。',options:[],requiresDiagram:true,diagram:triangle}
test('地图需要四部分，失败不降级为第一问',async()=>{assert.match(await fixture({knowledge:'知识',solution:'过程和答案',pitfalls:'易错点',check:'检查'}).service.learningMap({}),/完整解题/);await assert.rejects(()=>fixture({solution:'答案'}).service.learningMap({}))})
test('变式必要图缺失或无效拒绝，有效图保留',async()=>{assert.deepEqual((await fixture(variant).service.generateSingleVariant({})).diagram,triangle);for(const diagram of [null,{...triangle,segments:[{from:'X',to:'A'}]}])await assert.rejects(()=>fixture({...variant,diagram}).service.generateSingleVariant({}));await assert.rejects(()=>fixture({...variant,requiresDiagram:false,diagram:null}).service.generateSingleVariant({}))})
test('排版等价直接通过，语义等价使用完整题目评估',async()=>{const f=fixture({verdict:'correct',feedback:'理由相符'});assert.equal((await f.service.assessVariant({type:'fill_blank',correctAnswer:'$(x-4)^{2}$'},'(x-4)²')).correct,true);assert.equal(f.calls.length,0);assert.equal((await f.service.assessVariant({title:'分解因式',type:'fill_blank',correctAnswer:'(x-4)^2'},'(x-4)(x-4)')).correct,true);assert.equal(f.calls.length,1)})
test('指数括号不能错误消除，不确定不能记学生错',async()=>{const f=fixture({verdict:'uncertain',feedback:'需核对'});await assert.rejects(()=>f.service.assessVariant({type:'fill_blank',correctAnswer:'x^{1+2}'},'x^1+2'));assert.equal(f.calls.length,1)})
test('多选乱序一致，选择题不调用模型',async()=>{const f=fixture({});assert.equal((await f.service.assessVariant({type:'single_choice',correctAnswer:'A'},'B')).correct,false);assert.equal((await f.service.assessVariant({type:'multiple_choice',correctAnswer:'A,C'},'C,A')).correct,true);assert.equal(f.calls.length,0)})
test('费曼使用已有原话，禁止重述三项',async()=>{const f=fixture({reply:'你已讲清理由，可以练习'});await f.service.discussLearning({messages:[{role:'user',content:'中间项应为负6x'}],mode:'explain'});assert.match(f.calls[0].messages[0].content,/禁止强制凑齐/);assert.match(f.calls[0].messages[1].content,/中间项应为负6x/)})

test('显示修复双转义换行，不损坏LaTeX命令',()=>{assert.equal(learningDisplayText('步骤\\n\\n检查'), '步骤\n\n检查');assert.equal(learningDisplayText(String.raw`\neq \nabla \nu`),String.raw`\neq \nabla \nu`)})


test('新错题学习仅选已启用GPT，不修改或借用全局默认模型',async()=>{
 const queries:any[]=[]
 const calls:any[]=[]
 const service=new StudentWrongQuestionAiAnalysisService({aiModel:{findMany:async(query:any)=>{queries.push(query);return [{id:18,provider:'openai',modelCode:'gpt-test'}]}}} as any,{} as any,{complete:async(request:any)=>{calls.push(request);return{content:JSON.stringify({reply:'关键理由正确'})}}} as any,{enabled:true,resolve:()=> 'gpt-trial'} as any)
 await service.discussLearning({mode:'explain'})
 assert.deepEqual(queries[0].where,{isActive:1,provider:'openai',modelCode:{startsWith:'gpt-'}})
 assert.equal(calls[0].modelAlias,'gpt-trial')
 assert.equal(queries.length,1)
})
test('没有可用GPT时失败，不回退其他提供商伪装成GPT测试',async()=>{
 const service=new StudentWrongQuestionAiAnalysisService({aiModel:{findMany:async()=>[]}} as any,{} as any,{complete:async()=>{assert.fail('不应调用其他模型')}} as any,{enabled:true,resolve:()=>null} as any)
 await assert.rejects(()=>service.discussLearning({}),/暂时没能可靠完成/)
})
