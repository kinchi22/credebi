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
- A **Feature** number: run the loop over its frontier until it ends, as
  Stops says.
- Nothing: list the Ready Tasks and ask which to take.

When a Feature's Task is claimed and the Feature is not yet In Progress, set it
In Progress.

## The loop

Build frontier Tasks in parallel: at most three Tasks in flight at once, per
Driver, on either Harness and for every base branch. Each Task runs in an Agent
worktree of its own, made as `docs/agents/harnesses.md` says, whether or not any
other session is using the repository's primary tree: isolation never depends on
your judging whether it is busy. The gates share nothing, which is why a
worktree is enough: `pnpm test:integration` starts a throwaway Postgres of its
own through testcontainers, on a port it picks
(`tools/postgres-container.ts`); the container in
`docker-compose.yml` is the development database and no gate touches it.
`db:drift` and `db:check` read files and never connect.

Each Agent worktree is removed once its pull request has merged. When a loop
resumes, it finds Agent worktrees, each with an open pull request or none yet,
and classifies each by the rules below alone. List the worktrees with
`git worktree list --porcelain` and consider only those under the two
directories `docs/agents/harnesses.md` names for an Agent worktree: never the
primary tree, never one made by other tooling. Map each to its pull request
through the branch checked out there (`gh pr list --head <branch> --state
merged`, then `--state open`, then `--state closed`, in that order, since
`closed` includes merged), and classify it:

- A merged pull request: remove it, with no liveness check. Its work is on
  `main`, and no branch of another tool maps to a merged pull request of this
  loop.
- An open pull request: keep it, and its Task is in flight, unless the pull
  request is into a milestone and waits for the owner (step 4): that Task has
  stopped. One whose wait has ended (step 4) is in flight.
  The review of that pull request happens inside it.
- No Task branch (a detached Codex worktree has none to look up), a Task
  branch with no pull request, or a pull request closed without merging: remove
  it unless it is live. An Implementer that stopped on a question or failed
  part-way leaves such a worktree, and no Subagent of an earlier session can
  continue in it, since a resumed loop runs in a new session, where none of them
  survives. A worktree is live while another session's Implementer may still be
  running in it, and until that Implementer branches it looks exactly like an
  abandoned one, so removing a live worktree deletes a build mid-run.
  `docs/agents/harnesses.md` says what live means on each Harness and which
  worktrees are candidates. On Codex nothing marks a worktree live, so one clone
  runs at most one Codex Driver at a time and every Codex Agent worktree counts
  as not live.

An abandoned worktree is removed with the same command as a merged one, and its
local branches are deleted as that file says. Uncommitted changes and unpushed
commits go with it, without asking, as an Agent worktree is defined in
`docs/agents/harnesses.md`.

1. **Pick.** The frontier Tasks, specs first, up to the limit; a Task that
   merges or stops makes room for the next. Order comes only from the native
   blocking edges, so the specs Task and a Migration Task land before the Tasks
   behind them. No check of any kind is made for a conflict, including for Tasks
   that name the same file. Steps 2 to 7 run for each Task side by side, and a
   Task's own reviews, rebuild and stop are counted and decided alone.
