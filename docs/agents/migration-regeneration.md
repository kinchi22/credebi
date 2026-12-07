# Regenerating a migration

Read this when a milestone reaches `main` while another open milestone carries a
migration. It applies to nothing else.

Two milestones may each carry a migration, and Drizzle's journal is linear. When
one of them reaches `main`, every other whose migration was generated from the
older journal is regenerated before its integration pull request:

1. The owner merges `main` into the milestone, resolving `packages/db/drizzle/`
   to `main`'s side.
2. A new Task of the Feature, **Regenerate the migration for `<change>`**,
   runs `pnpm --filter @repo/db db:generate` and opens a pull request onto the
   milestone that touches `packages/db/drizzle/` alone. `db:generate` writes
   only the schema's statements, and the sync discarded the old file, so the
   Task copies every `-- Hand-written:` block of the replaced migration, from
   the milestone's history, to the end of the new one unchanged, and lists them
   in the pull request body. `db:drift` cannot see a block that went missing;
   the owner checks the list when reviewing it again as code owner.
   When the replaced migration has a Data change declaration,
   `packages/db/drizzle/declarations/<old tag>.json`, the Task renames it to
   `<new tag>.json` with `git mv`, keeping its content, and lists the rename in
   the pull request body. A declaration left under the old tag fails
   `Migration upgrade`, because the journal no longer holds that tag.
3. It is recorded as blocking every other open Task of the Feature, so it merges
   before any other pull request onto the milestone. Between the sync and that
   merge, `packages/db/src/schema.ts` is ahead of `packages/db/drizzle/`, and
   `pnpm db:drift` fails `Gates` on every other pull request into the milestone.
   Being an open Task, it also holds the integration pull request back.
