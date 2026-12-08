ALTER TABLE "evaluations" ADD COLUMN "retest_of_id" uuid;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_retest_of_id_evaluations_id_fk" FOREIGN KEY ("retest_of_id") REFERENCES "public"."evaluations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evaluations_retest_of_idx" ON "evaluations" USING btree ("retest_of_id");