ALTER TABLE "entry_templates" ADD COLUMN "repeat_every" text;--> statement-breakpoint
ALTER TABLE "entry_templates" ADD COLUMN "repeat_first_day" date;--> statement-breakpoint
ALTER TABLE "entry_templates" ADD COLUMN "repeat_month_end" boolean;--> statement-breakpoint
ALTER TABLE "entry_templates" ADD COLUMN "repeat_weekend" text;--> statement-breakpoint
ALTER TABLE "entry_templates" ADD CONSTRAINT "entry_templates_repeat_whole" CHECK (num_nulls("entry_templates"."repeat_every", "entry_templates"."repeat_first_day", "entry_templates"."repeat_month_end", "entry_templates"."repeat_weekend") in (0, 4));--> statement-breakpoint
ALTER TABLE "entry_templates" ADD CONSTRAINT "entry_templates_repeat_every_known" CHECK ("entry_templates"."repeat_every" in ('month', 'year'));--> statement-breakpoint
ALTER TABLE "entry_templates" ADD CONSTRAINT "entry_templates_repeat_weekend_known" CHECK ("entry_templates"."repeat_weekend" in ('stay', 'before', 'after'));