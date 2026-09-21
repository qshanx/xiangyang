import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { randomUUID } from 'crypto'
import { HomeCoachService } from '../src/home-coach/home-coach.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
const url = process.env.HOME_COACH_TEST_DATABASE_URL || process.env.ISSUE107_DATABASE_URL

test('trial quota, concurrent requests, retry and account isolation with PostgreSQL', { skip: !url }, async () => {
  process.env.JWT_SECRET = 'integration-only-secret'
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const db = new Proxy(prisma, { get(target, key) { if (key === 'aiModel') return { findFirst: async () => ({id:1}) }; const value = (target as any)[key]; return typeof value === 'function' ? value.bind(target) : value } })
  let calls = 0
  const llm: any = { completeWithModelMessages: async () => { calls++; await new Promise(resolve => setTimeout(resolve, 100)); return '真实服务测试：受控模型回复' } }
  const service = new HomeCoachService(db, llm, {} as any, ChatGatewayRouting.disabled())
  const visitor = randomUUID(), ip = randomUUID()
  const dto = { question:'分数怎么理解？', requestId:randomUUID(), role:'student' as const, grade:'四年级', subject:'数学' }
  try {
    const concurrent = await Promise.allSettled([service.reply(visitor,ip,dto),service.reply(visitor,ip,{...dto,requestId:randomUUID()})])
    assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1)
    assert.equal(calls,1)
    await service.reply(visitor,ip,{...dto,requestId:randomUUID()})
    const lastId = randomUUID()
    await service.reply(visitor,ip,{...dto,requestId:lastId,role:'teacher'})
    await service.reply(visitor,ip,{...dto,requestId:lastId})
    assert.equal(calls,3)
    await assert.rejects(service.reply(visitor,ip,{...dto,requestId:randomUUID()}),(e:any)=>e.getStatus()===403)
    const member = await service.memberId(visitor,101)
    const otherMember = await service.memberId(visitor,102)
    assert.notEqual(member,otherMember)
    await service.reply(member,ip,{...dto,requestId:randomUUID()},true)
    assert.equal(((await service.status(visitor)).messages as any[]).length,6)
    assert.equal(((await service.status(member)).messages as any[]).length,8)
    assert.equal(((await service.status(otherMember)).messages as any[]).length,6)
    const quotaIp = randomUUID()
    const admitted = Array.from({length:4}, () => randomUUID())
    for (const id of admitted) await service.reply(id,quotaIp,{...dto,requestId:randomUUID()})
    await assert.rejects(service.reply(randomUUID(),quotaIp,{...dto,requestId:randomUUID()}),(e:any)=>e.getStatus()===429)
    for (const id of admitted) {
      assert.equal((await service.reply(id,quotaIp,{...dto,requestId:randomUUID()})).remaining, 1)
      assert.equal((await service.reply(id,quotaIp,{...dto,requestId:randomUUID()})).remaining, 0)
      await assert.rejects(service.reply(id,quotaIp,{...dto,requestId:randomUUID()}),(e:any)=>e.getStatus()===403)
    }
    // A visitor who started on the previous release has no admission marker.
    const legacy = randomUUID()
    await db.homeCoachTrial.create({data:{id:legacy,used:1,messages:[],expiresAt:new Date(Date.now()+86400000)}})
    assert.equal((await service.reply(legacy,quotaIp,{...dto,requestId:randomUUID()})).remaining, 1)
    assert.equal((await service.reply(legacy,quotaIp,{...dto,requestId:randomUUID()})).remaining, 0)
  } finally { await prisma.$disconnect() }
})
