BEGIN;

CREATE TABLE "public"."schools" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "schools_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "schools_status_check" CHECK ("status" IN (0, 1)),
    CONSTRAINT "schools_code_check" CHECK ("code" <> '' AND btrim("code") = "code")
);

CREATE UNIQUE INDEX "schools_code_key" ON "public"."schools"("code");

CREATE TABLE "public"."school_teachers" (
    "school_id" INTEGER NOT NULL,
    "teacher_id" INTEGER NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "school_teachers_pkey" PRIMARY KEY ("school_id", "teacher_id"),
    CONSTRAINT "school_teachers_role_check" CHECK ("role" IN ('teacher', 'school_admin')),
    CONSTRAINT "school_teachers_status_check" CHECK ("status" IN (0, 1)),
    CONSTRAINT "school_teachers_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "school_teachers_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "school_teachers_teacher_id_idx" ON "public"."school_teachers"("teacher_id");

COMMIT;
