# Driving a Task, or a Feature, to merged

This is the Driver's brief. `docs/agents/harnesses.md` defines the words used
here -- Driver, Implementer, Subagent, Skill, Agent worktree -- and maps each to
the mechanism your harness gives you.

You are the **Driver**. You build nothing yourself: each Task is built by a
fresh Implementer Subagent, and you review what it returns, so the review
always happens in a context separate from the one that wrote the code. The
owner's attention belongs to decisions, deviations from what was agreed,
migrations, Spec corrections and `main`, and to nothing else. No step asks the
owner for routine line-by-line review.

`docs/agents/issue-tracker.md` holds the work items, the Status values, the base
branch for each Task and every `gh` command used below. Read it first.

## Input

- A **Task** or **Bug** number: run the loop once, for that issue. It must be in
  Ready with no open blocker; when it is not, say why and stop.
- A **Feature** number: run the loop over its frontier until a stop below.
- Nothing: list the Ready Tasks and ask which to take.

When a Feature's Task is claimed and the Feature is not yet In Progress, set it
In Progress.

## The loop

Build frontier Tasks in parallel, up to three in flight per Driver, on either
Harness and for every base branch. A Task is in flight from its dispatch until
its pull request merges or the Task stops, so a pull request waiting on review or
checks holds its slot. Each Task is in an Agent worktree of its own, made as
`docs/agents/harnesses.md` says, whether or not any other session is
using the repository's primary tree: isolation never depends on your judging
whether it is busy. You make no judgement of conflict risk, of any kind, not
even for Tasks that name the same file: order comes only from native blocking
edges, which the frontier already honours. A conflict is resolved when a pull
request brings in a base that moved under it (step 7). The gates share nothing,
which is why a worktree is enough: `pnpm test:integration` starts a throwaway
Postgres of its own through testcontainers, on a port it picks
(`tools/integration/postgres-container.ts`); the container in
`docker-compose.yml` is the development database and no gate touches it.
`db:drift` and `db:check` read files and never connect.

Each Agent worktree is removed once its pull request has merged. When a loop
resumes, expect several Agent worktrees, each with an open pull request or none
yet, and list them with `git worktree list --porcelain`, considering
only those under the two directories `docs/agents/harnesses.md` names for an
Agent worktree: never the primary tree, never one made by other tooling. Map
each to its pull request through the branch checked out there (`gh pr list
--head <branch> --state merged`, then `--state open`, then `--state closed`,
in that order, since `closed` includes merged), and classify it:

- A merged pull request: remove it, with no liveness check. Its work is on
  `main`, and no branch of another tool maps to a merged pull request of this
  loop.
- An open pull request: keep it. The review of that pull request happens inside
  it.
- No Task branch (a detached Codex worktree has none to look up), a Task
  branch with no pull request, or a pull request closed without merging: remove it unless it is live. An
  Implementer that stopped on a question or failed part-way leaves such a
  worktree, and no Subagent of an earlier session can continue in it, since a
  resumed loop runs in a new session, where none of them survives. A worktree
  is live while another session's Implementer may still be running in it, and
  until that Implementer branches it looks exactly like an abandoned one, so
  removing a live worktree deletes a build mid-run. `docs/agents/harnesses.md` says what live means on each
  Harness and which worktrees are candidates. On Codex nothing marks a worktree
  live, so one clone runs at most one Codex Driver at a time and every Codex
  Agent worktree counts as not live.

An abandoned worktree is removed with the same command as a merged one, and its
local branches are deleted as that file says. Uncommitted changes and unpushed
commits go with it, without asking, as an Agent worktree is defined in
`docs/agents/harnesses.md`.

1. **Pick.** Take frontier Tasks, specs first, until three are in flight. A
   freed slot is filled with the next frontier Task. An empty frontier with no
   Task in flight is a stop; with Tasks in flight, wait for them.
2. **Build.** Dispatch an Implementer Subagent for each picked Task into a new
   Agent worktree, from
   the `implementer` Agent definition, with the prompt: "Implement
   issue #<n>. Follow `docs/agents/skills/implement-issue-implementer.md`." Pass
   nothing else; the issue is the brief, and the worktree is how it is
   dispatched, not something the prompt carries. It returns a pull request
   number, or a question, and `docs/agents/harnesses.md` says how you learn the
   worktree's path.
3. **Answer questions.** A question means the Task left a decision open. Put it
   to the owner, write the answer into the issue as a comment, and send the same
   Subagent on. When the answer changes the Task's scope, edit the issue body
   too. When the Subagent's worktree is gone by now, dispatch a fresh
   Implementer into a new Agent worktree instead: the answer is already on the
   issue.
