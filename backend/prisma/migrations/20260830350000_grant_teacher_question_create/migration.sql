-- #39: persist only the teacher grant required by canonical draft creation.
INSERT INTO "permissions" ("code", "name", "module", "module_name", "action", "created_at")
VALUES ('question:create', '题库管理-创建', 'question', '题库管理', 'create', CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id", "created_at")
SELECT "roles"."id", "permissions"."id", CURRENT_TIMESTAMP
FROM "roles"
JOIN "permissions" ON "permissions"."code" = 'question:create'
WHERE "roles"."name" = 'teacher'
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
