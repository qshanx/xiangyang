// Synthetic service-level review; database operations are controlled in-memory stubs.
const assert = require('node:assert/strict');
const path = require('node:path');
if (!process.argv[2]) throw new Error('Pass the cc43f4d0 backend/dist directory');
const base = path.resolve(process.argv[2]);
const { LearnerInsightHandler } = require(base + '/learning-core/insight/implementation/learner-insight-handler');
const { PrismaLearnerInsightStore } = require(base + '/learning-core/insight/adapters/prisma/prisma-learner-insight-store');
const { deriveLearnerInsightFromEvidence } = require(base + '/learning-core/insight/implementation/reduce-learner-insight');
const { PrismaReinforcementScopeReader } = require(base + '/learning-core/plan/adapters/prisma/prisma-insight-plan-candidate');
const findings = [];
function record(id, overrides = {}) {
  return { evidenceRef: `learning-evidence:${id}`, learnerRef: 'student:1', behaviorType: 'tutor_answered', source: { type: 'learning_unit', ref: `student-v1-message:${id}` }, result: { status: 'completed' }, contentRefs: [], knowledgePointRefs: [], occurredAt: new Date(Date.UTC(2026, 0, id)).toISOString(), correlationId: `synthetic-${id}`, idempotencyKey: `synthetic-${id}`, ...overrides };
}
function event(r) {
  return { eventId: `learning-evidence-recorded:${r.evidenceRef.split(':')[1]}`, eventType: 'learning-evidence.recorded.v1', occurredAt: r.occurredAt, correlationId: r.correlationId, causationId: r.causationId, payload: { evidenceRef: r.evidenceRef, learnerRef: r.learnerRef, behaviorType: r.behaviorType, source: r.source, result: r.result, contentRefs: r.contentRefs, knowledgePointRefs: r.knowledgePointRefs } };
}
async function main() {
  let snapshot;
  const receipts = new Map();
  const backing = {
    $transaction: async work => work(backing),
    $queryRaw: async () => [],
    learnerInsightSnapshot: {
      findUnique: async () => snapshot ? structuredClone(snapshot) : null,
      upsert: async args => { snapshot = structuredClone(args.update); return structuredClone(snapshot); },
    },
    learnerInsightProcessedEvent: {
      createMany: async ({ data }) => { let count = 0; for (const row of data) if (!receipts.has(row.eventId)) { receipts.set(row.eventId, row); count++; } return { count }; },
      findUnique: async ({ where }) => receipts.get(where.eventId) || null,
    },
  };
  // Persistence calls are deliberately sequential: the stale read/compute happens BEFORE the transaction.
  const first = record(1), second = record(2);
  let captured, release;
  const readCaptured = new Promise(resolve => { captured = resolve; });
  const oldReadGate = new Promise(resolve => { release = resolve; });
  let pauseOld = true;
  let fullHistoryReads = 0;
  const evidence = {
    querySnapshot: async query => {
      if (query.evidenceRefs) {
        const r = query.evidenceRefs[0] === first.evidenceRef ? first : second;
        return { sourceVersion: r === first ? 'synthetic-fence-1' : 'synthetic-fence-2', records: [r] };
      }
      fullHistoryReads++;
      if (query.throughSourceVersion === 'synthetic-fence-1' && pauseOld) { captured(); await oldReadGate; }
      return { sourceVersion: query.throughSourceVersion, records: query.throughSourceVersion === 'synthetic-fence-1' ? [first] : [first, second] };
    },
  };
  const handler = new LearnerInsightHandler(new PrismaLearnerInsightStore(backing), evidence);
  const olderWork = handler.consume(event(first));
  await readCaptured;
  const newer = await handler.consume(event(second));
  assert.equal(newer.snapshot.sourceVersion, 2);
  release();
  const older = await olderWork;
  assert.equal(older.snapshot.sourceVersion, 1);
  assert.equal(receipts.size, 2);
  findings.push({ case: 'older_computation_overwrites_newer_snapshot', reproduced: true, beforeVersion: 2, afterVersion: 1, receiptCount: 2 });
  pauseOld = false;
  const readsBefore = fullHistoryReads;
  const duplicate = await handler.consume(event(second));
  assert.equal(duplicate.status, 'duplicate');
  assert.equal(duplicate.snapshot.sourceVersion, 1);
  assert.equal(fullHistoryReads, readsBefore + 1);
  findings.push({ case: 'duplicate_does_not_repair_regression_and_reloads_history', reproduced: true, remainingVersion: 1, additionalFullHistoryReads: 1 });

  const micro = record(3, { behaviorType: 'practice_submitted', source: { type: 'practice', ref: 'micro-assessment:synthetic' }, contentRefs: ['lesson:1'], knowledgePointRefs: ['knowledge-point:1'], result: { status: 'completed', score: 33, correct: false }, evidence: { refs: ['question:1', 'question:2', 'question:3'], assessment: { items: [{ questionRef: 'question:1', correct: true }, { questionRef: 'question:2', correct: false }, { questionRef: 'question:3', correct: false }] } } });
  const practice = record(4, { behaviorType: 'reinforcement_practice_submitted', source: { type: 'reinforcement_cycle', ref: 'daily-task:1' }, contentRefs: ['lesson:1'], knowledgePointRefs: ['knowledge-point:1'], result: { status: 'completed', score: 100, correct: true }, evidence: { refs: ['question:4'], summary: 'synthetic five-question success' } });
  const recheck = record(8, { behaviorType: 'reinforcement_recheck_submitted', source: { type: 'reinforcement_cycle', ref: 'daily-task:2' }, contentRefs: ['lesson:1'], knowledgePointRefs: ['knowledge-point:1'], result: { status: 'completed', score: 100, correct: true }, evidence: { refs: ['daily-task:1', 'question:9'], summary: 'synthetic recheck success' } });
  const reduce = records => deriveLearnerInsightFromEvidence({ learnerRef: 'student:1', records, throughSourceVersion: 'synthetic-fence' });
  const prior = reduce([micro]), after = reduce([micro, practice, recheck]);
  assert.equal(prior.knowledgePoints[0].masteryIndex, 25);
  assert.equal(after.knowledgePoints[0].masteryIndex, 25);
  assert.equal(after.activity.assessmentSubmissions, 1);
  assert.equal(after.knowledgePoints[0].evidenceCount, 3);
  assert.equal(after.knowledgePoints[0].stage, 'needs_reinforcement');
  findings.push({ case: 'reinforcement_results_do_not_change_mastery_or_assessment_counts', reproduced: true, beforeMasteryIndex: 25, afterMasteryIndex: 25, beforeAssessmentCount: 1, afterAssessmentCount: 1, afterEvidenceCount: 3 });

  const old = { contentRefs: ['lesson:1'], knowledgePointRefs: ['knowledge-point:1'], occurredAt: new Date('2025-01-01') };
  const recent = Array.from({ length: 200 }, () => ({ contentRefs: ['lesson:2'], knowledgePointRefs: ['knowledge-point:2'], occurredAt: new Date('2026-01-01') }));
  let rows = [...recent, old];
  const scopeReader = new PrismaReinforcementScopeReader({ learningEvidenceRecord: { findMany: async args => rows.slice(0, args.take) }, knowledgePoint: { findMany: async () => [{ id: 1, chapterId: 1 }, { id: 2, chapterId: 2 }] } });
  const query = { learnerRef: 'student:1', knowledgePointRefs: ['knowledge-point:1', 'knowledge-point:2'] };
  const truncated = await scopeReader.resolve(query);
  assert.deepEqual(truncated.map(x => x.knowledgePointRef), ['knowledge-point:2']);
  rows = [recent[0], old];
  const complete = await scopeReader.resolve(query);
  assert.equal(complete.length, 2);
  findings.push({ case: 'shared_200_row_limit_hides_older_weak_point_scope', reproduced: true, requestedPoints: 2, resolvedWith201Rows: 1, resolvedWith2Rows: 2 });
  console.log(JSON.stringify({ baseline: 'cc43f4d0', syntheticOnly: true, realDatabaseCalls: 0, modelCalls: 0, findings }, null, 2));
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; });
