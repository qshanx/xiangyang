BEGIN;

ALTER TABLE public.wrong_question_reviews
  ADD COLUMN test_center_attempt_id UUID,
  ADD COLUMN test_center_question_id UUID,
  ADD CONSTRAINT wrong_question_reviews_test_center_scope_check
    CHECK ((test_center_attempt_id IS NULL) = (test_center_question_id IS NULL)),
  ADD CONSTRAINT wrong_question_reviews_test_center_attempt_id_fkey
    FOREIGN KEY (test_center_attempt_id) REFERENCES public.test_center_attempts(id)
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX wrong_question_reviews_test_center_scope_idx
  ON public.wrong_question_reviews (test_center_attempt_id, test_center_question_id, id);

COMMIT;
