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
   Task puts the hand-written SQL back where it ran:
   1. Compare the new `.sql` file with the replaced one, taken from the
      milestone's history. An edit in the replaced file may turn out to have
      no comment, a changed order for example, so a search for comments is not
      enough.
   2. Apply every hand-written difference again in its place, comment
      included. An edited statement is edited the same way, never left as
      generated and followed by a `DROP` and `ADD`. Added SQL goes back
      relative to the same generated statements, before one that depends on it
      or after the rest when nothing constrains it. A changed order is
      restored.
   3. A difference that is not hand-written comes from the schema `main`
      brought. It is kept as generated and explained in the pull request body.
   4. The pull request body lists every hand-written edit carried over.
      `db:drift` cannot see one that went missing; the owner checks the list
      when reviewing it again as code owner.

   `packages/db/src/hand-written-constraints.sql` is left alone, because the
   constraint itself does not change.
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
