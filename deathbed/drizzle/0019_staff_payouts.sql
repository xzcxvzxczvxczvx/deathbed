CREATE TABLE "private"."staff_pending_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_account_id" uuid NOT NULL,
	"amount_usd" numeric(10, 2) NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone,
	"payout_id" uuid
);
--> statement-breakpoint
ALTER TABLE "payouts" ALTER COLUMN "affiliate_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payouts" ADD COLUMN "staff_account_id" uuid;--> statement-breakpoint
ALTER TABLE "private"."staff_accounts" ADD COLUMN "payout_addr" text;--> statement-breakpoint
ALTER TABLE "private"."staff_accounts" ADD COLUMN "payout_chain" text;--> statement-breakpoint
ALTER TABLE "private"."staff_accounts" ADD COLUMN "pay_model" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "private"."staff_accounts" ADD COLUMN "pay_rate_usd" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "private"."staff_accounts" ADD COLUMN "pay_schedule_kind" text;--> statement-breakpoint
ALTER TABLE "private"."staff_accounts" ADD COLUMN "pay_schedule_anchor" integer;--> statement-breakpoint
ALTER TABLE "private"."staff_accounts" ADD COLUMN "last_paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "private"."staff_pending_entries" ADD CONSTRAINT "staff_pending_entries_staff_account_id_staff_accounts_id_fk" FOREIGN KEY ("staff_account_id") REFERENCES "private"."staff_accounts"("id") ON DELETE cascade ON UPDATE no action;