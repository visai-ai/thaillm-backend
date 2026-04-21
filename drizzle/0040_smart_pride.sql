ALTER TABLE "chat_arena_response" DROP CONSTRAINT IF EXISTS "chat_arena_response_chat_arena_id_fkey";
--> statement-breakpoint
ALTER TABLE "vote" DROP CONSTRAINT IF EXISTS "vote_chat_arena_id_fkey";
--> statement-breakpoint
ALTER TABLE "chat_arena" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE IF EXISTS "chat_arena" CASCADE;--> statement-breakpoint
ALTER TABLE "chat_arena_response" RENAME COLUMN "chat_arena_id" TO "session_id";--> statement-breakpoint
ALTER TABLE "vote" RENAME COLUMN "chat_arena_id" TO "session_id";--> statement-breakpoint
ALTER TABLE "vote" ADD COLUMN "question" text;