import { test, expect } from '@playwright/test'
import { suite,root,login,evidence,wrongIdle,wrongSend,stage } from '../helpers/session.mjs'
for(const c of suite.cases) test(`wrongbook:${c.id} ${c.subject} 上传到保存`,async({page})=>{
 await evidence(page,c,'wrongbook',async({result,step})=>{
  await step('login',()=>login(page))
  await step('upload',async()=>{
   await page.goto('/student/wrong-book')
   await page.locator('.header-actions').getByRole('button',{name:'录入错题'}).click()
   await expect(page).toHaveURL(/\/student\/photo-study\?[^#]*collectionStyle=manual_single/)
   result.entryFlow='manual_single'
   await expect.poll(()=>page.locator('.draft-choice,.desktop-upload').count()).toBeGreaterThan(0)
   const draftChoice=page.locator('.draft-choice')
   if(await draftChoice.isVisible().catch(()=>false)) await draftChoice.getByRole('button',{name:'开始新一批'}).click()
   const [uploadResponse]=await Promise.all([
    page.waitForResponse(response=>response.request().method()==='POST'&&/\/api\/student\/photo-study\/batches\/[^/]+\/pages$/.test(new URL(response.url()).pathname),{timeout:30000}),
    page.getByLabel('选择题图',{exact:true}).setInputFiles(root+`fixtures/images/${c.id}.png`),
   ])
   expect(uploadResponse.ok(),'题图上传必须返回成功').toBe(true)
   await expect(page.locator('.manual-crop')).toBeVisible({timeout:30000})
   await page.locator('.crop-actions-panel').getByRole('button',{name:'确认',exact:true}).click()
   await expect(page).toHaveURL(/\/student\/ai-teacher\/wrong-question\/\d+/,{timeout:130000})
   result.wrongQuestionId=Number(page.url().split('/').at(-1));result.coachUrl=page.url()
  })
  await step('guide',async()=>{
   await wrongIdle(page)
   await expect(page.locator('.learning-map .rich-copy')).not.toBeEmpty({timeout:130000})
   result.guide=await page.locator('.learning-map .rich-copy').innerText()
   const details=()=>result.responses.filter(r=>r.path.endsWith('/coaching')).map(r=>r.body.data||r.body).at(-1)
   await expect.poll(()=>details()?.question?.type,'实际题型必须可观测').toBeTruthy()
   result.questionType=details().question.type
   result.answerPath=['short_answer','proof','essay','open','open_ended','written_response'].includes(result.questionType)?'conversation':'card'
  })
  await step('teachback',async()=>{
   await stage(page,'费曼')
   await wrongSend(page,`我重新想了：${c.referenceReason} 这样理解对吗？`)
   result.teachback=await page.locator('.messages .message.assistant').last().innerText()
  })
  await step('practice',async()=>{
   await stage(page,'变式练习')
   // Fixed unseen-to-model reference answer allows independent grading verification.
   const format=result.answerPath==='conversation'?'保持开放作答，完整题干写在正文，不输出任何题卡协议，等我通过对话提交答案。':'请出成一张可填写答案的填空题卡。'
   await wrongSend(page,`请用这道同知识点练习替换刚才的变式：${c.variantQuestion} ${format} 题干保持原意，先不要公布答案，等我提交再批改。`)
   const card=page.getByRole('region',{name:'练习题卡'}).last()
   const available=await card.getByRole('textbox',{name:'题卡答案'}).isVisible().catch(()=>false)
   result.cardInteractive=available
   result.variant=await page.locator('.messages .message.assistant').last().innerText()
   const answer=c.answerMode==='wrong'?c.variantWrongAnswer:c.variantAnswer
   result.submittedAnswer=answer;result.expectedGrading=c.answerMode==='wrong'?'incorrect':'correct'
   const incomplete=result.variant.includes('题卡暂未生成完整')
   if(incomplete){result.defects.push('可见练习仍显示题卡不完整提示。');expect.soft(incomplete,'练习题必须完整可见').toBe(false)}
   if(result.answerPath==='conversation'){
    // Open responses are a product requirement, not a degraded card path.
    const text=result.variant.replace(/^AI\s*AI 学习教练\s*/, '').trim()
    expect(text.length,'开放题必须有可见练习内容').toBeGreaterThan(12)
    expect(available,'开放题不应强制转换成交互填空卡').toBe(false)
    await wrongSend(page,`我对刚才这道练习的答案是：${answer}。请判断是否正确。`)
   }else if(available){
    await card.getByRole('textbox',{name:'题卡答案'}).fill(answer)
    const count=await page.locator('.messages .message.assistant').count()
    await card.getByRole('button',{name:'提交答案'}).click()
    await expect(page.locator('.messages .message.assistant')).toHaveCount(count+1,{timeout:30000})
    await wrongIdle(page)
    await expect(card).toContainText('已作答')
   }else{
    result.defects.push('变式题卡不可操作；后续通过对话作答仅验证降级路径，题卡仍失败。')
    expect.soft(available,'真实模型必须生成可操作填空题卡').toBe(true)
    await wrongSend(page,`我对刚才这道练习的答案是：${answer}。请判断是否正确。`)
   }
   result.feedback=await page.locator('.messages .message.assistant').last().innerText()
  })
  if(c.answerMode==='wrong') await step('correction',async()=>{
   await wrongSend(page,`我修改答案为：${c.variantAnswer}。请核对。`)
   result.correctedFeedback=await page.locator('.messages .message.assistant').last().innerText()
  })
  await step('reflection',async()=>{
   await stage(page,'反思回顾')
   await wrongSend(page,`我的收获：${c.referenceReason} 下次先核对题目条件，再检查答案。`)
   result.reflection=await page.locator('.messages .message.assistant').last().innerText()
   result.beforeSave=await page.locator('.messages .message').evaluateAll(es=>es.map(e=>({id:e.getAttribute('data-message-id'),text:e.innerText})))
   await page.locator('.stage-continue').getByRole('button',{name:'保存并退出',exact:true}).click()
   await expect(page).toHaveURL(/\/student\/wrong-book/)
  })
  await step('reload',async()=>{
   await page.goto(result.coachUrl)
   await wrongIdle(page)
   const after=await page.locator('.messages .message').evaluateAll(es=>es.map(e=>({id:e.getAttribute('data-message-id'),text:e.innerText})))
   for(const saved of result.beforeSave) expect(after.find(m=>m.id===saved.id)?.text,`Saved message ${saved.id}`).toBe(saved.text)
   expect(new Set(after.map(m=>m.id)).size).toBe(after.length)
   result.persistence='passed'
  })
 })
})
