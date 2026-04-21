ALTER TABLE "hospital" ADD COLUMN "name_th" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "hospital" ADD CONSTRAINT "hospital_name_key" UNIQUE("name");