ALTER TABLE "user" ADD COLUMN "personal_info" jsonb;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "siriraj_consent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "siriraj_questionnaire_answers" jsonb;