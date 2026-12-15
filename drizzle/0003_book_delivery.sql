CREATE TABLE "book_files" (
	"book_id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"week" integer,
	"night" integer,
	"title" text NOT NULL,
	"pdf_path" text NOT NULL,
	"curriculum_reference" text DEFAULT '' NOT NULL,
	"purpose" text DEFAULT '' NOT NULL,
	"format" text DEFAULT '' NOT NULL,
	"email_subject" text DEFAULT '' NOT NULL,
	"review_gate" text DEFAULT '' NOT NULL,
	"storage_key" text NOT NULL,
	"sha256" text NOT NULL,
	"bytes" integer,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "placement_mode" text;--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "placement_lesson" integer;--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "allowed_through_lesson" integer;--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "book_cursor" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "book_paused" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "book_repeat" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "book_id" text;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "book_action" text;