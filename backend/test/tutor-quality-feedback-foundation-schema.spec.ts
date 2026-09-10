import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'

const root = resolve(__dirname, '..')
const schema = readFileSync(resolve(root, 'prisma/schema.prisma'), 'utf8')
const migration = readFileSync(
  resolve(root, 'prisma/migrations/20260830340000_add_tutor_quality_feedback_foundation/migration.sql'),
  'utf8',
)

test('canonical tutor feedback foundation preserves provenance and current-revision fences', () => {
  assert.match(schema, /model ChatSession \{[\s\S]*?@@unique\(\[id, userId\]\)/)
  assert.match(schema, /model ChatMessage \{[\s\S]*?@@unique\(\[id, sessionId\]\)/)
  assert.match(schema, /model ChatSessionV2 \{[\s\S]*?@@unique\(\[id, userId\]\)/)
  assert.match(schema, /model ChatMessageV2 \{[\s\S]*?@@unique\(\[id, sessionId\]\)/)
  assert.match(schema, /model TutorAnswerIdentity \{[\s\S]*?v1SessionId\s+Int\?[\s\S]*?v1MessageId\s+Int\?\s+@unique[\s\S]*?v2SessionId\s+Int\?[\s\S]*?v2MessageId\s+Int\?\s+@unique/)
  assert.match(schema, /@@unique\(\[v1MessageId, v1SessionId\]\)[\s\S]*?@@unique\(\[v2MessageId, v2SessionId\]\)/)
  assert.match(schema, /model TutorResponseFeedback \{[\s\S]*?answerIdentityId\s+Int\s+@unique[\s\S]*?currentRevisionVersion\s+Int/)
  assert.match(schema, /@@unique\(\[answerIdentityId, learnerId\]\)/)
  assert.match(schema, /model TutorResponseFeedbackRevision \{[\s\S]*?snapshotSchemaVersion[\s\S]*?sourcesSnapshot[\s\S]*?payloadHash/)
  assert.match(migration, /"v1_session_id" IS NOT NULL AND "v1_message_id" IS NOT NULL[\s\S]*?"v2_session_id" IS NOT NULL AND "v2_message_id" IS NOT NULL/)
  assert.match(migration, /FOREIGN KEY \("v1_message_id", "v1_session_id"\)[\s\S]*?REFERENCES "chat_messages"\("id", "session_id"\)/)
  assert.match(migration, /FOREIGN KEY \("v2_session_id", "learner_id"\)[\s\S]*?REFERENCES "chat_sessions_v2"\("id", "user_id"\)/)
  assert.match(migration, /"tutor_answer_identities_v1_message_id_v1_session_id_key"[\s\S]*?"tutor_response_feedbacks_answer_identity_id_learner_id_key"/)
  assert.match(migration, /FOREIGN KEY \("answer_identity_id", "learner_id"\)[\s\S]*?REFERENCES "tutor_answer_identities"\("id", "learner_id"\)/)
  assert.match(migration, /FOREIGN KEY \("id", "current_revision_version"\)[\s\S]*?DEFERRABLE INITIALLY DEFERRED/)
})

test('foundation permits explicit helpful zero snapshots and does not mutate legacy V2 feedback', () => {
  assert.match(migration, /"rating" = 'helpful'[\s\S]*?"question_snapshot" IS NULL[\s\S]*?"sources_snapshot" IS NULL/)
  assert.match(migration, /'ANSWER_INCORRECT', 'CHAPTER_PAGE_WRONG', 'SOURCE_WRONG', 'INCOMPLETE', 'IRRELEVANT', 'OTHER'/)
  assert.doesNotMatch(migration, /chat_message_feedback_v2/)
})
