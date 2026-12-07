ALTER TABLE "entry_lines" ADD COLUMN "user_id" uuid;
--> statement-breakpoint
-- Hand-written: db:generate cannot write the backfill, the ordering of the
-- statements, or the column list on SET NULL. Each Entry line takes the User of its
-- Entry before the composite keys are added. Current Production writes no user_id on
-- an Entry line, so the column stays nullable and MATCH SIMPLE skips a null: its
-- lines are checked against their Entry's User and their Account's only once the
-- adapter writes user_id. SET NULL ("connection_id") clears only the Connection and
-- keeps the Request key's User. Should a cross-User reference exist, adding a
-- composite key fails and the migration with it. The key on entry_id alone stays: a
-- line with no user_id matches no composite key, so only it removes that line with
-- its Entry until the contract drops it.
UPDATE "entry_lines" SET "user_id" = "entries"."user_id" FROM "entries" WHERE "entries"."id" = "entry_lines"."entry_id";
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_id_user_id_unique" UNIQUE("id","user_id");
--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_id_user_id_unique" UNIQUE("id","user_id");
--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_id_user_id_unique" UNIQUE("id","user_id");
--> statement-breakpoint
ALTER TABLE "entries" DROP CONSTRAINT "entries_reverses_entry_id_entries_id_fk";
--> statement-breakpoint
ALTER TABLE "entry_lines" DROP CONSTRAINT "entry_lines_account_id_accounts_id_fk";
--> statement-breakpoint
ALTER TABLE "request_keys" DROP CONSTRAINT "request_keys_entry_id_entries_id_fk";
--> statement-breakpoint
ALTER TABLE "request_keys" DROP CONSTRAINT "request_keys_connection_id_connections_id_fk";
--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_reverses_entry_fk" FOREIGN KEY ("reverses_entry_id","user_id") REFERENCES "public"."entries"("id","user_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "entry_lines" ADD CONSTRAINT "entry_lines_entry_fk" FOREIGN KEY ("entry_id","user_id") REFERENCES "public"."entries"("id","user_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "entry_lines" ADD CONSTRAINT "entry_lines_account_fk" FOREIGN KEY ("account_id","user_id") REFERENCES "public"."accounts"("id","user_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "request_keys" ADD CONSTRAINT "request_keys_entry_fk" FOREIGN KEY ("entry_id","user_id") REFERENCES "public"."entries"("id","user_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "request_keys" ADD CONSTRAINT "request_keys_connection_fk" FOREIGN KEY ("connection_id","user_id") REFERENCES "public"."connections"("id","user_id") ON DELETE SET NULL ("connection_id") ON UPDATE no action;
