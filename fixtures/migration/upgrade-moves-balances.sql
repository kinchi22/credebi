UPDATE "entry_lines" SET "amount" = "amount" + 7 WHERE "entry_id" = (SELECT "entry_id" FROM "entry_lines" GROUP BY "entry_id" HAVING count(*) = 2 ORDER BY "entry_id" LIMIT 1);
