CREATE TABLE "guardian_relation_states" (
    "id" SERIAL NOT NULL,
    "parent_id" INTEGER NOT NULL,
    "child_id" INTEGER NOT NULL,
    "relationship_label" VARCHAR(20),
    "status" VARCHAR(20) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "requested_at" TIMESTAMP(3) NOT NULL,
    "confirmed_at" TIMESTAMP(3),
    "rejected_at" TIMESTAMP(3),
    "unbound_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guardian_relation_states_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "guardian_relation_states_status_check"
        CHECK ("status" IN ('pending', 'active', 'rejected', 'unbound')),
    CONSTRAINT "guardian_relation_states_relationship_label_check"
        CHECK ("relationship_label" IS NULL OR "relationship_label" IN ('father', 'mother', 'guardian', 'other'))
);

CREATE UNIQUE INDEX "guardian_relation_states_parent_id_child_id_key"
ON "guardian_relation_states"("parent_id", "child_id");

CREATE INDEX "guardian_relation_states_child_id_status_idx"
ON "guardian_relation_states"("child_id", "status");

ALTER TABLE "guardian_relation_states"
ADD CONSTRAINT "guardian_relation_states_parent_id_fkey"
FOREIGN KEY ("parent_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "guardian_relation_states"
ADD CONSTRAINT "guardian_relation_states_child_id_fkey"
FOREIGN KEY ("child_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "guardian_relation_events" (
    "id" SERIAL NOT NULL,
    "relation_state_id" INTEGER NOT NULL,
    "parent_id" INTEGER NOT NULL,
    "child_id" INTEGER NOT NULL,
    "actor_ref" VARCHAR(80) NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "from_status" VARCHAR(20),
    "to_status" VARCHAR(20) NOT NULL,
    "relationship_label" VARCHAR(20),
    "state_version" INTEGER NOT NULL,
    "idempotency_key" VARCHAR(120) NOT NULL,
    "input_hash" CHAR(64) NOT NULL,
    "request_id" VARCHAR(120) NOT NULL,
    "correlation_id" VARCHAR(120) NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guardian_relation_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "guardian_relation_events_to_status_check"
        CHECK ("to_status" IN ('pending', 'active', 'rejected', 'unbound')),
    CONSTRAINT "guardian_relation_events_from_status_check"
        CHECK ("from_status" IS NULL OR "from_status" IN ('pending', 'active', 'rejected', 'unbound')),
    CONSTRAINT "guardian_relation_events_relationship_label_check"
        CHECK ("relationship_label" IS NULL OR "relationship_label" IN ('father', 'mother', 'guardian', 'other'))
);

CREATE UNIQUE INDEX "guardian_relation_events_actor_ref_idempotency_key_key"
ON "guardian_relation_events"("actor_ref", "idempotency_key");

CREATE INDEX "guardian_relation_events_parent_id_child_id_changed_at_idx"
ON "guardian_relation_events"("parent_id", "child_id", "changed_at");

CREATE INDEX "guardian_relation_events_relation_state_id_changed_at_idx"
ON "guardian_relation_events"("relation_state_id", "changed_at");

ALTER TABLE "guardian_relation_events"
ADD CONSTRAINT "guardian_relation_events_relation_state_id_fkey"
FOREIGN KEY ("relation_state_id") REFERENCES "guardian_relation_states"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "guardian_relation_states" (
    "parent_id",
    "child_id",
    "relationship_label",
    "status",
    "version",
    "requested_at",
    "confirmed_at",
    "created_at",
    "updated_at"
)
SELECT
    "parent_id",
    "child_id",
    CASE
        WHEN "relation" IS NULL THEN NULL
        WHEN "relation" IN ('father', 'mother', 'guardian', 'other') THEN "relation"
        ELSE 'other'
    END,
    'active',
    1,
    "created_at",
    "created_at",
    "created_at",
    "created_at"
FROM "parent_children"
ON CONFLICT ("parent_id", "child_id") DO NOTHING;

INSERT INTO "guardian_relation_events" (
    "relation_state_id",
    "parent_id",
    "child_id",
    "actor_ref",
    "action",
    "from_status",
    "to_status",
    "relationship_label",
    "state_version",
    "idempotency_key",
    "input_hash",
    "request_id",
    "correlation_id",
    "changed_at"
)
SELECT
    "id",
    "parent_id",
    "child_id",
    'system:migration',
    'migrate_guardian_binding',
    NULL,
    'active',
    "relationship_label",
    1,
    'guardian-relation-migration:' || "id",
    repeat('0', 64),
    'guardian-relation-migration:' || "id",
    'guardian-relation-migration',
    "confirmed_at"
FROM "guardian_relation_states"
WHERE "status" = 'active';
