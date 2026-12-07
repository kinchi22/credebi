# ADR-0039: Check a migration against the books it upgrades

**Status:** Accepted
**Date:** 2026-12-07
**Amended:** 2026-12-07, PR #1253

## Problem

The owner reviews every migration's SQL, and nothing else checks what a
migration does to a User's books. `Migration upgrade` (#1106) proves a pending
migration applies to a database seeded under the prior schema, and stops there:
a migration that drops or rewrites rows, leaves an Entry Unbalanced, or moves
money between Accounts passes every gate. Relaxing that review for additive
migrations (#1096) waits on evidence that these three gaps are closed
(#1107, #1108, #1109). The three share their machinery, so the decisions are
taken once, here.

## Decision

**One run, one database.** The checks run inside `Migration upgrade`, on the
database it already builds: the base commit's migrations, then the base commit's
own `pnpm db:seed all`, then the head's pending migrations. No check has a job
of its own.

**Data preservation (#1107).**

- Before the head's migrations are applied the check records every table's row
  count and every row's values, and records them again after, by schema-agnostic
  SQL over `information_schema` and the tables themselves, run by the head's
  tool against both schemas. No app code is involved. Every value is read as
  JSON, a number as its exact text, and carried as base64 so that no multi-byte
  character is split in transit.
- Which columns a migration leaves alone is read from the drizzle snapshots of
  the base and the head, each the one its journal's last entry names, with no
  fallback to an older one when it is missing: a column of the same table, under the same name and
  type in both, is unchanged and its content is compared. A column added,
  dropped or retyped is left out, because the snapshot diff already states it.
  A renamed column is one dropped and one added, so its content goes uncompared;
  accepted, since a rename is already in the "Classified by actual impact"
  category the owner reads.
- Rows are paired by the primary key of the prior schema. A table whose primary
  key changed, or one of whose key columns was retyped, or which has none, is
  compared by row count only: the check does not guess at a pairing.
- A removed row, an added row, a changed row count and a changed value of an
  unchanged column each fail. The report names the table, the key, the column and
  both values; a removed or added row is named column by column, the missing side
  shown as absent. A table the base snapshot lacks is recorded after the
  migration by row count only, and fails when it holds rows. Because every row's owner is an unchanged column like any other,
  a migration that moves a row to another User fails the same way, which closes
  the user isolation gap (#1111) with no check of its own.
- Any failure to take a record or read a snapshot fails the check and names the
  step.

**Declarations (#1107, after the first Task).** A migration that is meant to
change data says so in a Data change declaration, a JSON file
`packages/db/drizzle/declarations/<migration tag>.json` beside the migration,
under the owned path, so the owner reviews what a migration says it does to data
even after additive migrations stop being reviewed. Per table it states whether
rows may be added, whether rows may be removed and which columns' values may
change, and it gains `changesBalances` with #1109. It is validated against a
schema; one whose tag the journal does not hold, or that does not parse, fails
the check. The declarations of every pending migration combine as a union. A
declared change is summarised in the report; a declaration that allowed a change
which did not happen is reported and does not fail. A table the base does not
have must hold no rows after the migration unless a declaration allows them. The
first Task builds the comparison with no declaration, so any difference fails.

**Entry balance (#1108).** `pnpm db:summarize`, a command of `packages/seeder`
(the one package outside the runtime that imports `@repo/core` and `@repo/db`,
ADR-0036), writes a versioned JSON summary of the books. Run once, at the head,
after the migration, it reads every Entry of every Seed User from the head's
tables through `@repo/db`, not through the Entry repository, which refuses an
Unbalanced Entry when it rebuilds one (ADR-0036), and asks the head's
`domain/` whether each is Balanced. The check fails on any Unbalanced Entry or
any format version it does not know, and no declaration can excuse it.

**Account balances and Net worth (#1109).** `pnpm db:summarize` runs twice: in
the base commit's worktree against the seeded database before the head's
migrations, and at the head after them, each computing with its own commit's code
every Seed User's Account balance for every Account and the Net worth on the
seeding reference date and on the latest day any Entry falls on. A difference
fails unless a declaration says `changesBalances`. When the base has no
`db:summarize` the comparison is skipped and says so, the only failure treated as
a pass.

**Liveness.** `Gate liveness` runs a fixture under `fixtures/migration/` for each
check and fails unless that check, and not another, rejects it: one deleting
seeded `entry_lines` rows with no declaration, one changing a debit amount while
declaring it, one changing both lines of an Entry while declaring everything but
`changesBalances`.

## Consequences

- Seeded books are the only evidence. A migration that is wrong only for data the
  seeders do not produce passes.
- A rename goes uncompared, and a column retyped in place is trusted to the
  snapshot diff and the owner's reading of the SQL.
- Every migration pull request carries a declaration file when it changes data,
  which asks for the `production-database` approval like the migration it travels
  with.
- Records of the seeded books are held in memory and sent as text, which bounds
  the size of the books the check can take.
- The first Task rejects every difference, so a migration that legitimately
  rewrites data cannot pass until declarations land.

## Rejected alternatives

- **Declarations in a pull request body section.** No review path guards a body
  and no history keeps it.
- **Failing on every difference for good.** It would block every owner-required
  migration, the ones that must change data.
- **Reading unchanged columns from the migration SQL.** Parsing SQL is the
  automated classification this avoids; the snapshots already state the schema
  change.
- **A fingerprint of each row in place of its values.** A hash cannot name the
  column or show both values, which is what lets the owner see what changed
  without rerunning it.
- **Computing balances before a migration with the head's code.** A rule change
  shipped with a migration would hide in both figures; the base's own code is
  what makes the difference visible.
- **Checking Balanced in SQL.** The rule lives in `domain/`, and a second
  implementation would drift.
