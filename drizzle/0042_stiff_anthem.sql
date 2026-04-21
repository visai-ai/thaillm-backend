CREATE TABLE "medical_reminder_instance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schedule_id" uuid NOT NULL,
	"schedule_time_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"reminder_date" date NOT NULL,
	"reminder_time" time NOT NULL,
	"medical_name" text NOT NULL,
	"dose" integer DEFAULT 1 NOT NULL,
	"dose_unit" text DEFAULT 'เม็ด' NOT NULL,
	"meal_timing" text NOT NULL,
	"meal_period" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"responded_at" timestamp with time zone,
	"notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "medical_reminder_instance_schedule_time_date_key" UNIQUE("schedule_time_id","reminder_date")
);
--> statement-breakpoint
DROP TABLE "medical_reminder_response" CASCADE;--> statement-breakpoint
ALTER TABLE "medical_reminder_instance" ADD CONSTRAINT "medical_reminder_instance_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "public"."medical_reminder_schedule"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medical_reminder_instance" ADD CONSTRAINT "medical_reminder_instance_schedule_time_id_fkey" FOREIGN KEY ("schedule_time_id") REFERENCES "public"."medical_reminder_schedule_time"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medical_reminder_instance" ADD CONSTRAINT "medical_reminder_instance_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medical_reminder_schedule_time" DROP COLUMN "notified_at";