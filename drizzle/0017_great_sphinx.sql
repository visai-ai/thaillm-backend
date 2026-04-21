ALTER TABLE "user_setting" RENAME COLUMN "enable_notification" TO "enable_email_notification";--> statement-breakpoint
ALTER TABLE "user_setting" DROP COLUMN "enable_push_notification";--> statement-breakpoint
ALTER TABLE "user_setting" DROP COLUMN "notify_new_message";--> statement-breakpoint
ALTER TABLE "user_setting" DROP COLUMN "notify_reminder";--> statement-breakpoint
ALTER TABLE "user_setting" DROP COLUMN "notify_system_update";