CREATE TYPE "public"."sandbox_status" AS ENUM('creating', 'ready', 'error', 'stopping', 'stopped');--> statement-breakpoint
CREATE TABLE "sandboxes" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"app_id" uuid NOT NULL,
	"repo_url" text NOT NULL,
	"namespace" text NOT NULL,
	"url" text,
	"mcp_url" text,
	"status" "sandbox_status" DEFAULT 'creating' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_users" ADD COLUMN "sandbox_id" text;--> statement-breakpoint
ALTER TABLE "app_users" ADD COLUMN "git_access_token" text;--> statement-breakpoint
ALTER TABLE "app_users" ADD COLUMN "git_access_token_id" text;--> statement-breakpoint
ALTER TABLE "sandboxes" ADD CONSTRAINT "sandboxes_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_users" DROP COLUMN "freestyle_identity";--> statement-breakpoint
ALTER TABLE "app_users" DROP COLUMN "freestyle_access_token";--> statement-breakpoint
ALTER TABLE "app_users" DROP COLUMN "freestyle_access_token_id";