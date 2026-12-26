-- 安全升级 model_configs 表支持单用户多模型配置，同时完整保留存量单模型记录并默认设为启用
DO $$
DECLARE
  pk_name text;
BEGIN
  SELECT constraint_name INTO pk_name
  FROM information_schema.table_constraints
  WHERE table_schema = 'public'
    AND table_name = 'model_configs'
    AND constraint_type = 'PRIMARY KEY';
  IF pk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE "model_configs" DROP CONSTRAINT %I', pk_name);
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "model_configs" ADD COLUMN "id" text;--> statement-breakpoint
UPDATE "model_configs" SET "id" = "user_id" WHERE "id" IS NULL;--> statement-breakpoint
ALTER TABLE "model_configs" ALTER COLUMN "id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "model_configs" ADD CONSTRAINT "model_configs_pkey" PRIMARY KEY ("id");--> statement-breakpoint
ALTER TABLE "model_configs" ADD COLUMN "label" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "model_configs" ADD COLUMN "is_default" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "model_configs" SET "is_default" = true;--> statement-breakpoint
ALTER TABLE "model_configs" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "model_configs_user_idx" ON "model_configs" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "model_configs_user_default_uidx" ON "model_configs" USING btree ("user_id") WHERE "model_configs"."is_default" = true;
