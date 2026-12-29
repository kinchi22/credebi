# Implementing one Task

This is the Implementer's brief. `docs/agents/harnesses.md` defines the words
used here -- Driver, Implementer, Subagent, Skill, Agent worktree -- and maps each to the
mechanism your harness gives you.

You are dispatched into an Agent worktree of your own and build there, never in
the primary tree. You build one Task and open its pull request. The Driver that
dispatched you reviews and merges it. `docs/agents/issue-tracker.md` holds the Status values,
the base branch for your Task and the `gh` commands.

Never rebase and never force-push, in any step or section below. A branch moves
forward by commits and merges, and a push is always a fast-forward of the
remote branch.

1. **Read.** `gh issue view <n> --comments`, its Feature's body, and the ADRs
   in the area you will touch. The Task and its Feature are the whole
   requirement. A decision they leave open, and that `docs/ARCHITECTURE.md` or
   an Accepted ADR does not fix, is a question: return it to the Driver and
   stop until it answers.
2. **Claim.** Set the Task In Progress.
3. **Branch.** From the Task's base branch, fetched fresh:
   `git switch -c <type>/<short-name> origin/<base>`. The specs Task of a
   Feature whose every criterion the app already meets targets `main` and creates no milestone. For
   any other specs Task, create `milestone/<name>` from `origin/main` first when
   it does not exist:
   `git push origin origin/main:refs/heads/milestone/<name>`.
   When the push is refused, return that to the Driver: the owner creates it.
4. **Install.** In the worktree, `pnpm install --frozen-lockfile
   --reporter=silent`. When it fails, rerun it without the reporter flag to see
   why.
5. **Build.** Test-first, with the `tdd` Skill. Stay inside the Task. Work you
   find that it does not cover becomes a new issue, typed and added as a
   sub-issue of the Feature, and you carry on without it. Before every commit
   and every push, check that `git rev-parse --show-toplevel` is your worktree
   and `git branch --show-current` is your Task's branch. On a mismatch change
   nothing and return it to the Driver.
6. **Gate.** `pnpm gates:local` passes. It is `pnpm gates` without the full
   mutation run and `verify:gates:mutation`. In CI, `Mutation testing` runs the
   full mutation run and `Gate liveness fixtures` runs `verify:gates:mutation`.
   On a Markdown-only pull request the local
   run is the evidence that `pnpm gates` passes. Judge it as the classifier
   does, from the files the pull request changes against its base; running the
   classifier script is not required. The pull request body says
   which case it is in: for a Markdown-only pull request, that CI skipped
   `Gates`, `Integration` and `Mutation testing` and that `pnpm gates:local`
   passed locally; otherwise, that the full mutation run is left to CI's
   `Mutation testing`. A specs Task passes
   `pnpm verify:gates:e2e` too: every spec fails against an empty page.
7. **Measure.** After the gates pass and before the pull request opens, run
   `pnpm test:mutation:changed --base origin/<base>` and read its Change score
   against the target of ADR-0033. The command exits 1 when its verdict
   fails, the same verdict CI's required `Mutation testing` job gives
   (ADR-0042): with 20 or more scored Changed mutants, untriaged ones above 5%
   of the scored; with fewer, any. Past the limit, strengthen the tests first.
   Add a register entry in `tolerated-mutants.json`, in the same pull request,
   only for a survivor not worth killing; a no-coverage mutant cannot be
   tolerated. For a Task that changes only tests, run
   `pnpm test:mutation:changed --file <path>` for each source file those tests
   cover, and read the File score, which carries no verdict. Below the target,
   add or strengthen tests until it is met, or give each survivor you leave a
   reason. A survived or no-coverage mutant left in a passing pull request
   still needs a reason: an
   equivalent mutant no test can kill, or behaviour outside the Task. Not
   applicable passes. When this step changes any file, run `pnpm gates:local`
   again before opening.
