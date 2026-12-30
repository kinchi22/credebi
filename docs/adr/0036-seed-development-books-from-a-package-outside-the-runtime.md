# ADR-0036: Seed development books from a package outside the runtime

**Status:** Accepted
**Date:** 2026-12-04
**Amended:** 2026-12-04, PR #1060
**Amended:** 2026-12-04, PR #1068
**Amended:** 2026-12-04, PR #1069
**Amended:** 2026-12-04, PR #1070
**Amended:** 2026-12-07, PR #1253
**Amended:** 2026-12-20, PR #1564
**Amended:** 2026-12-21, PR #1661
**Amended:** 2026-12-24, PR #1776
**Amended:** 2026-12-27, PR #1956
**Amended:** 2026-12-30, PR #2115

## Problem

Exploratory testing and UI checks need realistic books, and today a person types
them in by hand: slow, not repeatable, different on every database. A seeder that
writes them has to answer four things that are hard to take back once it exists.
Where it lives, because anything in `apps/web` ships to a deployment and a
seeding endpoint on Production is a way to write synthetic books there. How it
writes, because calling a use case per Entry costs thousands of round trips and
bypasses nothing it should bypass. What it may write to, because a connection
string pasted into the wrong shell must not reach Production. And which Users it
may touch, because a reset that deletes a User must never be able to delete a
real one.

## Decision

- **The seeder is a package outside the runtime.** `packages/seeder`, run from a
  developer's shell, or later from a workflow. It uses the public surface of
  `@repo/core` and `@repo/contracts`, and `@repo/db`. Nothing in `apps/web` or
  another package imports it: a boundaries rule in `eslint-plugin-boundaries` and
  a rule in dependency-cruiser both say so, so no seeding endpoint or job can
  ship. It may read the message catalogue in `apps/web/messages`, so a Seed
  User's starting Chart of accounts is worded as the app words it.
- **The package also summarises books.** `pnpm db:summarize` reads every Entry
  of every Seed User from a database through `@repo/core` and `@repo/db`, and
  writes a JSON summary carrying a format version. Per Entry it records whether
  the head's `domain/` finds it Balanced, with its debit and credit totals. It
  reads the head's tables through `@repo/db`, not the Entry repository, because
  the repository rebuilds each Entry with `makeEntry`, which refuses an
  Unbalanced one, so it could never report one.
  `Migration upgrade` runs it at the head after the pending migrations
  (ADR-0039). It writes nothing to the database.
- **Persistence is domain validation plus a seeder-owned batch writer.** The
  seeder builds books through the domain's own constructors, so Balanced, Active
  period, Reversal and Correction rules come from one place, and writes them in
  chunked inserts of its own, a Reversal row linked to the Entry it reverses. It calls no use case per Entry and changes no repository
  port. Entry templates are built with `makeEntryTemplate` and written through
  the Entry template repository's `add`, in the transaction that writes the
  Accounts. Budgets are checked with `checkedBudgets`, the rule a save applies,
  and written through the Budget repository's `replaceMonth`, in the same
  transaction. The Seed User itself is created through the existing user repository's
  `add`, reached through the same use case the Test sign-in uses to find or add a
  User, which stores the User, its Identity, its starting Chart of accounts and its
  Settings atomically.
- **A run is one transaction per Seed User, so a reset is atomic.** A Scenario
  may have several Seed Users: most Cases of the Edge Cases share
  `seed-edge-<language>`, and a Case whose result the others would disturb has
  `seed-edge-<case-id>-<language>`. Cases that are checked together in one list,
  and whose Entries would disturb the other Cases, share
  `seed-edge-<group>-<language>`, as the Recurring entry Cases do. The command
  runs each as a run of its own, with its own record. The Seed User is created
  through core's user repository, bound to the transaction the run opened, with
  the same find-or-add use case, so deleting a Seed User and seeding it again
  commit or roll back together. The user and settings repositories take an
  executor for this (`postgresUsersOn`, `postgresSettingsOn`), as the entries and
  Request key repositories do for the unit of work (ADR-0011). Large is the
  exception: its books are too many for one transaction, so it commits in four
  steps, each in a transaction of its own. First the Seed User with its starting
  Chart of accounts, and the delete of a Seed User that is reset. Second the
  Account groups and Accounts the Scenario adds, with the mark on its fixed
  starting Accounts. Third the Entries, 400 at a time. Last the run record. An
  interrupted run therefore leaves a Seed User with no run record, which the next run reports as incomplete and refuses until
  it is reset. A reset deletes the Seed User and creates it again in the first
  step, so that step is atomic as every other Scenario's run is.
