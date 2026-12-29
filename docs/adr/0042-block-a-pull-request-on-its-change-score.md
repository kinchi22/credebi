# ADR-0042: Block a pull request on its Change score

**Status:** Accepted
**Date:** 2026-12-19
**Amended:** 2026-12-29, PR #PRNUM, which says the `milestone` ruleset now
enforces the owner's review of a register entry; amended rather than superseded
by the owner's choice

## Problem

ADR-0033 reports the Change score of every pull request and fails nothing on it,
until the target had been calibrated against real pull requests. A change can
therefore add code its tests do not kill, and merge.

## Decision

The required `Mutation testing` job fails a pull request whose Changed mutants
leave too many untriaged. An untriaged mutant is a survived or no-coverage one
that no live register entry tolerates (ADR-0034). Over the scored Changed
mutants, counted from raw counts and never from the rounded score:

- With 20 or more scored, untriaged ones may be at most 5% of the scored: 1 of
  20 passes, 2 of 21 fails.
- With 1 to 19 scored, none may be untriaged.
- With none scored, because there is no Changed mutant or every one is an error
  or ignored, the pull request passes.

A live register entry excuses its survivor from the verdict, and every score
still counts it as survived. An expired or stale entry, and an entry matching a
no-coverage mutant, excuse nothing. A File score and a push to `main` carry no
verdict. Regressed mutants and Module scores stay advisory.

The verdict and the exit code are pure functions in `tools/change-score.ts`,
used by CI's `Change score` step and by `pnpm test:mutation:changed`. On a pull
request the step exits non-zero on a failed verdict, an incomplete report and an
invalid register; a push to `main` fails only on an invalid register. Locally a
change exits non-zero on a failed verdict, and on an incomplete or invalid
report; `--file` still fails nothing on a low File score. The summary and the
artifact are written before the step fails. The job, its check name, the
rulesets, `mutate` and the global thresholds do not change.

## Evidence

Issue #753 read the `mutation-report` artifact of the final head of each of the
313 pull requests merged since 2026-11-20; 272 had a readable report. 198 had no
Changed mutant, and 74 would be judged. The rule would have blocked 8: #807,
#811, #812, #870, #872, #1049, #1339, #1346, three of them one change seen again
in its integration pull request. #870 and #872 were a real gap, 57.1% of 28 with
11 no-coverage. From 2026-11-25, once Implementers measured the target before
opening, it would have blocked 3 of 63, and the two survivors of #1339 and #1346
were error message strings, the kind the register tolerates.

## Consequences

- A pull request that only weakens tests has no Changed mutant and passes.
  Regressed mutants report it.
- A no-coverage mutant cannot be tolerated: test the code, delete it, or exclude
  it in `stryker.config.ts`, which the owner reviews. There is no bypass label.
- Identical mutants in one file cannot be tolerated, since an entry matching more
  than one mutant is stale. Revisit ADR-0034 if one ever blocks a pull request.
- A register entry on a milestone needs the owner's review as code owner, which
  the `milestone` ruleset enforces. The Driver's `## Needs owner` says what to
  judge.
- An open milestone gets no grace period: it is first judged when it merges
  `main` or at its integration pull request.

## Rejected alternatives

- **Zero untriaged at any size.** It would have blocked 21 of the 63 pull
  requests judged since 2026-11-25, against 3 for this rule.
- **Judging the score itself.** The score counts a tolerated survivor as
  survived, so #1339 at 93.5% would fail whatever was registered, and a small
  change moves a percentage by a whole mutant.
