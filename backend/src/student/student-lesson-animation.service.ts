import { Inject, Injectable } from '@nestjs/common'
import type { PrismaClient, Prisma } from '@prisma/client'
import { createHash } from 'node:crypto'
import { LEARNER_COURSE_JOURNEY, LearningCoreError, type LearnerCourseJourney } from '../learning-core/public/v1'
import { UNIT1_CATALOG } from './animation/english-unit1-catalog'
import { emptyAnimationPosition, reduceAnimationCommand, validateAnimationCommand } from './animation/lesson-animation-progress'
import type { AnimationCommand, AnimationLesson, AnimationProgress, AnimationWriteResult } from './animation/lesson-animation.types'

@Injectable()
export class StudentLessonAnimationService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient,
    @Inject(LEARNER_COURSE_JOURNEY) private readonly journey: LearnerCourseJourney) {}

  private async resolve(learnerId: number, lessonId: number, store: Prisma.TransactionClient | PrismaClient = this.prisma) {
    await this.journey.read({view:'lesson',actorRef:`student:${learnerId}`,lessonRef:`lesson:${lessonId}`})
    const bindings = await store.courseContentScopeBinding.findMany({
      where: {lessonId, status:'active'}, take:2,
      include: {documentVersion:true, sectionVersion:true, lesson:{include:{parent:true,knowledgePoints:true}}},
    })
    if (bindings.length !== 1) return null
    const binding = bindings[0], {lesson, documentVersion:source} = binding
    if (source.status !== 'ready' || source.sourceFileHash !== UNIT1_CATALOG.sourcePdfSha256
      || !binding.sectionVersion || binding.sectionVersion.sectionTitle !== lesson.title
      || !lesson.parent || lesson.parent.courseId !== lesson.courseId || !/^UNIT\s*1\b.*Here and Now$/i.test(lesson.parent.title)) return null
    const clips = UNIT1_CATALOG.clips.filter(c => c.lessonTitle === lesson.title)
    if (!clips.length) return null
    const pointIds = new Map<string,number>()
    for (const clip of clips) {
      if (clip.knowledgePointName === null) continue
      const points = lesson.knowledgePoints.filter(p => p.name === clip.knowledgePointName)
      if (points.length !== 1) return null
      pointIds.set(clip.knowledgePointName,points[0].id)
    }
    return {clips,pointIds,source,binding,version:`${UNIT1_CATALOG.catalogVersion}:${source.id}:${binding.scopeFingerprint.slice(0,16)}`}
  }
  private projection(saved: {revision:number;currentClipId:string|null;clips:Prisma.JsonValue} | null): AnimationProgress {
    return saved ? {revision:saved.revision,currentClipId:saved.currentClipId,clips:saved.clips as unknown as AnimationProgress['clips']}
      : {revision:0,currentClipId:null,clips:{}}
  }
  async read(input:{learnerId:number;lessonId:number}): Promise<AnimationLesson|null> {
    const resolved = await this.resolve(input.learnerId,input.lessonId)
    if (!resolved) return null
    const progress = await this.prisma.lessonAnimationProgress.findUnique({
      where:{learnerId_lessonId_catalogVersion:{...input,catalogVersion:resolved.version}},
    })
    const pages=[...new Set(resolved.clips.flatMap(c=>[...c.physicalPages]))]
    return {
      catalogVersion:resolved.version,lessonRef:`lesson:${input.lessonId}`,
      source:{documentId:resolved.source.documentId,documentVersionId:resolved.source.id,fileHash:resolved.source.sourceFileHash,physicalPages:pages},
      clips:resolved.clips.map(({checkpoint,...clip})=>({...clip,
        knowledgePointId:clip.knowledgePointName ? resolved.pointIds.get(clip.knowledgePointName)! : null,
        checkpoint:{id:checkpoint.id,prompt:checkpoint.prompt,options:checkpoint.options},
      })),progress:this.projection(progress),
    }
  }
  async write(input:{learnerId:number;lessonId:number;command:AnimationCommand}):Promise<AnimationWriteResult> {
    validateAnimationCommand(input.command)
    const {command:c,learnerId,lessonId}=input
    const fingerprint=createHash('sha256').update(JSON.stringify([c.kind,c.catalogVersion,c.clipId,c.expectedRevision,c.kind==='progress'?c.positionMs:c.optionId])).digest('hex')
    return this.prisma.$transaction(async tx=>{
      const resolved=await this.resolve(learnerId,lessonId,tx)
      if (!resolved || c.catalogVersion!==resolved.version) throw new LearningCoreError('source_version_changed','教材或动画版本已更新，请重新打开')
      const clip=resolved.clips.find(clip=>clip.id===c.clipId)
      if(!clip)throw new LearningCoreError('invalid_command','动画片段不存在')
      await tx.lessonAnimationProgress.createMany({
        data:[{learnerId,lessonId,catalogVersion:resolved.version}],skipDuplicates:true,
      })
      const saved=await tx.lessonAnimationProgress.findUniqueOrThrow({
        where:{learnerId_lessonId_catalogVersion:{learnerId,lessonId,catalogVersion:resolved.version}},
      })
      const receipt=await tx.lessonAnimationCommandReceipt.findUnique({where:{progressId_commandId:{progressId:saved.id,commandId:c.commandId}}})
      if(receipt){
        if(receipt.requestFingerprint!==fingerprint)throw new LearningCoreError('idempotency_conflict','同一保存编号不能用于不同内容')
        return receipt.response as unknown as AnimationWriteResult
      }
      if(saved.revision!==c.expectedRevision)throw new LearningCoreError('invalid_state','进度已更新，请重新打开')
      const old=this.projection(saved)
      const next=reduceAnimationCommand(clip,old.clips[c.clipId]||emptyAnimationPosition(),c)
      const progress:AnimationProgress={revision:old.revision+1,currentClipId:c.clipId,clips:{...old.clips,[c.clipId]:next}}
      const claimed=await tx.lessonAnimationProgress.updateMany({
        where:{id:saved.id,learnerId,lessonId,catalogVersion:resolved.version,revision:c.expectedRevision},
        data:{revision:progress.revision,currentClipId:c.clipId,clips:progress.clips as unknown as Prisma.InputJsonValue},
      })
      if(claimed.count!==1){
        const replay=await tx.lessonAnimationCommandReceipt.findUnique({where:{progressId_commandId:{progressId:saved.id,commandId:c.commandId}}})
        if(replay){
          if(replay.requestFingerprint!==fingerprint)throw new LearningCoreError('idempotency_conflict','同一保存编号不能用于不同内容')
          return replay.response as unknown as AnimationWriteResult
        }
        throw new LearningCoreError('invalid_state','进度已更新，请重新打开')
      }
      const correct=c.kind==='checkpoint'&&c.optionId===clip.checkpoint.correctOptionId
      const response:AnimationWriteResult={progress,...(c.kind==='checkpoint'?{correct,feedback:correct?clip.checkpoint.explanation:clip.checkpoint.hint}:{})}
      await tx.lessonAnimationCommandReceipt.create({data:{progressId:saved.id,commandId:c.commandId,requestFingerprint:fingerprint,response:response as unknown as Prisma.InputJsonValue}})
      return response
    })
  }
}
