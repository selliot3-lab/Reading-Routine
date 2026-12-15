ALTER TABLE "children" ADD COLUMN "story_interest" text;--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "story_nickname" text;--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "story_personal" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "story_swap" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "parents" ADD COLUMN "country" text;