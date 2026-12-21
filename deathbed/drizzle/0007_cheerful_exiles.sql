ALTER TABLE "order_lines" ADD COLUMN "boost_from" text;--> statement-breakpoint
ALTER TABLE "order_lines" ADD COLUMN "boost_to" text;--> statement-breakpoint
ALTER TABLE "order_lines" ADD COLUMN "boost_mode" text;--> statement-breakpoint
ALTER TABLE "order_lines" ADD COLUMN "boost_addons" jsonb;