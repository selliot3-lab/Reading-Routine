CREATE TABLE "pilot_processed_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"subscription_id" text,
	"event_created" integer NOT NULL,
	"claimed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pilot_subscription_checks" (
	"subscription_id" text PRIMARY KEY NOT NULL,
	"parent_id" uuid NOT NULL,
	"price_id" text NOT NULL,
	"currency" text NOT NULL,
	"billing_country" text NOT NULL,
	"billing_region" text NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pilot_subscription_checks" ADD CONSTRAINT "pilot_subscription_checks_parent_id_parents_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."parents"("id") ON DELETE cascade ON UPDATE no action;