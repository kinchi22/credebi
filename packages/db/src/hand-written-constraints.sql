ALTER TABLE "request_keys" DROP CONSTRAINT "request_keys_connection_fk";
--> statement-breakpoint
ALTER TABLE "request_keys" ADD CONSTRAINT "request_keys_connection_fk" FOREIGN KEY ("connection_id","user_id") REFERENCES "public"."connections"("id","user_id") ON DELETE SET NULL ("connection_id") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "entry_template_lines" DROP CONSTRAINT "entry_template_lines_account_fk";
--> statement-breakpoint
ALTER TABLE "entry_template_lines" ADD CONSTRAINT "entry_template_lines_account_fk" FOREIGN KEY ("account_id","user_id") REFERENCES "public"."accounts"("id","user_id") ON DELETE SET NULL ("account_id") ON UPDATE no action;
