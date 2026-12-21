# ADR-0040: Delete a User by one cascading delete

**Status:** Accepted
**Date:** 2026-12-12
**Amended:** 2026-12-15, PR #1420, user-facing copy may say account deletion, 계정 삭제 or
アカウントの削除, while the domain term stays User deletion
**Amended:** 2026-12-21, PR #1630, the integration test covers every table `schema.ts` declares

## Problem

The Privacy policy (#761) says a User deletes their own data, so Credebi needs
User deletion (#1327): the User and everything that is theirs, gone at once and
for good. What is theirs is spread across features -- books, Settings, Chart
views, Identity, Sessions, Connections and their tokens, Request keys -- and
each new feature may add a table that holds more.

Every table that holds a User's data already refers to `users`, directly or
through a table that does, with `ON DELETE CASCADE`. The one exception,
`request_keys_connection_fk`, sets only `connection_id` to null, and the row
goes with its User anyway.

ADR-0016 keeps a Reversal pair forever, for the audit trail. That trail is the
User's own and goes with them.

## Decision

- User deletion is one `DELETE` of the User's `users` row, in one statement, so
  it is atomic: it removes everything or nothing. The foreign keys remove the
  rest. No feature deletes its own rows for it.
- Every table that holds a User's data refers to `users`, directly or through
  another such table, with `ON DELETE CASCADE`. A table that does not is a
  defect.
- An integration test deletes a User who has a row in every table `schema.ts` declares, and
  asserts that no table `schema.ts` declares still holds a row of theirs while another
  User's rows remain. A new table outside the cascade fails it.
- Nothing is kept for a grace period and nothing is restorable, except what a
  database backup holds until its restore window passes, which the Privacy
  policy states.
- In the domain model and in code an Account is a line in the books, so the
  term stays User deletion and no name changes. User-facing copy -- the Terms
  of service, the Privacy policy and general UI -- may use the natural word in
  each Language: account deletion, 계정 삭제, アカウントの削除. That holds where
  the context makes clear it means the account a person uses the service with.
- This overrides ADR-0016's "forever" for a deleted User's own Entries.

## Consequences

- A new table that holds a User's data must join the cascade, and its author
  must extend the integration test's fixture to give the User a row in it.
- A request in flight when its User is deleted fails on a foreign key or finds
  nothing; it is not made to wait or retried.
- Deleting one User with very large books is one statement holding locks for as
  long as the cascade takes.

## Rejected alternatives

- **Each feature deletes its own rows, from a use case that calls every
  repository.** Every new feature must remember to join it, nothing fails when
  one forgets, and the deletes need a transaction across repositories that the
  cascade gives for free.
- **Mark the User deleted and purge later.** A grace period the issue rules
  out, and every read would have to filter on the mark.
