-- `20260920220000_activate_rag_schema` freezes public.* as a legacy snapshot.
-- This compatibility migration was merged before that cutover consequence was
-- noticed. Any UPDATE, even one affecting zero rows, triggers the snapshot
-- write guard and prevents the following live rag.* reconciliation migration
-- from running. Keep this historical slot as an explicit no-op.
SELECT 1;
