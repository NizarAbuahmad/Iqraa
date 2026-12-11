CREATE TABLE "material_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"teacher_id" uuid,
	"source_kind" text NOT NULL,
	"source_id" uuid NOT NULL,
	"source_updated_at" timestamp with time zone NOT NULL,
	"snapshot" jsonb NOT NULL,
	"title" text NOT NULL,
	"grade_id" text DEFAULT '' NOT NULL,
	"subject_id" text DEFAULT '' NOT NULL,
	"origin" text NOT NULL,
	"teacher_note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"review_id" uuid NOT NULL,
	"author_id" uuid,
	"side" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "material_reviews" ADD CONSTRAINT "material_reviews_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_reviews" ADD CONSTRAINT "material_reviews_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "material_reviews" ADD CONSTRAINT "material_reviews_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_comments" ADD CONSTRAINT "review_comments_review_id_material_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."material_reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_comments" ADD CONSTRAINT "review_comments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "material_reviews_school_status_idx" ON "material_reviews" USING btree ("school_id","status","created_at");--> statement-breakpoint
CREATE INDEX "material_reviews_teacher_idx" ON "material_reviews" USING btree ("teacher_id");--> statement-breakpoint
CREATE INDEX "material_reviews_source_idx" ON "material_reviews" USING btree ("source_kind","source_id");--> statement-breakpoint
CREATE INDEX "review_comments_review_idx" ON "review_comments" USING btree ("review_id","created_at");
--> statement-breakpoint
-- The app role reads and writes them like the other deferred tables (rlsCoverage.test.ts): a new table gets no grant on its own.
GRANT SELECT, INSERT, UPDATE, DELETE ON "material_reviews" TO iqraa_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "review_comments" TO iqraa_app;
