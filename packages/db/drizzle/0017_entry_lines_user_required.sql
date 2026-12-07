ALTER TABLE "entry_lines" DROP CONSTRAINT "entry_lines_entry_id_entries_id_fk";
--> statement-breakpoint
-- Hand-written: db:generate cannot write the backfill, and it must run before SET NOT NULL.
-- Any Entry line still without a user_id takes the User of its Entry. With the key on
-- entry_id alone gone, the composite (entry_id, user_id) key covers every line once
-- user_id is NOT NULL, and still cascades on delete.
UPDATE "entry_lines" SET "user_id" = "entries"."user_id" FROM "entries" WHERE "entries"."id" = "entry_lines"."entry_id" AND "entry_lines"."user_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "entry_lines" ALTER COLUMN "user_id" SET NOT NULL;
