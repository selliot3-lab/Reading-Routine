ALTER TABLE "book_files" ADD COLUMN "screen_pages" jsonb;--> statement-breakpoint
ALTER TABLE "book_files" ADD COLUMN "screen_verified" boolean DEFAULT false NOT NULL;