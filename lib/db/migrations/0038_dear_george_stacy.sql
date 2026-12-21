ALTER TABLE "live_games" ADD COLUMN "team_count" integer;--> statement-breakpoint
ALTER TABLE "live_players" ADD COLUMN "team_index" integer;--> statement-breakpoint
ALTER TABLE "live_games" ADD CONSTRAINT "live_games_team_count_range" CHECK ("live_games"."team_count" IS NULL OR "live_games"."team_count" BETWEEN 2 AND 6);