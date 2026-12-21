ALTER TABLE "private"."staff_roles" ADD COLUMN "permission_level" text DEFAULT 'staff' NOT NULL;
--> statement-breakpoint
-- Seed sensible defaults for any pre-existing roles.
UPDATE "private"."staff_roles" SET "permission_level" = 'admin' WHERE "name" IN ('owner','admin');
--> statement-breakpoint
UPDATE "private"."staff_roles" SET "permission_level" = 'affiliate' WHERE "name" = 'affiliate';