- **The target guard is a host allowlist that fails closed.** Before any write,
  the database host must be loopback, as the local Docker database is, or the
  committed Preview Neon endpoint hosts. Anything else is refused, the Production
  endpoint included, and so is a connection string that names its host in its
  query, which would override the one the guard read. Large is refused on the
  Preview hosts, before any write. Neither `NODE_ENV` nor any flag takes part in
  the decision, so a misconfigured environment cannot unlock Production.
- **A Seed User is owned through its Identity.** A User is a Seed User when it
  has an Identity of provider `test` and a subject starting `seed-`. A Google
  User, an E2E User (`e2e-`) and the Smoke User (no Identity) can never match.
  Every destructive step checks it first.
- **The run record is kept in the User's `name`.** The Scenario, its version, the
  seed, the reference date and the Language are written there last, so a Seed
  User without one is incomplete. A test sign-in leaves `name` as it found it,
  because the Identity of provider `test` has no name to refresh it with. No
  schema change.
- **The seeder's Korean and Japanese wording and the Assistant evals' cases are
  the source exemptions beside the message catalogue.** ADR-0007 keeps source
  English-only and exempts the catalogue alone. The curated Account names, Titles
  and memos of `packages/seeder/src/vocabulary-ko.ts` and `vocabulary-ja.ts` are
  copy of the same kind, and the messages, charts, grading phrases and graded
  samples of `tools/assistant-evals/` are what the Assistant is measured on, so
  their exact paths are added to the ignores of the `repo/english-only` rule.
- **The CLI runs TypeScript source directly.** `pnpm db:seed` is Node's own type
  stripping, a small resolve hook that finds `.ts` files behind
  the extensionless imports the workspace uses, and the `react-server` condition
  that makes `server-only` empty. No new dependency.

## Consequences

- The seeder is outside the mutation floor (ADR-0004), by decision and not because
  no unit test can run it. It is a development tool: a wrong book costs a
  developer a reseed, and no User sees it. Its pure parts are held by unit tests
  alone, its run function and CLI by integration tests against a real Postgres.
  Measured on 2026-12-20, its `src` scored 69.4 over 4,839 mutants, 79% of them
  static, and took 32 minutes with six local workers, where the whole
  `Mutation testing` job is limited to 30. Every pull request would pay that,
  whatever it touched.
- Nothing measures the target guard's tests either. In that run its only
  survivors were message wording, but no gate reports it if those tests weaken
  later, so a change to the guard is reviewed with that in mind.
- The exclusion rests on the seeder being a development tool. It is decided again
  if the seeder comes to write to a database other than a development or Preview
  one, or if runtime code comes to import it.
- A Seed User's `name` is not a display name. Nothing in the app shows it for a
  `test` User, and the Test sign-in no longer refreshes a `test` User's profile.
- The Preview hosts, direct and pooled, are a committed constant, so the Preview
  database moving to another endpoint is a code change.
- The seeder reads `apps/web/messages`, the one place the app's copy lives, so a
  catalogue renamed there is a compile error here rather than a silent drift.
- The seeder's integration tests run in a vitest project of their own that
  resolves the `react-server` condition, as the CLI does, so `server-only` does
  not throw there and every other suite keeps it.

## Rejected alternatives

- **A route or Server Action in `apps/web`.** It ships to every deployment, and
  keeping Production out then rests on one environment check.
- **A use case per Entry.** Thousands of round trips per Scenario, and Large
  would take hours. The domain's rules are reused where they matter, in the
  constructors.
- **Deciding by `NODE_ENV` or a `--force` flag.** Both are set by whoever runs
  the command, which is the mistake the guard exists to stop.
- **A table or column for the run record.** A schema change and a migration for
  data that exists only on development databases.
- **A denylist of the Production host.** It fails open for every host it does not
  know of.
- **The whole seeder in the mutation floor.** It would take the `Mutation testing`
  job past its limit, and most of its survivors are literals of the generated
  data, whose tests would restate them.
- **Its safety modules alone in the floor**, the target guard, the command's
  arguments and the run record. The guard's decisions are already killed in full,
  and naming files in `mutate` is the list ADR-0004 refuses in favour of patterns.
