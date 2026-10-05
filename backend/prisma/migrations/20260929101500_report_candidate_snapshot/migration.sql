ALTER TABLE learning_report_versions
  ADD COLUMN canonical_content_hash CHAR(64),
  ADD COLUMN source_snapshot JSONB,
  ADD COLUMN source_snapshot_hash CHAR(64),
  ADD COLUMN asset_manifest JSONB,
  ADD COLUMN artifact_manifest JSONB;

-- Candidate identity is immutable even before publication. Publishing only adds file metadata.
CREATE FUNCTION public.guard_learning_report_candidate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.canonical_content_hash IS NOT NULL AND
    (NEW.content IS DISTINCT FROM OLD.content OR NEW.canonical_content_hash IS DISTINCT FROM OLD.canonical_content_hash) THEN
    RAISE EXCEPTION 'report candidate is immutable';
  END IF;
  IF OLD.source_snapshot IS NOT NULL AND
    (NEW.source_snapshot IS DISTINCT FROM OLD.source_snapshot OR NEW.source_snapshot_hash IS DISTINCT FROM OLD.source_snapshot_hash) THEN
    RAISE EXCEPTION 'report source snapshot is immutable';
  END IF;
  IF OLD.asset_manifest IS NOT NULL AND NEW.asset_manifest IS DISTINCT FROM OLD.asset_manifest THEN
    RAISE EXCEPTION 'report asset manifest is immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER learning_report_candidate_immutable BEFORE UPDATE ON public.learning_report_versions
  FOR EACH ROW EXECUTE FUNCTION public.guard_learning_report_candidate();
