CREATE TABLE "teacher_appraisal_ratings" (
	"appraisal_id" uuid NOT NULL,
	"criterion" text NOT NULL,
	"rating" smallint NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	CONSTRAINT "teacher_appraisal_ratings_appraisal_id_criterion_pk" PRIMARY KEY("appraisal_id","criterion"),
	CONSTRAINT "teacher_appraisal_ratings_rating_range" CHECK ("teacher_appraisal_ratings"."rating" between 1 and 4)
);
--> statement-breakpoint
CREATE TABLE "teacher_appraisals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"teacher_id" uuid,
	"manager_id" uuid,
	"criteria_version" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"overall_comment" text DEFAULT '' NOT NULL,
	"finalised_at" timestamp with time zone,
	"supersedes_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teacher_appraisals_status_check" CHECK ("teacher_appraisals"."status" in ('draft', 'final'))
);
--> statement-breakpoint
ALTER TABLE "teacher_appraisal_ratings" ADD CONSTRAINT "teacher_appraisal_ratings_appraisal_id_teacher_appraisals_id_fk" FOREIGN KEY ("appraisal_id") REFERENCES "public"."teacher_appraisals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_appraisals" ADD CONSTRAINT "teacher_appraisals_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_appraisals" ADD CONSTRAINT "teacher_appraisals_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_appraisals" ADD CONSTRAINT "teacher_appraisals_manager_id_users_id_fk" FOREIGN KEY ("manager_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_appraisals" ADD CONSTRAINT "teacher_appraisals_supersedes_id_teacher_appraisals_id_fk" FOREIGN KEY ("supersedes_id") REFERENCES "public"."teacher_appraisals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "teacher_appraisals_school_teacher_idx" ON "teacher_appraisals" USING btree ("school_id","teacher_id","created_at");--> statement-breakpoint
CREATE INDEX "teacher_appraisals_teacher_idx" ON "teacher_appraisals" USING btree ("teacher_id");--> statement-breakpoint
CREATE INDEX "teacher_appraisals_supersedes_idx" ON "teacher_appraisals" USING btree ("supersedes_id");--> statement-breakpoint
-- The app role reads and writes them like the other deferred tables (rlsCoverage.test.ts): a new table gets no grant on its own.
GRANT SELECT, INSERT, UPDATE, DELETE ON "teacher_appraisals" TO iqraa_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "teacher_appraisal_ratings" TO iqraa_app;