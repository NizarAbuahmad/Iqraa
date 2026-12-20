SET LOCAL lock_timeout = '5s';--> statement-breakpoint
CREATE TABLE "bank_question_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"question_id" uuid NOT NULL,
	"reporter_user_id" uuid NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	CONSTRAINT "bank_question_reports_status_chk" CHECK ("bank_question_reports"."status" in ('open','approved','dismissed'))
);
--> statement-breakpoint
ALTER TABLE "bank_question_reports" ADD CONSTRAINT "bank_question_reports_question_id_bank_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."bank_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_question_reports" ADD CONSTRAINT "bank_question_reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_question_reports" ADD CONSTRAINT "bank_question_reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bank_question_reports_open_uq" ON "bank_question_reports" USING btree ("question_id","reporter_user_id") WHERE "bank_question_reports"."status" = 'open';--> statement-breakpoint
CREATE INDEX "bank_question_reports_status_idx" ON "bank_question_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "bank_question_reports_question_idx" ON "bank_question_reports" USING btree ("question_id");--> statement-breakpoint
ALTER TABLE "bank_question_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "bank_question_reports" TO iqraa_app;--> statement-breakpoint
-- A teacher reads only their own reports; admins read and resolve through the owner connection.
CREATE POLICY "bank_question_reports_select" ON "bank_question_reports" FOR SELECT TO iqraa_app
  USING (reporter_user_id = app_uid());--> statement-breakpoint
CREATE POLICY "bank_question_reports_insert" ON "bank_question_reports" FOR INSERT TO iqraa_app
  WITH CHECK (reporter_user_id = app_uid() AND status = 'open'
              AND app_role() IN ('teacher', 'school_admin', 'system_admin'));
