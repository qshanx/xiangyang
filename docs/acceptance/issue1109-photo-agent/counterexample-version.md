# 同例旧行为对照版本

测试文件未替换，只暂时恢复下列三处生产行为；运行结束已恢复修复代码。

```json
{
  "head": "e63f33121419c1364949b6003f8d81f4fc3dbcff",
  "mode": "same current tests with three prior production behaviors restored; no live model",
  "patchSha256": "384b4c509329622d946e80ad11c39cd174807eb8ee8911361e1eec7844954c37",
  "tests": {
    "backend/test/photo-page-agent.postgres.integration.spec.ts": "130d96c0231b45bf6612ecfc3d2451b958493670f09d0cc2f04fef2253307f12",
    "backend/test/photo-page-agent.browser.postgres.integration.spec.ts": "5eecbeb8623bb3f91f59bd4fadda65ca547fb9dd9fd82f4932cac7c1c4ddcdea"
  },
  "commands": [
    {
      "component": "backend-student-learning",
      "exitCode": 1,
      "stdoutSha256": "a5f2c10dabcd6ddfbc12d806f091d0da10d8928b942d1ac00381632f57f3235a"
    },
    {
      "component": "browser-postgres",
      "exitCode": 1,
      "stdoutSha256": "a4d5b0387cbb182c2cbc4de192b06d698ce3fac586a4efde4921a5aa2e51c475"
    }
  ]
}
```

```diff
--- backend/src/student/photo-study/photo-study.service.ts.fixed
+++ backend/src/student/photo-study/photo-study.service.ts.previous-behavior
@@ -163,7 +163,7 @@
         this.requireVerified(command.card, verification)
         if (!validPhotoChoiceAnswer(command.card, command.assessment.correctAnswer)) throw new BadRequestException(PHOTO_CHOICE_ANSWER_ERROR)
       }
-      const card = { ...(candidate.card as Record<string, unknown>), ...command.card, correctAnswer: command.assessment.correctAnswer, analysis: command.assessment.analysis, recognitionEvidence: verification }
+      const card = { ...(candidate.card as Record<string, unknown>), ...command.card, correctAnswer: command.assessment.correctAnswer, analysis: command.assessment.analysis }
       const review = { model: original.model, current: command.assessment, decision: command.decision }
       const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: command.expectedRevision, wrongQuestionId: null, session: { is: null } }, data: {
         card: card as Prisma.InputJsonValue, review, selected: command.decision === 'collect', verification: verification as unknown as Prisma.InputJsonValue,
--- backend/src/student/photo-study/photo-reference.service.ts.fixed
+++ backend/src/student/photo-study/photo-reference.service.ts.previous-behavior
@@ -92,7 +92,7 @@
         if (state?.busyUntil && state.busyUntil > now) return { busyToken: state.token }
         const startedAt = state?.startedAt ?? now
         if (now - startedAt >= 600_000) throw new ConflictException('整批识别已达到10分钟预算，已完成结果已保留；请重新开始识别以继续')
-        const token = randomUUID(), deadlineAt = Math.min(now + 45_000, startedAt + 600_000)
+        const token = randomUUID(), deadlineAt = now + 45_000
         const result = { startedAt, busyUntil: deadlineAt, token }
         if (receipt) await tx.photoStudyReceipt.update({ where, data: { result } })
         else await tx.photoStudyReceipt.create({ data: { userId, operation, requestId, fingerprint: 'model-budget', result } })
--- frontend/src/components/photo-study/PhotoBatchReview.vue.fixed
+++ frontend/src/components/photo-study/PhotoBatchReview.vue.previous-behavior
@@ -67,7 +67,7 @@
 const corrections = ref(false), advanced = ref(false)
 const wholeDirty = reactive<Record<string, boolean>>({})
 const regionCandidates = computed(() => props.batch.candidates.filter(item => !item.source))
-const canFinishWholePage = computed(() => props.batch.status === 'draft' && props.batch.acquisitionStatus === 'ended' && props.batch.candidates.some(item => item.source?.kind === 'whole_page') && props.batch.candidates.every(item => item.status === 'collected' || item.review?.decision === 'correct' || item.review?.decision === 'excluded') && props.batch.pages.every(page => page.agent?.status !== 'running' && props.batch.candidates.some(item => photoCandidateOnPage(item, page.id))))
+const canFinishWholePage = computed(() => props.batch.status === 'draft' && props.batch.candidates.some(item => item.source?.kind === 'whole_page') && props.batch.candidates.every(item => item.status === 'collected' || item.review?.decision === 'correct' || item.review?.decision === 'excluded') && props.batch.pages.every(page => !page.agent || page.agent.status === 'ready'))
 const compactCollection = computed(() => props.simple && !props.manualSingle && props.batch.mode === 'collect' && props.batch.status !== 'completed' && !advanced.value)
 function toggleCorrections() { const item = props.batch.candidates.find(candidate => candidate.id === props.candidateId); if (compactCollection.value && item && (item.sessionId || item.wrongQuestionId)) { emit('structure', [item.id], [{ regions: item.regions }]); return }; corrections.value = !corrections.value; advanced.value = false; emit('editing', false) }
 function toggleAdvanced() { advanced.value = !advanced.value; emit('editing', advanced.value) }
```
