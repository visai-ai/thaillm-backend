ALTER TABLE "chat_arena_response" DROP CONSTRAINT IF EXISTS "chat_arena_response_chat_model_id_fkey";
--> statement-breakpoint
ALTER TABLE "vote" DROP CONSTRAINT IF EXISTS "vote_chat_model_choosen_fkey";
--> statement-breakpoint
ALTER TABLE "llm_model" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE IF EXISTS "llm_model" CASCADE;--> statement-breakpoint
ALTER TABLE "vote" ALTER COLUMN "chat_model_choices" SET DATA TYPE text[];--> statement-breakpoint
ALTER TABLE "vote" ALTER COLUMN "chat_model_choosen" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "chat_arena_response" ADD COLUMN IF NOT EXISTS "model_name" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "chat_arena_response" DROP COLUMN IF EXISTS "chat_model_id";