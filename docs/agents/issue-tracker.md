# Issue tracker: GitHub Issues and Project #2

The work is tracked in this repository's GitHub Issues and on the project
[Double-Entry Bookkeeping Roadmap](https://github.com/users/kinchi22/projects/2).
They are the durable state: requirements, decisions and progress are written
there, so a session with no memory of an earlier one can pick the work up. Work
found along the way that is not the current Task becomes an issue of its own.
Everything written there -- titles, bodies, comments -- is in English, whatever
language the session is held in.

## Work items

| Item    | Label          | What it is |
| ------- | -------------- | ---------- |
| Feature | `type:feature` | One or more acceptance criteria. Its body is the spec. It gets one milestone branch (`docs/ARCHITECTURE.md`, "How a criterion ships"), and the `milestone/<name> -> main` pull request closes it, except as "Features with no milestone" says. |
| Task    | `type:task`    | A sub-issue of a Feature, sized to one session: one Task, one branch, one pull request. A Task that needs more than one session is split before it starts. |
| Bug     | `type:bug`     | A defect. Worked like a Task, and with no Feature above it, its pull request goes to `main`, except as "A Bug with a failing spec" says. |

The label is the type. GitHub's Issue Types are an organisation feature and are
not used. A Feature's progress is its sub-issues' completion.

## Kind

Every Feature carries exactly one `kind:*` label, which says what kind of change
it is, and a Task and a Bug carry none. The label shows on the project board, so
the mix of open Features reads without opening any.

| Label              | Test | Examples |
| ------------------ | ---- | -------- |
| `kind:capability`  | A User can do something they could not do before, in any form. | #252, #238, #239 |
| `kind:improvement` | Something a User could already do now covers more cases, performance included. | #364, #385, #53 |
| `kind:polish`      | The same thing is done, only easier or clearer. | #334, #359, #314 |
| `kind:infra`       | Build, CI/CD, deployment, hosting, observability. | #371, #345, #51 |
| `kind:agent`       | How agents work on this repository: rules, Skills, Harnesses, evals. | #81, #108, #118, #390 |

The kind is applied when a Feature is opened, and when its spec is published if
it has none yet; an existing kind is left alone. A Feature that fits more than
one kind gets the closest without asking, an exception to "If unsure, ask" in
`AGENTS.md`, and the owner corrects it if they disagree.

A kind is a reference for reading the board, and nothing is routed by it. It
never changes how an issue is worked: milestone, specs, base branch and review
follow from the rules below alone, so a `kind:infra` or `kind:agent` Feature that
states a criterion a spec can state has a milestone like any other.

## Status

`Backlog -> Ready -> In Progress -> In Review -> Done`, the project's `Status`
field.

| Status      | Set by | When |
| ----------- | ------ | ---- |
| Backlog     | the project, on add | an issue is opened |
| Ready       | refinement | a Task is specified well enough to build without asking; a Feature once its Tasks exist |
| In Progress | the `implement-issue` Skill | a Task is claimed; a Feature when its first Task is |
| In Review   | the `implement-issue` Skill | a Task's pull request is open; a Feature's integration pull request is open |
| Done        | the project, on close | the issue closes |

An issue closes when the pull request carrying `Closes #<n>` merges. GitHub does
that for a pull request into `main` alone; for one into `milestone/**`,
`.github/workflows/close-milestone-issues.yml` does it.

## Refinement

Refinement is worked with the owner, in order: `grill-with-docs #<feature>`,
then `to-spec #<feature>`, then `to-tickets #<feature>`. Those Skills, and
`code-review` and `pr`, come from the `mattpocock-skills` set, which is not vendored
here; `docs/agents/harnesses.md` names how each harness installs it, and how a
Skill is invoked there. They are typed by hand: a Skill cannot reach them. Where they publish, they publish as follows.

**Publishing a spec** rewrites the Feature's body when the Feature exists, and
otherwise opens one labelled `type:feature`. Either way it applies the Feature's
kind when it has none ("Kind"). The body adds a section to the skill's template:

```markdown
## Milestone branch

`milestone/<name>`
```

For a Feature whose every criterion the app already meets, the section reads
`None: the app already meets every criterion.` instead. For a Feature with no
specs it reads `None: no criterion a spec can state.`

**Publishing tickets** opens each Task labelled `type:task`, adds it as a
sub-issue of the Feature, records every blocking edge as a native dependency,
and sets its Status to Ready, unless it already has a Status past Backlog. The
Status replaces the `ready-for-agent` label. Then the Feature's Status goes to
Ready on the same condition.

`node tools/publish-tasks.ts <manifest.json>` does all of it, and is how
tickets are published: a loop written by hand in the shell has given Tasks each
other's titles and bodies. The manifest names the Feature and lists its Tasks
in dependency order, each with a title, a body file relative to the manifest,
an optional assignee, and its blockers, each the title of a Task listed before
it or the number of an existing issue:

```json
{
  "feature": 736,
  "tasks": [
    { "title": "Specs for entry density", "body": "specs.md" },
    { "title": "UAT of entry density", "body": "uat.md", "blockedBy": ["Specs for entry density"], "assignee": "kinchi22" }
  ]
}
```

A Task already under the Feature by that title is kept, not opened again, so a
run that stopped part-way is finished by running it again. A rerun sets a Task
or the Feature to Ready only while its Status is Backlog or it is not on the
board, and leaves any other Status alone. It reads the Feature back at the
end and fails naming any sub-issue or blocking edge it does not find.

Every Feature gets these Tasks beside its vertical slices:

- **Specs for `<feature>`**, first, and only one. The Playwright specs under
  `e2e/` that state every criterion of the Feature a spec can state, in one pull
  request onto the milestone that touches nothing else (ADR-0002), so the
  requirements are reviewed once. Those of a criterion the app does not yet meet
  fail; those of one it already meets are green on arrival. The Driver reviews
  it against the Feature, and it is not a Spec correction (ADR-0038). It blocks every other Task. A Feature whose every criterion the
  app already meets ships its specs differently: see "A Feature the app already
  meets". A criterion no spec can state, such as a gate's, is met by a Task and
  checked by that gate.
- **Migration for `<change>`**, when the schema changes. The schema and its
  generated SQL, in a pull request onto the milestone that touches no
  behaviour, which the owner reviews as code owner of `packages/db/drizzle/`
  (ADR-0024). It is blocked by the specs Task and blocks the Tasks that use the
  new schema. SQL that `db:generate` cannot write, such as a seed or a
  backfill, follows the generated statements under a comment opening
  `-- Hand-written:` that says why, as in `0002_entries_user_not_null.sql`.

Every other Task stays out of `e2e/` and `packages/db/drizzle/`, except the
regeneration Task below, which rewrites the Migration Task's SQL.

**Regenerating a migration.** Two milestones may each carry a migration, and
Drizzle's journal is linear. When one of them reaches `main`, every other whose
migration was generated from the older journal is regenerated before its
integration pull request:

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
3. It is recorded as blocking every other open Task of the Feature, so it merges
   before any other pull request onto the milestone. Between the sync and that
   merge, `packages/db/src/schema.ts` is ahead of `packages/db/drizzle/`, and
   `pnpm db:drift` fails `Gates` on every other pull request into the milestone.
   Being an open Task, it also holds the integration pull request back.

## Features with no milestone

A Feature has no milestone branch in two cases, each stated below. The Base
branch table names where their pull requests go.

### A Feature with no specs

Tooling, deployment and documentation are tracked as Features and Tasks like
anything else, and they state no acceptance criterion, so there is nothing to
write as specs. Such a Feature has no milestone branch and no specs Task: each
of its Tasks goes to `main` in a pull request of its own, which the owner
approves, and the last of them carries `Closes #<feature>` as well.

### A Feature the app already meets

A Feature whose every criterion the app already meets, stated as specs so
nothing breaks it silently, has no milestone branch: there is no behaviour to
build against a failing spec. A Feature that also states a criterion the app
does not yet meet has a milestone, and its specs Task carries both sorts. It gets its specs Task alone, whose pull request touches `e2e/`
only, goes to `main`, is approved by the owner like every pull request into `main`, and carries
`Closes #<feature>` as well.

## Base branch

| Task                  | Pull request into |
| --------------------- | ----------------- |
| Specs of a Feature the app already meets | `main` |
| Specs of any other Feature | `milestone/<name>`, which this Task creates from `main` when it does not exist |
| Migration             | `milestone/<name>` |
| Regenerate a migration | `milestone/<name>` |
| Any other Feature Task | `milestone/<name>` |
| A Task of a Feature with no specs | `main` |
| Bug                   | `main` |
| Spec or fix of a Bug with a failing spec | `milestone/<name>` |

A pull request is squashed, and its body carries `Closes #<task>`.

A spec that turns out to be wrong is corrected in its own pull request onto the
milestone, which is a Spec correction: the owner approves it, and the `Spec
correction` check holds it until they do. The Specs Task is never one.

### A Bug with a failing spec

A Bug whose spec fails until its fix lands cannot reach `main` in two pull
requests: the spec's would merge red past `E2E build`, and one carrying both
fails `Spec isolation`. Such a Bug gets `milestone/<name>`, created from
`main`. Its spec and its fix each merge onto it, the spec reviewed by the Driver
and the fix unattended, and each carries `Refs #<bug>`, since
`Closes` would close the Bug on the milestone. The `milestone/<name> -> main`
pull request carries `Closes #<bug>`, and the owner approves it.

## Operations

`gh` infers the repository inside a clone. Every board read and write goes
through `tools/board.ts`, which hands `gh` the token in `BOARD_TOKEN` and holds
the project, field and option ids. Nothing else runs a `gh project` command,
queries `projectV2` or requests `projectItems`.

```bash
# Read an issue
gh issue view <n> --comments --json number,title,body,labels,state,assignees

# Read its Status, or "not on the board"
node tools/board.ts status <n>

# Open one; the project adds it as Backlog
gh issue create --label type:task --title "..." --body "..."

# Open a Feature, with its kind
gh issue create --label type:feature --label kind:<kind> --title "..." --body "..."

# Set a Status by name (Backlog, Ready, In Progress, In Review, Done); adds the issue to the board when missing
node tools/board.ts set <n> "In Progress"

# The database id, which the two endpoints below take instead of the number
gh api repos/{owner}/{repo}/issues/<n> --jq .id

# Sub-issues
gh api -X POST repos/{owner}/{repo}/issues/<feature>/sub_issues -F sub_issue_id=<task-db-id>
gh api repos/{owner}/{repo}/issues/<feature>/sub_issues

# Blocking: <task> is blocked by <blocker>
gh api -X POST repos/{owner}/{repo}/issues/<task>/dependencies/blocked_by -F issue_id=<blocker-db-id>
gh api repos/{owner}/{repo}/issues/<task>/dependencies/blocked_by

# Claim
gh issue edit <n> --add-assignee @me
```

The **frontier** of a Feature is its sub-issues that are open, in Ready, with no
assignee and no open blocker.
