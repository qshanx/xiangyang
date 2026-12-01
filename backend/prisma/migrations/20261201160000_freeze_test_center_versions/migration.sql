BEGIN;

CREATE FUNCTION public.reject_test_center_version_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'confirmed test center version is immutable' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER test_center_versions_immutable
BEFORE UPDATE OR DELETE ON public.test_center_versions
FOR EACH ROW EXECUTE FUNCTION public.reject_test_center_version_change();

CREATE FUNCTION public.reject_test_center_task_version_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'test center task version cannot change' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER test_center_tasks_version_immutable
BEFORE UPDATE OF version_id ON public.test_center_tasks
FOR EACH ROW
WHEN (OLD.version_id IS DISTINCT FROM NEW.version_id)
EXECUTE FUNCTION public.reject_test_center_task_version_change();

COMMIT;
