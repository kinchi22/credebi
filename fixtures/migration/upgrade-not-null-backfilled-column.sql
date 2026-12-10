ALTER TABLE "accounts" ADD COLUMN "gate_probe" text;
UPDATE "accounts" SET "gate_probe" = 'x';
ALTER TABLE "accounts" ALTER COLUMN "gate_probe" SET NOT NULL;
