CREATE TABLE "arena_vote" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"question" text NOT NULL,
	"model_a_name" text NOT NULL,
	"model_b_name" text NOT NULL,
	"answer_a" text DEFAULT '' NOT NULL,
	"answer_b" text DEFAULT '' NOT NULL,
	"vote_key" text,
	"chosen_model" text,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
DROP TABLE "chat_arena_response" CASCADE;--> statement-breakpoint
DROP TABLE "vote" CASCADE;--> statement-breakpoint
ALTER TABLE "arena_vote" ADD CONSTRAINT "arena_vote_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;