# ADR-0038: Review by risk

**Status:** Accepted
**Date:** 2026-12-05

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
  `packages/db/drizzle/`, `.github/`, `stryker.config.ts` and
  `tolerated-mutants.json`, plus every Spec correction.
- A milestone's first specs pull request is reviewed by the Driver, in a fresh
  context, against the Feature's body and its test seams, and merges without
  the owner.
- A Spec correction is a pull request onto a `milestone/**` branch that changes
  `e2e/` after that milestone's specs have landed. A milestone's first specs
  pull request is never one. Every Spec correction needs the owner's approval of
  its current head, and the required check `Spec correction` enforces it, so the
  protection does not depend on a reviewer's restraint. A pull request into
  `main` is outside the check, since `main` already needs an approval.
- The Driver's review reports a `## Needs owner` section and stops, instead of
  merging, where it escalates.
- Migrations stay owned for now. Relaxing their review waits on the risk
  categories and safeguard assessment in `docs/ARCHITECTURE.md`.

ADR-0002's rule on the order of specs, Spec isolation and the approval on
every pull request into `main` are unchanged. `.github/CODEOWNERS` and
`docs/ARCHITECTURE.md` keep naming one set, which
`tools/gates/review-surface-gate.test.ts` asserts, and the gate asserts that the
`Spec correction` job exists, so `e2e/` cannot leave the list with nothing
protecting it.

## Consequences

- The owner no longer reads a milestone's first specs. A wrong requirement the
  Driver misses reaches the milestone, and is found when the behaviour is built
  or at the milestone's pull request into `main`, which the owner approves.
- `e2e/` protection depends on the `Spec correction` check being required on the
  `milestone` ruleset, a repository setting. Without it a Spec correction
  merges unattended. The check's own definition sits under `.github/`, which
  stays owned.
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