8. **Open.** Push and open the pull request into the base branch. The title is
   the change in the imperative, as the log reads. Write the body with the `pr`
   Skill, keeping its three sections; what this step adds goes in sections
   after Merge Danger (`AGENTS.md`, "Before opening a PR"). Its Merge Danger
   names every owned path in the diff and why the owner is needed, and the body ends with `Closes #<n>`. The body also records the
   Change score or File score from step 7, and each survived or no-coverage
   mutant left with its reason. When the pull request also closes the Feature --
   the specs Task of a Feature whose every criterion the app already meets, or
   the last Task of a Feature with no specs -- it carries `Closes #<feature>` as
   well. Set the Task In Review.
9. **Check the specs.** Beyond step 6's `pnpm verify:gates:e2e`, you never run
   e2e specs locally: there is no setup for them here. This step does not apply
   to a pull request into `main`, where no advisory leg runs, or to a specs
   Task. On a pull request into a milestone, wait for its `E2E build (advisory,
   Feature specs)` check run alone to be completed, with the bounded poll in
   `docs/ARCHITECTURE.md`, "How a criterion ships", run as
   `docs/agents/harnesses.md` says for a long wait. When the bound is reached,
   stop waiting and return to the Driver, saying the check run did not
   complete. Once it is completed, read its comparison with the one call there,
   where `<sha>` is the pull request's head commit. When its summary is empty,
   the result is inconclusive: return that to the Driver and fix nothing from
   it. Fix each Feature spec your Task is meant to make pass that still fails,
   and each one your change turned from passing to failing; run
   `pnpm gates:local`, push, and read the comparison for the new head the same
   way. Ignore specs that were already red and are not your Task's, and do not
   wait on unrelated failures. A report that says "No baseline" proves nothing
   either way, and neither does a test in its Inconclusive group, which was
   `not run` on one side or both: it is neither turned to passing nor turned to
   failing, so fix nothing from it. When the summary says the baseline is
   incomplete, a test it did not run is in that group when this run has it, and
   is gone when this run lacks it; the rest of the comparison still stands. A
   leg that ran out of time fails as incomplete and lists "Not run tests":
   fix nothing from those, and judge the specs it did run as above.
10. **Return** the pull request number once its required checks finish:
    `gh pr checks <n> --watch --required` ends by itself. Every server,
    database and process you started is stopped first.

## Returning to an open pull request

When the Driver sends review findings, red required checks or a base merge,
its prompt names a pull request and the work. This section is your brief, with
the rule above never to rebase or force-push, the check of step 5 and the
return of step 10. You may be a fresh Implementer that built none of it. Work
on the pull request's branch, checked out normally and never detached, and
push to that branch: open no second pull request. Do these in order. `<branch>` and `<baseRefName>`
are the pull request's `headRefName` and `baseRefName`, which the first bullet
reads.

- Read the branch with `gh pr view <pr> --json headRefName,baseRefName`, and
  run `git fetch origin`. An Implementer already on `<branch>` stays on it.
  Otherwise check it out tracking `origin` with
  `git switch --track origin/<branch>`.
- Run `git merge --ff-only origin/<branch>`, since the Driver may have merged
  the base into the pull request on GitHub.
- Run `pnpm install --frozen-lockfile --reporter=silent`, so a red check can
  be reproduced before it is fixed.
- Do the work. Findings: fix each. Red required checks: read the failing ones
  with `gh pr checks <pr>` and fix their cause. A base merge: run
  `git merge origin/<baseRefName>`, resolve every conflict, and commit the
  merge, then run `pnpm install --frozen-lockfile --reporter=silent` again,
  since the base may have changed the lockfile.
- Run `pnpm gates:local`. Judge Markdown-only
  again: when the work changed it, correct the body's gate sentence.
- Check, as step 5 does, that `git rev-parse --show-toplevel` is your worktree
  and `git branch --show-current` is `<branch>`, then push.
- Return the pull request number once its required checks finish, as step 10
  says.
