CREATE TABLE "chat_conversation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chatroom_id" uuid NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"action_type" text,
	"choices" text[],
	"options" jsonb,
	"disabled" boolean DEFAULT false,
	"title" text,
	"has_input" boolean DEFAULT false,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chat_conversation" ADD CONSTRAINT "chat_conversation_chatroom_id_fkey" FOREIGN KEY ("chatroom_id") REFERENCES "public"."chat_room"("id") ON DELETE cascade ON UPDATE no action;