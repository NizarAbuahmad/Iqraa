CREATE TABLE "student_report_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"class_group_id" uuid NOT NULL,
	"semester" smallint NOT NULL,
	"note" text NOT NULL,
	"updated_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_report_notes_unique" UNIQUE("student_id","class_group_id","semester"),
	CONSTRAINT "student_report_notes_semester_range" CHECK ("student_report_notes"."semester" in (1, 2))
);
--> statement-breakpoint
CREATE TABLE "student_skill_ratings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"class_group_id" uuid NOT NULL,
	"semester" smallint NOT NULL,
	"skill" text NOT NULL,
	"level" smallint NOT NULL,
	"rated_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_skill_ratings_unique" UNIQUE("student_id","class_group_id","semester","skill"),
	CONSTRAINT "student_skill_ratings_level_range" CHECK ("student_skill_ratings"."level" between 1 and 4),
	CONSTRAINT "student_skill_ratings_semester_range" CHECK ("student_skill_ratings"."semester" in (1, 2))
);
--> statement-breakpoint
ALTER TABLE "student_report_notes" ADD CONSTRAINT "student_report_notes_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_report_notes" ADD CONSTRAINT "student_report_notes_class_group_id_class_groups_id_fk" FOREIGN KEY ("class_group_id") REFERENCES "public"."class_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_report_notes" ADD CONSTRAINT "student_report_notes_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_skill_ratings" ADD CONSTRAINT "student_skill_ratings_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_skill_ratings" ADD CONSTRAINT "student_skill_ratings_class_group_id_class_groups_id_fk" FOREIGN KEY ("class_group_id") REFERENCES "public"."class_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_skill_ratings" ADD CONSTRAINT "student_skill_ratings_rated_by_users_id_fk" FOREIGN KEY ("rated_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "student_skill_ratings_class_semester_idx" ON "student_skill_ratings" USING btree ("class_group_id","semester");
--> statement-breakpoint
ALTER TABLE "student_skill_ratings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "student_skill_ratings" TO iqraa_app;--> statement-breakpoint
-- Teacher only: the class's owner reads and writes, and a row must name its writer. No family or student policy.
CREATE POLICY "student_skill_ratings_select" ON "student_skill_ratings" FOR SELECT TO iqraa_app
  USING (app_owns_class(class_group_id));--> statement-breakpoint
CREATE POLICY "student_skill_ratings_write" ON "student_skill_ratings" FOR ALL TO iqraa_app
  USING (app_owns_class(class_group_id))
  WITH CHECK (app_owns_class(class_group_id) AND rated_by = app_uid());--> statement-breakpoint
ALTER TABLE "student_report_notes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "student_report_notes" TO iqraa_app;--> statement-breakpoint
CREATE POLICY "student_report_notes_select" ON "student_report_notes" FOR SELECT TO iqraa_app
  USING (app_owns_class(class_group_id));--> statement-breakpoint
CREATE POLICY "student_report_notes_write" ON "student_report_notes" FOR ALL TO iqraa_app
  USING (app_owns_class(class_group_id))
  WITH CHECK (app_owns_class(class_group_id) AND updated_by = app_uid());
