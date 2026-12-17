SET LOCAL lock_timeout = '5s';--> statement-breakpoint
CREATE TABLE "bank_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid,
	"visibility" text DEFAULT 'private' NOT NULL,
	"lesson_id" text NOT NULL,
	"type" text NOT NULL,
	"body" jsonb NOT NULL,
	"expected_answer" jsonb NOT NULL,
	"rubric" jsonb,
	"difficulty" text DEFAULT 'standard' NOT NULL,
	"marks" numeric(5, 2) DEFAULT '1' NOT NULL,
	"grading_mode" text DEFAULT 'manual' NOT NULL,
	"objective_id" text,
	"competency_key" text,
	"key_basis" text NOT NULL,
	"verification" jsonb,
	"status" text DEFAULT 'draft' NOT NULL,
	"origin" text NOT NULL,
	"origin_ref" text,
	"stem_hash" text NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bank_questions_visibility_chk" CHECK ("bank_questions"."visibility" in ('catalog','private')),
	CONSTRAINT "bank_questions_status_chk" CHECK ("bank_questions"."status" in ('draft','approved','retired')),
	CONSTRAINT "bank_questions_key_basis_chk" CHECK ("bank_questions"."key_basis" in ('verified','computed','book-key','admin_approved_ai','ai_unchecked','teacher')),
	CONSTRAINT "bank_questions_origin_chk" CHECK ("bank_questions"."origin" in ('book','ai_batch','saved_from_paper','typed')),
	CONSTRAINT "bank_questions_catalog_origin_chk" CHECK ("bank_questions"."origin" not in ('book','ai_batch') or "bank_questions"."visibility" = 'catalog'),
	CONSTRAINT "bank_questions_owner_visibility_chk" CHECK (("bank_questions"."visibility" = 'catalog' and "bank_questions"."owner_id" is null) or ("bank_questions"."visibility" = 'private' and "bank_questions"."owner_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "bank_questions" ADD CONSTRAINT "bank_questions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_questions" ADD CONSTRAINT "bank_questions_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bank_questions_owner_lesson_stem_uq" ON "bank_questions" USING btree (coalesce("owner_id", '00000000-0000-0000-0000-000000000000'::uuid),"lesson_id","stem_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "bank_questions_origin_ref_uq" ON "bank_questions" USING btree ("origin","origin_ref") WHERE "bank_questions"."origin_ref" is not null and "bank_questions"."owner_id" is null;--> statement-breakpoint
CREATE INDEX "bank_questions_lesson_idx" ON "bank_questions" USING btree ("lesson_id","status");--> statement-breakpoint
CREATE INDEX "bank_questions_owner_idx" ON "bank_questions" USING btree ("owner_id");--> statement-breakpoint
ALTER TABLE "bank_questions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "bank_questions" TO iqraa_app;--> statement-breakpoint
-- A teacher reads the approved catalog and their own questions; nobody reads another teacher's.
CREATE POLICY "bank_questions_select" ON "bank_questions" FOR SELECT TO iqraa_app
  USING (
    owner_id = app_uid()
    OR (owner_id IS NULL AND visibility = 'catalog' AND status = 'approved'
        AND app_role() IN ('teacher', 'school_admin', 'system_admin'))
  );--> statement-breakpoint
-- Writes: only your own private rows. The catalog is written through the owner connection.
CREATE POLICY "bank_questions_insert" ON "bank_questions" FOR INSERT TO iqraa_app
  WITH CHECK (owner_id = app_uid() AND visibility = 'private'
              AND app_role() IN ('teacher', 'school_admin', 'system_admin'));--> statement-breakpoint
CREATE POLICY "bank_questions_update" ON "bank_questions" FOR UPDATE TO iqraa_app
  USING (owner_id = app_uid() AND visibility = 'private')
  WITH CHECK (owner_id = app_uid() AND visibility = 'private');--> statement-breakpoint
CREATE POLICY "bank_questions_delete" ON "bank_questions" FOR DELETE TO iqraa_app
  USING (owner_id = app_uid() AND visibility = 'private');
