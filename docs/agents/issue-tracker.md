# Issue tracker: GitHub Issues and Project #2

The work is tracked in this repository's GitHub Issues and on the project
[Double-Entry Bookkeeping Roadmap](https://github.com/users/kinchi22/projects/2).
They are the durable state: requirements, decisions and progress are written
there, so a session with no memory of an earlier one can pick the work up. Work
found along the way that is not the current Task becomes an issue of its own.
Everything written there -- titles, bodies, comments -- is in English, whatever
language the session is held in.

## Work items

| Item    | Issue Type | What it is |
| ------- | ---------- | ---------- |
| Feature | Feature    | One or more acceptance criteria. Its body is the spec. It gets one milestone branch (`docs/ARCHITECTURE.md`, "How a criterion ships"), and the `milestone/<name> -> main` pull request closes it, except as "Features with no milestone" says. |
| Task    | Task       | A sub-issue of a Feature, sized to one session: one Task, one branch, one pull request. A Task that needs more than one session is split before it starts. |
| Bug     | Bug        | A defect. Worked like a Task, and with no Feature above it, its pull request goes to `main`, except as "A Bug with a failing spec" says. |

The type is the issue's GitHub Issue Type. A Feature's progress is its sub-issues' completion.

## Kind

Every Feature carries exactly one value of the `Kind` Issue Field, which says
what kind of change it is, and a Task and a Bug carry none. It shows on the
project board, so the mix of open Features reads without opening any.

| Kind          | Test | Examples |
| ------------- | ---- | -------- |
| `Capability`  | A User can do something they could not do before, in any form. | #252, #238, #239 |
| `Improvement` | Something a User could already do now covers more cases, performance included. | #364, #385, #53 |
| `Polish`      | The same thing is done, only easier or clearer. | #334, #359, #314 |
| `Infra`       | Build, CI/CD, deployment, hosting, observability. | #371, #345, #51 |
| `Agent`       | How agents work on this repository: rules, Skills, Harnesses, evals. | #81, #108, #118, #390 |

The kind is set when a Feature is opened, and when its spec is published if
it has none yet; an existing kind is left alone. A Feature that fits more than
one kind gets the closest without asking, an exception to "If unsure, ask" in
`AGENTS.md`, and the owner corrects it if they disagree.

A kind is a reference for reading the board, and nothing is routed by it. It
never changes how an issue is worked: milestone, specs, base branch and review
follow from the rules below alone, so an `Infra` or `Agent` Feature that
states a criterion a spec can state has a milestone like any other.

## Priority

A Feature and a Bug carry at most one value of the `Priority` Issue Field, and
a Task carries none. Unset means not yet triaged.

| Priority | Meaning |
| -------- | ------- |
| `P0`     | Blocks public release, data safety or user isolation, or is work in progress. |
| `P1`     | Next after every P0. |
| `P2`     | When there is room. |
| `P3`     | Parked. Its body states what would start it. |

An agent sets it when it opens a Feature or a Bug, a follow-up or a bug found
while working included. `to-spec` re-evaluates it every time it runs, and
changes it when the situation has changed. The agent sets the value it
proposes, unless the owner names another, without asking, an exception to "If
unsure, ask" in `AGENTS.md`, and the owner corrects it if they disagree. Each set or change
gets a one-line comment on the issue giving the reason, so the owner and a
later session can see why and correct it.

## Field descriptions

The descriptions the account gives the `Kind` and `Priority` fields and their
options are generic, because the account holds other repositories. This file alone
holds what each value means here. A change to a meaning that a description also
states changes both.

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

Setting Ready through `tools/tracker.ts` reads the issue's Issue Type first, and
refuses an issue with none, or one the tool does not know. A
Feature needs its Kind and Priority, a Bug its Priority, and a Task
nothing. When a field is unset the tool names the issue and every missing field,
and sets nothing. Other Status values are not checked. A card moved by hand on
the board is not checked either.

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
otherwise opens one with the Feature Issue Type. Either way it sets the Feature's
kind when it has none ("Kind"), and sets its Priority, or re-evaluates it and
changes it when the situation has changed ("Priority"), with the one-line
reason comment. The body adds a section to the skill's template:

```markdown
## Milestone branch

`milestone/<name>`
```

For a Feature whose every criterion the app already meets, the section reads
`None: the app already meets every criterion.` instead. For a Feature with no
specs it reads `None: no criterion a spec can state.`

A copy table in an issue is the copy to build, not a criterion, unless it is
marked as one: review and UAT judge whether the built copy matches it. Wording
that was not agreed in refinement never becomes a criterion. When a spec may pin
wording is `docs/ARCHITECTURE.md`, "Writing a spec".

**Publishing tickets** opens each Task, sets its Issue Type to Task, adds it as a
sub-issue of the Feature, records every blocking edge as a native dependency,
and sets its Status to Ready, unless it already has a Status past Backlog. The
Status replaces the `ready-for-agent` label. Then the Feature's Status goes to
Ready on the same condition, which needs the Kind and Priority that publishing
the spec set (see "Status").

`node tools/publish-tasks.ts <manifest.json>` does all of it, and is
how tickets are published: a loop written by hand in the shell has given Tasks
each other's titles and bodies. The manifest names the Feature and lists its Tasks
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
board, and leaves any other Status alone. When the Feature's Ready is refused
for a missing field, it fails after its Tasks are published, naming the fields,
before it reads anything back; once they are set, a rerun keeps those Tasks and
sets the Feature Ready. The run that finishes reads the Feature back at the end
and fails naming any sub-issue or blocking edge it does not find.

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
  new schema. Hand-written SQL goes where it has to run: a backfill before
  the `SET NOT NULL` that depends on it, as in
  `0017_entry_lines_user_required.sql`, and after the generated statements only when nothing constrains its order, as
  in `0005_accounts.sql`. A generated statement that needs changing is edited in
  place, as in `0018_entry_templates.sql` on `milestone/entry-templates`, never followed by a `DROP` and `ADD`.
  Generated statements that must run in another order are reordered, as in
  `0016_cross_user_composite_foreign_keys.sql`. A comment opening
  `-- Hand-written:` stands directly above its statement, gives the reason and
  names what differs from the generated SQL, such as the column list on
  `SET NULL` or a changed order, so a regeneration can repeat the edit. A constraint
  `schema.ts` cannot express is also restated in
  `packages/db/src/hand-written-constraints.sql`, or `pnpm db:constraints`
  fails.

Every other Task stays out of `e2e/` and `packages/db/drizzle/`, with two
exceptions. The regeneration Task in `docs/agents/migration-regeneration.md`
rewrites the Migration Task's SQL. A Task that corrects the specs of behaviour
the app already has touches `e2e/`, in a pull request of its own into `main`.

**Regenerating a migration.** When a milestone carrying a migration reaches
`main` while another open milestone also carries one, read
`docs/agents/migration-regeneration.md`.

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
| A Task correcting the specs of behaviour the app already has | `main` |
| Any other Feature Task | `milestone/<name>` |
| A Task of a Feature with no specs | `main` |
| Bug                   | `main` |
| Spec or fix of a Bug with a failing spec | `milestone/<name>` |

A pull request is squashed, and its body carries `Closes #<task>`.

A spec that turns out to be wrong is corrected in its own pull request. On a
milestone in progress it goes onto the milestone, which is a Spec correction:
the owner approves it, and the `Spec correction` check holds it until they do.
The Specs Task is never one. A spec of behaviour the app already has is
corrected in a pull request into `main`.

### A Bug with a failing spec

A Bug whose spec fails until its fix lands cannot reach `main` in two pull
requests: the spec's would merge red past `E2E build`, and one carrying both
fails `Spec isolation`. Such a Bug gets `milestone/<name>`, created from
`main`. Its spec and its fix each merge onto it, the spec reviewed by the Driver
and the fix unattended, and each carries `Refs #<bug>`, since
`Closes` would close the Bug on the milestone. The `milestone/<name> -> main`
pull request carries `Closes #<bug>`, and the owner approves it.

## Operations

`gh` infers the repository inside a clone. Every read and write of the board, and of an
issue's Issue Type and its `Kind` and `Priority` fields, goes through `tools/tracker.ts`. Board calls
get the token in `BOARD_TOKEN`; Issue Type and Issue Field calls keep the
environment's own authentication, which the agent's GitHub App token can read
and write. The tool holds the project, field, type and option ids. Nothing but
the tracker tool runs a `gh project` command, queries `projectV2`, requests
`projectItems`, or reads or writes an `issueType` or an `issueField`.

```bash
# Read an issue
gh issue view <n> --comments --json number,title,body,labels,state,assignees

# Read its Status, or "not on the board"
node tools/tracker.ts status <n>

# Read its Issue Type, Kind and Priority, each "not set" when unset
node tools/tracker.ts show <n>

# Set its Issue Type (Feature, Task, Bug) or a Feature's Kind (Agent, Capability,
# Improvement, Infra, Polish); anything else is refused
node tools/tracker.ts set-type <n> <Feature | Task | Bug>
node tools/tracker.ts set-kind <n> <Agent | Capability | Improvement | Infra | Polish>

# Set a Feature's or Bug's Priority (P0, P1, P2, P3); anything else is refused.
# Then comment the reason in one line
node tools/tracker.ts set-priority <n> <P0 | P1 | P2 | P3>
gh issue comment <n> --body "Priority P1: <reason>"

# Open one, then set its Type, its Priority if it is a Feature or a Bug, and its
# Kind if it is a Feature, with the commands above; the project adds it as
# Backlog, and the command prints the URL, whose last segment is <n>
gh issue create --title "..." --body "..."

# Set a Status by name (Backlog, Ready, In Progress, In Review, Done); adds the issue to the
# board when missing. Ready is refused while a field its Issue Type needs is unset
node tools/tracker.ts set <n> "In Progress"

# The database id, which the two endpoints below take instead of the number
gh api repos/{owner}/{repo}/issues/<n> --jq .id

# Sub-issues
gh api -X POST repos/{owner}/{repo}/issues/<feature>/sub_issues -F sub_issue_id=<task-db-id>
gh api repos/{owner}/{repo}/issues/<feature>/sub_issues

# Blocking: <task> is blocked by <blocker>
gh api -X POST repos/{owner}/{repo}/issues/<task>/dependencies/blocked_by -F issue_id=<blocker-db-id>
gh api repos/{owner}/{repo}/issues/<task>/dependencies/blocked_by
```

The **frontier** of a Feature is its sub-issues that are open, in Ready, with no
assignee, since an assignee reserves a Task for that person, and no open
blocker.