2. **Build.** Dispatch an Implementer Subagent into a new Agent worktree, from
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
4. **Review.** Run `git fetch origin`; every Agent worktree shares the clone's
   refs, and the review reads the pull request's branch only as
   `origin/<branch>`, never a checkout. The review changes no files, and never
   checks a branch out in the primary tree. Its inputs are the Task, its
   Feature's body and that body's test seams: a specs pull request is judged
   against what they agreed, not against an implementation. You never review a
   diff inline, in any round, so its cost stays out of your context across a
   milestone. Reviewers inherit the session's model; set none. Post the report
   on the pull request as a comment, headed with the head commit it reviewed, so
   a resumed loop finds the last reviewed commit on GitHub.
   - **First review of a pull request.** Invoke the `code-review` Skill with
     `origin/<base>`, the pull request's base branch, as the fixed point. It
     runs two fresh reviewers, Standards and Spec.
   - **Recorded head check.** Before a later round, and before deciding a round
     is skipped, run `git merge-base --is-ancestor <recorded> origin/<branch>`,
     where the recorded head is the one in the previous review comment. Any
     non-zero exit, a commit that cannot be found included, is a failure: the
     recorded head is not an ancestor of the branch. On failure compute no
     delta, and use neither the skipped-round check nor the delta reviewer. Run
     the first review above. Its comment names the recorded head and says it is
     not an ancestor of the branch, and is headed with the head it reviewed.
     The failure alone adds nothing to `## Needs owner`. That review counts as
     an ordinary round of the Task.
   - **Skipped round.** When the recorded head check passes, list the merges
     of the base since the recorded head with
     `git log --merges --first-parent --format=%H <recorded>..origin/<branch>`,
     and the Task's own commits with
     `git log --no-merges --first-parent --format=%H <recorded>..origin/<branch>`.
     When the second prints nothing, and
     `git show --format= --remerge-diff <merge>` prints nothing for every merge,
     the round is skipped and not counted. A merge whose `--remerge-diff` is not
     empty resolved a conflict, and is reviewed as a later round below.
   - **Every later round of the same pull request.** When the recorded head
     check passes, dispatch one fresh reviewer Subagent instead of the
     `code-review` Skill. Its prompt names the delta,
     `<last-reviewed-commit>..origin/<branch>`, where the last reviewed commit
     is the head recorded in the previous review comment; the original
     acceptance criteria, which are the Task, its Feature's body and that
     body's test seams; and the reads to make. It judges the delta on both
     axes, Standards and Spec, against those criteria. It reads
     `AGENTS.md`, the sections of `docs/ARCHITECTURE.md` and `docs/DESIGN.md`
     the delta touches (`grep -n '^#' <file>` lists them), and looks up each
     `docs/GLOSSARY.md` term the delta uses, and each deployment or operations term
     in `## Terms` of `docs/DEPLOYMENT.md`. It changes no files.
     The Driver finds each merge of the base since the recorded head with
     `git log --merges --first-parent <recorded>..origin/<branch>` and names
     every one in the prompt. The reviewer reviews the Task's own changes on
     either side of each merge and the merge's conflict resolutions
     (`git show --remerge-diff <merge>`), and leaves out the changes the base
     brought in. It returns any of the escalations below, hard violations,
     requirements missing or wrong, and judgement calls, each reported
     separately, and the content of the `## Needs owner` section.

   **Escalations.** Each of these is a hard stop, never a note:
   - weakened assertions;
   - `skip`, `fixme` or `only`;
   - deleted coverage;
   - changed test seams;
   - unresolved requirements;
   - bypassed or weakened gates;
   - any migration not in the additive category of `docs/ARCHITECTURE.md`.

   Any escalation stops the merge, and is a stop of its Task, until the
   owner's approval of the pull request's current head ends its wait (below).
   Every review
   comment ends with a `## Needs owner` section: each decision, why it needs the
   owner, and how it departs from the agreed spec, or "None" when nothing does.
   The section names each escalation, each owned path in the diff, each Spec
   correction, and a migration's category. This is the one definition of waiting
   for the owner, and the other steps point here. A pull request into a
   milestone waits for the owner while the latest review comment on it has a
   `## Needs owner` section other than "None", unless the owner's latest
   decisive review approves its current head. A decisive review is APPROVED,
   CHANGES_REQUESTED or DISMISSED, and the last of them counts; a comment from
   the owner is not decisive and does not end the wait. "Approves its current
   head" is the condition the `Spec correction` check applies
   (`ownerApprovedHead` in `tools/spec-correction.ts`). The rule is the same
   for a Spec correction, an owned path, an escalation and a migration's
   category. One with no review comment yet is in flight and gets its review.
   CHANGES_REQUESTED from the owner sends the pull request back to its
   Implementer as step 5 says.

   Read the head the approval names: `gh api --paginate
   repos/{owner}/{repo}/pulls/<pr>/reviews`, keeping only the reviews whose
   `user.login` is the owner, as `tools/check-spec-correction.ts` does, and
   comparing the last decisive one's `commit_id` with the head. On #1237
   GitHub moved the owner's approval to the clean `gh pr update-branch` merge
   commit: the approval was submitted at 01:34 on `2ad9923`, the update commit
   `b768448` was made at 01:52, and the approval's `commit_id` then read
   `b768448`. That was observed once, so the Driver reads the head the approval
   names and never assumes it moves. When the approval does not name the
   current head, the pull request waits for the owner again.

   Read the pull request's required checks
   (`gh pr checks <pr> --required`) every time a review of it finishes.

   A pull request that writes or corrects specs and pins a sentence outside the
   cases `docs/ARCHITECTURE.md`, "Writing a spec", allows has a finding, which
   its reviewers return and step 5 sends back.

   The pull request body must record the Change score or File score and each
   survived or no-coverage mutant left with its reason. A missing record, or a
   survivor without a reason, is a finding sent back in step 5. A register
   entry added, changed or removed in `tolerated-mutants.json` is named under
   `## Needs owner`: an added or changed one with its survivor and why it is not
   worth killing, a removed one with why it goes.
   On a pull request into a milestone, read the comparison from the output
   summary of its `E2E build (advisory, Feature specs)` check run, headed
   "Comparison with the baseline report", with the one call in
   `docs/ARCHITECTURE.md`, "How a criterion ships".
   The Implementer has already fixed its Task's own failing specs from this
   comparison before handing back, and you still read it. It is a finding sent
   back in step 5 when a Task that builds behaviour has no Feature spec turned
   to passing, or has any turned to failing. A report that says "No baseline"
   proves nothing either way: it is neither a pass nor a finding by itself.
   A test in its Inconclusive group, `not run` on either side, is neither
   turned to passing nor turned to failing. A leg that runs out of time fails as
   incomplete and names the tests that did not run; the summary says when the
   baseline it compared with is incomplete. Read the specs it did judge, and do
   not count the unrun ones either way.
