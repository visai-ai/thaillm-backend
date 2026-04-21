ALTER TABLE "notification" DROP CONSTRAINT IF EXISTS "notification_schedule_reminder_user_key";--> statement-breakpoint
ALTER TABLE "medical_reminder_response" ADD COLUMN "schedule_time_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "schedule_time_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "medical_reminder_response" ADD CONSTRAINT "medical_reminder_response_schedule_time_id_fkey" FOREIGN KEY ("schedule_time_id") REFERENCES "public"."medical_reminder_schedule_time"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_schedule_time_id_fkey" FOREIGN KEY ("schedule_time_id") REFERENCES "public"."medical_reminder_schedule_time"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_schedule_time_user_key" UNIQUE("schedule_time_id","user_id");