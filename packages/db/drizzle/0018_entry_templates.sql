CREATE TABLE "entry_template_lines" (
	"template_id" uuid NOT NULL,
	"line_number" smallint NOT NULL,
	"user_id" uuid NOT NULL,
	"side" text NOT NULL,
	"amount" bigint,
	"account_id" uuid,
	CONSTRAINT "entry_template_lines_template_id_line_number_pk" PRIMARY KEY("template_id","line_number")
);
--> statement-breakpoint
CREATE TABLE "entry_templates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"memo" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "entry_templates_id_user_id_unique" UNIQUE("id","user_id")
);
--> statement-breakpoint
ALTER TABLE "entry_template_lines" ADD CONSTRAINT "entry_template_lines_template_fk" FOREIGN KEY ("template_id","user_id") REFERENCES "public"."entry_templates"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Hand-written: db:generate cannot write the column list on SET NULL. Deleting an
-- Account clears only account_id of a template line and keeps its User, which the
-- composite key needs and the column forbids nulling. The cascade from users removes
-- accounts before the template lines, so a no-action key would refuse that delete.
ALTER TABLE "entry_template_lines" ADD CONSTRAINT "entry_template_lines_account_fk" FOREIGN KEY ("account_id","user_id") REFERENCES "public"."accounts"("id","user_id") ON DELETE SET NULL ("account_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_templates" ADD CONSTRAINT "entry_templates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entry_template_lines_account_id_idx" ON "entry_template_lines" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "entry_templates_user_id_title_idx" ON "entry_templates" USING btree ("user_id",lower("title"));