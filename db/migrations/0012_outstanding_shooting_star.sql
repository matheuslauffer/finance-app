CREATE TYPE "public"."entry_session_status" AS ENUM('IN_PROGRESS', 'COMPLETED');--> statement-breakpoint
CREATE TABLE "entry_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"status" "entry_session_status" DEFAULT 'IN_PROGRESS' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "financial_operations" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "entry_session_id" uuid;--> statement-breakpoint
ALTER TABLE "entry_sessions" ADD CONSTRAINT "entry_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "entry_sessions_one_active_per_user_idx" ON "entry_sessions" USING btree ("user_id") WHERE "entry_sessions"."status" = 'IN_PROGRESS';--> statement-breakpoint
CREATE INDEX "entry_sessions_user_created_at_idx" ON "entry_sessions" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_entry_session_id_entry_sessions_id_fk" FOREIGN KEY ("entry_session_id") REFERENCES "public"."entry_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "financial_operations_user_idempotency_key_idx" ON "financial_operations" USING btree ("user_id","idempotency_key");