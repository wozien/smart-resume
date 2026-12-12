CREATE TABLE "resume_revisions" (
	"id" text PRIMARY KEY NOT NULL,
	"resume_id" text NOT NULL,
	"body" text NOT NULL,
	"summary" text NOT NULL,
	"source" text DEFAULT 'ai' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "pending_proposal" jsonb;--> statement-breakpoint
ALTER TABLE "resume_revisions" ADD CONSTRAINT "resume_revisions_resume_id_resumes_id_fk" FOREIGN KEY ("resume_id") REFERENCES "public"."resumes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "resume_revisions_resume_created_idx" ON "resume_revisions" USING btree ("resume_id","created_at");