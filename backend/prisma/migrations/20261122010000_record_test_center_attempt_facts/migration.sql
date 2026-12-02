-- Test Center reviews frozen questions whose test-taking time and placement
-- are not defined individually. Existing sources keep their original checks.
ALTER TABLE "learner_question_attempts"
  DROP CONSTRAINT "learner_question_attempts_source_type_check",
  ADD CONSTRAINT "learner_question_attempts_source_type_check"
    CHECK ("source_type" IN ('question_set', 'learning_round', 'wrong_question', 'practice', 'test_center')),
  DROP CONSTRAINT "learner_question_attempts_knowledge_point_count_check",
  ADD CONSTRAINT "learner_question_attempts_knowledge_point_count_check"
    CHECK ("knowledge_point_count" > 0 OR ("source_type" = 'test_center' AND "knowledge_point_count" = 0));
