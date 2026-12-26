ALTER TABLE "resumes" ADD COLUMN "target_jd" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "jd_diagnosis" jsonb;