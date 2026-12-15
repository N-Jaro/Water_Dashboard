-- Add subdistrict_id scoping to users (for OFFICER RBAC) and field_submissions review workflow tables

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "subdistrict_id" INTEGER;

CREATE INDEX IF NOT EXISTS "users_subdistrict_id_idx" ON "users"("subdistrict_id");
CREATE INDEX IF NOT EXISTS "users_role_idx" ON "users"("role");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_subdistrict_id_fkey'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_subdistrict_id_fkey"
      FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "field_submissions" (
  "id" SERIAL NOT NULL,
  "entity_type" TEXT NOT NULL,
  "action_type" TEXT NOT NULL DEFAULT 'CREATE',
  "target_record_id" INTEGER,
  "subdistrict_id" INTEGER NOT NULL,
  "submitted_by_id" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
  "payload_json" JSONB NOT NULL,
  "photo_path" TEXT,
  "lat" DOUBLE PRECISION,
  "lng" DOUBLE PRECISION,
  "review_note" TEXT,
  "reviewed_by_id" INTEGER,
  "reviewed_at" TIMESTAMP(3),
  "published_record_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "field_submissions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "field_submissions_subdistrict_id_fkey" FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "field_submissions_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "field_submissions_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "field_submissions_subdistrict_id_idx" ON "field_submissions"("subdistrict_id");
CREATE INDEX IF NOT EXISTS "field_submissions_submitted_by_id_idx" ON "field_submissions"("submitted_by_id");
CREATE INDEX IF NOT EXISTS "field_submissions_status_idx" ON "field_submissions"("status");
CREATE INDEX IF NOT EXISTS "field_submissions_entity_type_idx" ON "field_submissions"("entity_type");

CREATE TABLE IF NOT EXISTS "submission_reviews" (
  "id" SERIAL NOT NULL,
  "submission_id" INTEGER NOT NULL,
  "reviewer_id" INTEGER NOT NULL,
  "action" TEXT NOT NULL,
  "comment" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "submission_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "submission_reviews_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "field_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "submission_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "submission_reviews_submission_id_idx" ON "submission_reviews"("submission_id");
