CREATE TABLE "school_join_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_id" uuid NOT NULL,
	"teacher_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_join_requests_teacher_unique" UNIQUE("teacher_id")
);
--> statement-breakpoint
CREATE TABLE "school_staff" (
	"school_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text DEFAULT 'manager' NOT NULL,
	"subject_ids" jsonb,
	"granted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_staff_school_id_user_id_pk" PRIMARY KEY("school_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "join_code" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "join_code_rotated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "school_join_requests" ADD CONSTRAINT "school_join_requests_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_join_requests" ADD CONSTRAINT "school_join_requests_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_staff" ADD CONSTRAINT "school_staff_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_staff" ADD CONSTRAINT "school_staff_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_staff" ADD CONSTRAINT "school_staff_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "school_join_requests_school_idx" ON "school_join_requests" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "school_staff_user_idx" ON "school_staff" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_join_code_unique" UNIQUE("join_code");
--> statement-breakpoint
-- The app role reads and writes them like the other deferred tables (rlsCoverage.test.ts): a new table gets no grant on its own.
GRANT SELECT, INSERT, UPDATE, DELETE ON "school_staff" TO iqraa_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "school_join_requests" TO iqraa_app;
