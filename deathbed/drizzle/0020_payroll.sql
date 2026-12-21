CREATE TABLE "private"."payroll_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"period_id" uuid NOT NULL,
	"staff_account_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"value" numeric(10, 2) NOT NULL,
	"computed_usd" numeric(12, 2) DEFAULT '0' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "private"."payroll_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" text NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"revenue_usd" numeric(12, 2) DEFAULT '0' NOT NULL,
	"affiliate_cost_usd" numeric(12, 2) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"applied_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "private"."payroll_allocations" ADD CONSTRAINT "payroll_allocations_period_id_payroll_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "private"."payroll_periods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "private"."payroll_allocations" ADD CONSTRAINT "payroll_allocations_staff_account_id_staff_accounts_id_fk" FOREIGN KEY ("staff_account_id") REFERENCES "private"."staff_accounts"("id") ON DELETE cascade ON UPDATE no action;