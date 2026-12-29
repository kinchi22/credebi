# ADR-0038: Review by risk

**Status:** Accepted
**Date:** 2026-12-05
**Amended:** 2026-12-05, PR #1137
**Amended:** 2026-12-29, PR #PRNUM, which adds the hand-written constraints
to the list of owned paths; amended rather than superseded
by the owner's choice

## Problem

ADR-0002 put `e2e/` on the Human review surface, so the owner read every
specs pull request line by line. By the time one opens, the requirements, the
acceptance criteria and the test seams were agreed with the owner through
refinement. Reading the specs again repeats that agreement and spends the
owner's attention on translation rather than on decisions.

It also protects the wrong moment. The real risk is a spec quietly weakened
while the behaviour it judges is being built, after the first specs landed. A
path rule treats a milestone's first specs and a later edit alike.

Migrations carry the same path-only rule, so every migration gets the same
review whatever its risk.

## Decision

Human review is decided by risk, not by path alone.

- `e2e/` leaves the owned paths. The Human review surface is
  `packages/db/drizzle/`, `packages/db/src/hand-written-constraints.sql`,
  `.github/`, `stryker.config.ts` and `tolerated-mutants.json`, plus every Spec
  correction.
- A milestone's first specs pull request is reviewed by the Driver, in a fresh
  context, against the Feature's body and its test seams, and merges without
  the owner.
- Every Spec correction (`docs/GLOSSARY.md`) needs the owner's approval of its
  current head, and the required check `Spec correction` enforces it, so the
  protection does not depend on a reviewer's restraint. A milestone's specs
  have landed when its `e2e/` differs from its merge base with `main`; a pull
  request onto it that changes `e2e/` before that is the first specs pull
  request, which the check passes. A pull request into `main` is outside the
  check, since `main` already needs an approval.
- `Spec correction` is required on the `milestone` ruleset with "Require
  branches to be up to date" on. A pass goes stale when a sibling pull
  request's specs land: it was decided against a milestone whose `e2e/` did not
  yet differ from `main`, and the up-to-date requirement forces it to be
  decided again (#1098).
- The Driver's review reports a `## Needs owner` section and stops, instead of
  merging, where it escalates.
- Migrations stay owned for now. Relaxing their review waits on the gaps in
  "Migration safeguards" in `docs/ARCHITECTURE.md`, each its own Feature
  (#1106 to #1113).

ADR-0002's rule on the order of specs, Spec isolation and the approval on
every pull request into `main` are unchanged. `.github/CODEOWNERS` and
`docs/ARCHITECTURE.md` keep naming one set, which
`tools/gates/review-surface-gate.test.ts` asserts, and the gate asserts that the
`Spec correction` job exists, so `e2e/` cannot leave the list with nothing
protecting it.

## Migration risk scenarios

The categories are in "Migration risk categories" in `docs/ARCHITECTURE.md`.
Two migrations walked through them:

- *Add a nullable `note` column to `entries`.* A nullable column is additive:
  existing rows and Current Production, which never reads it, are unaffected.
  The Driver writes `Additive` in `## Needs owner`. Nothing is escalated, though
  the owner still reviews the SQL because the path is owned.
- *Split `accounts.name` into two columns and backfill them, dropping the
  original.* Dropping a column is destructive and the backfill is a data
  transformation, so it is owner-required. Current Production still reads the
  dropped column, so ADR-0024 makes it an expand, then a contract, across
  releases: the column is dropped only in a later release, once no Production
  deployment reads it. The Driver escalates and stops, naming the category and
  why. The owner agrees the transformation, compatibility, failure recovery and
  invariants before it is built.

## Consequences

- The owner no longer reads a milestone's first specs. A wrong requirement the
  Driver misses reaches the milestone, and is found when the behaviour is built
  or at the milestone's pull request into `main`, which the owner approves.
- `e2e/` protection depends on the `Spec correction` check being required on the
  `milestone` ruleset, a repository setting. Without it a Spec correction
  merges unattended. The check's own definition sits under `.github/`, which
  stays owned.
- A pull request runs its own copy of `tools/`, so one that edits the decision
  function is judged by the edited function. What stops that is the owner's
  approval of changes under `.github/`, not the check.
- A milestone branched before the workflow existed never gets the check,
  because the workflow is not on it. It must sync `main` before the check can be required on it. Six milestones were
  in that state, #1105 among them.
- The decision function lives in `tools/`, which no one owns. What protects it
  is that the job running it sits under `.github/`, the limit ADR-0002 states
  for the isolation check.

## Rejected alternatives

- **Driver judgement alone, with no check.** The Driver wants its Task to pass,
  and a spec is the easiest thing to change to make it. A required check holds
  when the reviewer does not.
- **A deletion-based rule, where removed lines need approval.** It would
  escalate every legitimate change to the spec of an existing behaviour, and
  miss a weakened assertion written as an addition.
- **Claude Approvals classifiers.** An outside App and a new dependency, for a
  decision a pure function of the pull request's own facts makes.