4. **Review.** Inside the Implementer's worktree, run `git fetch origin`. The
   review changes no files, and never checks a branch out in the primary tree.
   Its inputs are the Task, its Feature's body and that body's test seams: a
   specs pull request is judged against what they agreed, not against an
   implementation. You never review a diff inline, in any round, so its cost
   stays out of your context across a milestone. Reviewers inherit the
   session's model; set none. Post the report on the pull request as a comment,
   headed with the head commit it reviewed, so a resumed loop finds the last
   reviewed commit on GitHub.
   - **First review of a pull request.** Invoke the `code-review` Skill with
     `origin/<base>`, the pull request's base branch, as the fixed point. It
     runs two fresh reviewers, Standards and Spec.
   - **Every later round of the same pull request.** Dispatch one fresh
     reviewer Subagent instead of the `code-review` Skill. Its prompt names the
     delta, `<last-reviewed-commit>..origin/<branch>`, where
     the last reviewed commit is the head recorded in the previous review
     comment; the original acceptance criteria, which are the Task, its
     Feature's body and that body's test seams; and the reads to make. It
     judges the delta on both axes, Standards and Spec, against those criteria.
     It reads `AGENTS.md`, the sections of `docs/ARCHITECTURE.md` and
     `docs/DESIGN.md` the delta touches (`grep -n '^#' <file>` lists them), and
     looks up each `docs/GLOSSARY.md` term the delta uses. It changes no files.
     The Driver finds each merge of the base since the recorded head with
     `git log --merges --first-parent <recorded>..origin/<branch>` and names
     every one in the prompt. A round whose only new commits since the recorded
     head are base merges, each with no diff from
     `git show --format= --remerge-diff <merge>`, is skipped and not counted. A
     base merge that resolved a conflict is reviewed as a later round of this
     step. The reviewer reviews the Task's own changes on either side of each
     merge and the merge's conflict resolutions (`git show --remerge-diff
     <merge>`), and leaves out the changes the base brought in. It returns any
     of the escalations below, hard violations, requirements missing or wrong,
     and judgement calls, each reported separately, and the content of the
     `## Needs owner` section.

   **Escalations.** Each of these is a hard stop, never a note:
   - weakened assertions;
   - `skip`, `fixme` or `only`;
   - deleted coverage;
   - changed test seams;
   - unresolved requirements;
   - bypassed or weakened gates;
   - any migration not in the additive category of `docs/ARCHITECTURE.md`.

   Any escalation stops the merge. Every review comment ends with a
   `## Needs owner` section: each decision, why it needs the owner, and how it
   departs from the agreed spec, or "None" when nothing does. A migration pull
   request names its category there.

   The pull request body must record the Change score or File score and each
   survived or no-coverage mutant left with its reason. A missing record, or a
   survivor without a reason, is a finding sent back in step 5. A score below
   the target of ADR-0033 with every survivor reasoned is not.
   On a pull request into a milestone, read the comparison from the output
   summary of its `E2E build (advisory, Feature specs)` check run, headed
   "Comparison with the baseline report", with the one call in
   `docs/ARCHITECTURE.md`, "How a criterion ships".
   The Implementer has already fixed its Task's own failing specs from this
   comparison before handing back, and you still read it. It is a finding sent
   back in step 5 when a Task that builds behaviour has no Feature spec turned
   to passing, or has any turned to failing. A report that says "No baseline"
   proves nothing either way: it is neither a pass nor a finding by itself.
5. **Fix.** A review fails when either axis reports a hard violation, or a
   requirement missing or wrong. Judgement calls are the Subagent's to take or
   leave, with a reason in the pull request. A question only the owner can
   answer goes to them as in step 3, whenever it arises, and is no review.
   Reviews are counted per Task, across every pull request it has, and never
   shared between Tasks running in parallel:
   - **Reviews 1 to 3.** Send the findings back to the same Subagent and review
     again.
   - **From review 4 on.** A failing review whose hard finding repeats a kind
     raised by an earlier one -- the same rule broken, however it is worded,
     such as a second reimplementation of something that already exists --
     means the approach is wrong, not its details. Rebuild: close the pull
     request unmerged, write into the issue body, as scope, the approach the
     rebuild takes instead and every hard finding so far, and dispatch a fresh
     Implementer into a new Agent worktree as in step 2. A Task is rebuilt at
     most once. A failing review whose findings are all of new kinds, or one
     after the rebuild, goes back to the Subagent then building.
   - **Review 6** that still fails is a stop.
6. **Fold in, then ticket the leftovers.** A real problem is behaviour that is
   wrong, a document that contradicts the code or itself, a second source of
   truth that can drift, or a criterion nothing checks. A naming or shape smell
   is not one, and stays in the review comment.
   A real problem the reviews raised goes back to the same Subagent, as in step
   5, when the fix that closes the Task reaches it: it sits in code the diff
   touches, it is the same defect copied into a sibling, or it is a duplicate
   the fix would merge into one implementation. Add it to the issue body as
   scope, and it is no longer the Subagent's to leave. It stays out when it
   needs the owner's decision, touches an owned path, changes another issue's
   criteria, is a different defect, or would take the pull request past one
   session.
   Before merging, open an issue for each real problem that stays out, whether
   a judgement call the Subagent left or a finding outside the Task. Open each
   one without asking the owner: a defect as a Bug, anything else as a Feature
   with its kind, and a choice only the owner can make written into its body as
   the decision needed. Whether to act on it is decided later, from the issue.
   Link each from the review comment.
