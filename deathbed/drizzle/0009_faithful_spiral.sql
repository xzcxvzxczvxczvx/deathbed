CREATE SCHEMA "private";
--> statement-breakpoint
CREATE TABLE "private"."product_pricing" (
	"product_id" text PRIMARY KEY NOT NULL,
	"cost_price" numeric,
	"market_price" numeric,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "private"."product_pricing" ADD CONSTRAINT "product_pricing_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;