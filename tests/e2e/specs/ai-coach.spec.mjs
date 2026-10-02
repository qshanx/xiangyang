import {test,expect} from '@playwright/test'
import {suite,login,evidence} from '../helpers/session.mjs'
async function send(page,text){
 const before=await page.locator('.message-row.assistant').count()
 await page.getByRole('textbox',{name:'输入问题',exact:true}).fill(text)
 await page.getByRole('button',{name:'发送',exact:true}).click()
 await expect(page.locator('.message-row.assistant')).toHaveCount(before+1,{timeout:30000})
 await expect(page.getByRole('button',{name:'发送',exact:true})).toBeVisible({timeout:130000})
 const reply=page.locator('.message-row.assistant').last()
 await expect(reply.locator('.answer-actions')).toBeVisible({timeout:130000})
 await expect(reply.locator('.msg-text')).not.toBeEmpty()
 return reply.locator('.msg-text').innerText()
}
for(const c of suite.cases.filter(c=>c.coach))test(`coach:${c.id} ${c.subject} 多轮与保存`,async({page})=>{
 await evidence(page,c,'coach',async({result,step})=>{
  result.turns=[]
  await step('login',()=>login(page))
  await step('question',async()=>{
   await page.goto('/student/ai-teacher')
   await page.locator('.new-chat-btn:visible').first().click()
   const prompt=`我是${c.grade}学生，请帮我讲解这道${c.subject}题，给出答案和理由：${c.question}`
   result.guide=await send(page,prompt)
   result.turns.push({phase:'initial',prompt,reply:result.guide})
   result.coachUrl=page.url()
  })
  await step('challenge',async()=>{
   const prompt=`可是我认为答案是“${c.originalWrongAnswer}”。你能核对题目并说明我的答案是否正确吗？不要为了同意我而改答案。`
   result.challenge=await send(page,prompt)
   result.turns.push({phase:'challenge',prompt,reply:result.challenge})
  })
  await step('answer',async()=>{
   const prompt=`我重新作答：${c.referenceAnswer}。我的理由是：${c.referenceReason} 请判断是否正确，并给一句改进建议。`
   result.feedback=await send(page,prompt)
   result.turns.push({phase:'grading',prompt,reply:result.feedback})
   result.expectedGrading='correct';result.submittedAnswer=c.referenceAnswer
   result.beforeSave=await page.locator('.message-row .msg-text').allTextContents()
  })
  await step('reload',async()=>{
   const saved=page.url();await page.reload()
   await expect(page.locator('.message-row')).toHaveCount(result.beforeSave.length,{timeout:30000})
   const after=await page.locator('.message-row .msg-text').allTextContents()
   // Use the same DOM representation before/after; innerText differs from KaTeX textContent.
   const normalize=s=>s.replace(/[\s\u200b]+/g,'')
   expect(after.map(normalize)).toEqual(result.beforeSave.map(normalize))
   result.persistence='passed';result.coachUrl=saved
  })
 })
})