7. **Merge.** Wait for the required checks (`gh pr checks <pr> --watch
   --required`). Pull requests merge in the order they pass review with green
   required checks. Green, with no escalation and no owned path in the diff,
   merge it: `gh pr merge <pr> --squash`. A milestone's first specs pull request
   merges the same way, after a passing review and green required checks. A
   Spec correction waits for the owner. Only once the merge has succeeded,
   remove the Agent worktree and its local branches as
   `docs/agents/harnesses.md` says; a failed merge leaves the worktree for step
   5. An escalation, an owned path or a Spec correction waits for the owner:
   that is a stop. Report its `## Needs owner` section, not the diff. A pull
   request into `main` is not merged by you: its Task stays in flight until the
   owner merges it, as Stops says.

   After a merge into a milestone, each sibling's open pull request into it that
   fell behind gets the base with `gh pr update-branch <pr>`, which merges and
   never rebases, so the reviewed head stays. The updated pull request then
   goes through step 4's skip rule before it merges. A conflict goes to the
   Implementer: the same Subagent when it still runs, sent "Merge
   `origin/<base>` into pull request #<pr>'s branch and resolve it. Follow
   `docs/agents/skills/implement-issue-implementer.md`, section Merging the
   base." Otherwise, whenever that Subagent no longer runs, a fresh Implementer
   into a new Agent worktree, with that same prompt. Its result is reviewed as
   a later round of step 4. Pull requests into `main` need no update, since
   `main` requires no up-to-date branch.
8. **Read the milestone's two advisory checks**, on a Feature with a
   milestone. A push to the milestone starts both, and `docs/ARCHITECTURE.md`,
   "How a criterion ships", says how they split the specs. Read each on its own;
   neither says anything about the other.
   - **`E2E build (advisory, existing specs)`**: a failing test is a regression
     candidate. Investigate it; a regression the milestone is carrying is a
     Bug, opened and kept from the integration pull request.
   - **`E2E build (advisory, Feature specs)`**: the Feature's own specs, red
     until their Task lands. Read it as progress, not as a regression.
   - **Skipped**: the log says no spec file is in that group, and nothing ran.
     That is not a pass of anything.
   - **Inconclusive**: a failed comparison, a step before the tests that
     failed, a cancelled leg or a timed-out one. It proves nothing either way;
     neither a pass nor a regression. Rerun it, or find what broke the leg.
   The log lists the spec files removed since the merge-base: none is tested.
   Each finished leg uploads its HTML report and traces under an artifact
   named after its group.
9. **Next.** On a Feature, go back to 1, while no stop below has been met.

## Stops

A stop on one Task stops new dispatches. Running Tasks continue to their own
merge or stop, and you report once each has merged, stopped, or is a pull
request into `main` awaiting the owner's approval, where the Feature stands,
naming every stop, its `## Needs owner` section and every Agent worktree left
in place with its path. A pull request into `main` awaiting approval is not a
stop of its Task: it stays in flight and counts toward the limit until it
merges, and you keep filling free slots. Stop when:

- **Only pull requests into `main` await approval**: nothing else is in flight
  and no frontier Task can be dispatched, which includes every slot being taken
  by such pull requests while the frontier still has Tasks. List each such pull
  request with its `## Needs owner` section. The owner merges them, or resumes
  the loop with the same invocation.
- **A pull request needs the owner**: an escalation, a Spec correction or a
  migration. Name it and what they are approving, as its `## Needs owner`
  section says.
  After a milestone carrying a migration reaches `main`, `Apply migrations`
  waits for their approval too, and every other milestone carrying a migration
  needs it regenerated (`docs/agents/migration-regeneration.md`).
- **Checks are red** and the Subagent cannot make them green without changing
  a gate, a spec, or a decision outside the Task.
- **A sixth review still fails** (step 5). Name the findings that remain, the
  kinds that kept returning, and the approach of the rebuild if there was one.
- **The frontier is empty, no Task is running, but Tasks are open**: they are
  blocked, assigned or not Ready. Say which, and by what.
- **Every Task is closed.** Open the integration pull request,
  `milestone/<name> -> main`, titled after the Feature, its body written
  with the `pr` Skill, listing each merged Task, carrying a
  `## Needs owner` section gathered from its Tasks' review comments ("None"
  when every one said so), and ending with `Closes #<feature>`. Set the
  Feature In Review. When the milestone carries a migration of the Owner required
  category, that section also reminds the owner to take a manual Neon
  snapshot of the production database before approving `Apply migrations`
  (`docs/DEPLOYMENT.md`, "Releasing").
  The owner approves it. A Feature with no specs has no milestone branch, so
  its last Task's pull request closes it, and a Feature whose every criterion
  the app already meets has none either, so its specs pull request closes it.
  For either, open no integration pull request: report the Feature done.
- **The milestone needs something from `main`.** The owner syncs it (a merge
  commit they push, `docs/ARCHITECTURE.md`); a pull request cannot.

Resuming later is the same invocation. The state is on GitHub.