5. **Fix.** A review fails when either axis reports a hard violation, or a
   requirement missing or wrong. Judgement calls are the Subagent's to take or
   leave, with a reason in the pull request. A question only the owner can
   answer goes to them as in step 3, whenever it arises, and is no review.
   Reviews are counted per Task, across every pull request it has. Red
   required checks sent back are not a review and are not counted; the fix is
   reviewed as a later round of step 4.
   - **Sending a pull request back.** A failing review, or CHANGES_REQUESTED
     from the owner as the latest decisive review, sends its findings (the
     owner's, in the second case) and
     any red required checks back together; a passing review with red required
     checks sends the red checks alone. A holder of the Merge turn that turns
     red, and one a resumed loop finds red, go back the same way. The Driver has
     no rerun policy for required checks: the Implementer reads the cause.
     Findings and red checks go to the same Subagent when it can still be
     continued in this session, which a resumed loop never can. A conflict with the base always goes to a
     fresh Implementer, and so do findings and red checks when the Subagent
     cannot be continued. To dispatch one, remove the old Agent worktree, when
     one remains, as `docs/agents/harnesses.md` says for removal and keeping
     the remote branch, and dispatch a fresh Implementer into a new Agent
     worktree as in step 2, with the prompt: "Return to pull request #<pr>:
     <the findings, the failing checks, or: merge the base>. Follow
     `docs/agents/skills/implement-issue-implementer.md`, `## Returning to an
     open pull request`."
   - **Reviews 1 to 3.** Send the findings back and review again.
   - **From review 4 on.** A failing review whose hard finding repeats a kind
     raised by an earlier one -- the same rule broken, however it is worded,
     such as a second reimplementation of something that already exists --
     means the approach is wrong, not its details. Rebuild: close the pull
     request unmerged, write into the issue body, as scope, the approach the
     rebuild takes instead and every hard finding so far, and dispatch a fresh
     Implementer into a new Agent worktree as in step 2. A Task is rebuilt at
     most once. A failing review whose findings are all of new kinds, or one
     after the rebuild, is sent back to the one then building.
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
7. **Merge.** A pull request into `main` merges only after the owner's
   approval (Stops), and is never brought up to date, since `main` requires no
   up-to-date branch. A pull request into a milestone merges only while it
   holds the Merge turn, below. Either merges with `gh pr merge <pr> --squash`
   once its required checks are green (`gh pr checks <pr> --watch --required`),
   with no wait for the owner outstanding (step 4); an owned path or an
   escalation the owner has approved does not stop it. Only once the merge has
   succeeded, remove the Agent worktree and its local branches as
   `docs/agents/harnesses.md` says. A merge refused because the base moved
   again is handled under Holding it below; any other refusal is a stop of
   its Task (Stops), whether the pull request is into `main` or a milestone,
   with no retry, and the Agent worktree stays.

   **The Merge turn.** The Driver gives it to one pull request into a
   milestone at a time and finishes with that pull request before it gives it
   to another.
   - **Eligible.** A pull request is eligible for the turn when its latest
     review passes, the commits since the head recorded in that review form a
     skipped round (step 4), and its required checks are green. A pull request
     whose wait for the owner has ended (step 4) is eligible on the approval
     alone, with its required checks green; it is ordered by the time of that
     approval. Only the holder
     is ever brought up to date. A pull request awaiting review or a later
     round is never touched, and a sibling's merge leaves every other open pull
     request as it was.
   - **Holding it.** The eligible pull request whose latest passing review was
     posted first takes the turn and keeps it until it merges or gives it up, and no
     other pull request into that milestone is brought up to date or merged
     meanwhile. Run `git fetch origin`, and when
     `git merge-base --is-ancestor origin/<base> origin/<branch>` fails, run
     `gh pr update-branch <pr>`, which merges the base and never rebases. Wait
     for its required checks, then merge. When the merge is refused because the
     base moved again, run the same test and update again: the holder still
     holds the turn.
   - **Giving it up.** The holder gives up the turn when its update conflicts,
     which goes to a fresh Implementer, when it waits for the owner again
     (step 4), as when `update-branch` makes a head the approval does not name,
     or when a required check of its own
     turns red, which goes back as step 5 says. In the conflict and red cases it is
     eligible again once a later round of step 4 passes, live or resumed; in
     the waiting case, once the approval names its head. A
     holder whose merge is refused for another reason gives it up too (step 7),
     and is never eligible again.
   - **A resumed loop** gives the turn first to a pull request whose commits
     since its passing review form a skipped round, or whose wait for the owner
     has ended (step 4), and whose required checks
     are running or green, in the order of Holding it when two match. A holder found red is sent back
     as step 5 says.
   - **A pull request that waits for the owner** (step 4) never takes the turn
     and is never merged by the Driver. Once the owner approves its current
     head it waits no longer, and holds the turn like any other, the Driver
     bringing its base in with `gh pr update-branch` and merging it.
8. **Read the milestone's two advisory checks**, on a Feature with a
   milestone. A push to the milestone starts both, and `docs/ARCHITECTURE.md`,
   "How a criterion ships", says how they split the specs. Read each on its own;
   neither says anything about the other.
   - **`E2E build (advisory, existing specs)`**: the aggregate of four shards,
     `E2E build (advisory, existing specs, shard n/4)`, which judge nothing. A
     failing test it lists is a regression candidate. Investigate it; a
     regression the milestone is carrying is a Bug, opened and kept from the
     integration pull request. A spec it lists as `selected but never run`, a
     shard that timed out or never reported, or a blob report it could not
     read is inconclusive, neither a pass nor a regression: the check fails,
     and the failures it does list still stand.
     Read only the aggregate: a shard's own check goes red when a test in its
     share fails, when its step times out or when the comparison fails, because
     its step exits non-zero, and that is not a second verdict.
   - **`E2E build (advisory, Feature specs)`**: the Feature's own specs, red
     until their Task lands. Read it as progress, not as a regression.
     When it runs out of time it fails as incomplete, still writing its
     report; the tests that did not run are `not run`, named in the summary,
     which is not a failure and not a skip.
   - **Skipped**: the log says no spec file is in that group, and nothing ran.
     That is not a pass of anything.
   - **Inconclusive**: a failed comparison, a step before the tests that
     failed, a cancelled leg, and the specs an aggregate
     lists as never run, or counts as `not run`. It proves nothing either way;
     neither a pass nor a regression. Find what broke the leg: a fault in the
     workflow or the build is a Bug. Otherwise read the next push's run; the
     last Task's push has none, and the integration pull request's required
     suite judges instead.
   The log lists the spec files removed since the merge-base: none is tested.
   The Feature-specs leg uploads its HTML report and traces as
   `playwright-report-advisory-feature`. The aggregate uploads the existing
   specs' merged HTML report and traces as `playwright-report-advisory-existing`;
   a shard uploads only its blob report, as `advisory-existing-blob-report-n`.
9. **Next.** On a Feature, go back to 1.

## Stops

A stop on one Task stops new dispatches; the Tasks in flight continue to their
own merge or stop. A stop is:

- **A pull request needs the owner**: one into a milestone that waits for the
  owner (step 4), or any pull request into `main` with an escalation. Name it
  and what they are approving, as its `## Needs owner` section says.
  After a milestone carrying a migration reaches `main`, `Apply migrations`
  waits for their approval too, and every other milestone carrying a migration
  needs it regenerated (`docs/agents/migration-regeneration.md`).
- **A merge is refused** for a reason other than the base moving again
  (step 7). Quote `gh`'s refusal message, and name the Agent worktree left in
  place.
- **Checks are red** and the Subagent cannot make them green without changing
  a gate, a spec, or a decision outside the Task.
- **A sixth review still fails** (step 5). Name the findings that remain, the
  kinds that kept returning, and the approach of the rebuild if there was one.
- **The frontier is empty but Tasks are open**, with nothing in flight to
  unblock them: they are blocked, assigned or not Ready. Say which, and by what.
- **The milestone needs something from `main`.** The owner syncs it, in a
  pull request they bypass-merge as a merge commit (`docs/ARCHITECTURE.md`); the
  Driver cannot merge it.

A pull request into `main` awaiting the owner's approval is no stop. Its Task
stays in flight, counting toward the limit, until it merges, and the Driver
keeps filling the room left. A Bug, and a Feature with no milestone, ship this way.

**Every Task is closed.** For a milestone, open the integration pull request,
`milestone/<name> -> main`, titled after the Feature, its body written
with the `pr` Skill, listing each merged Task, carrying a
`## Needs owner` section gathered from its Tasks' review comments ("None"
when every one said so), and ending with `Closes #<feature>`. Set the
Feature In Review. When the milestone carries a migration of the Owner required
category, that section also reminds the owner to take a manual Neon
snapshot of the production database before approving `Apply migrations`
(`docs/DEPLOYMENT.md`, "Releasing"). The owner approves it. A Feature with no
specs has no milestone branch, so its last Task's pull request closes it, and a
Feature whose every criterion the app already meets has none either, so its
specs pull request closes it. For either, open no integration pull request.

**The report.** The Driver reports once, when nothing is in flight but pull
requests into `main` awaiting the owner's approval, and no Task can be
dispatched: the frontier is empty, no room is left, or a stop halted dispatches.
It names every stop with its `## Needs owner` section, lists each pull request
awaiting the owner, the integration pull request among them, with its
`## Needs owner` section, and names every Agent worktree left in place with its
path. A Feature with no milestone whose Tasks have all merged is reported done.
The owner approves the pull requests, and the Driver merges each one whose
current head the owner has approved, as step 7 says, the integration pull
request among them; or the owner resumes the loop with the same invocation.

Resuming later is the same invocation. The state is on GitHub.
