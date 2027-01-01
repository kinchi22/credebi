# Working agreement

The rules for working in this repository, and the only file they live in. Every
harness reads this one -- directly, or through a file of its own whose whole
content points here. So a rule changes here or nowhere, and it can never be true
in one harness and false in another.

This file is self-contained prose, and it names no harness's tools or
directories. Where a rule below says Skill, Driver, Implementer, Subagent or
Agent worktree, `docs/agents/harnesses.md` defines the word and maps it to the
mechanism your harness gives you. Among the rules, that file is the only one
allowed to name a Harness directory.

The Skills this workflow depends on come from outside this repository and are
not vendored into it. `README.md`, under `## Agent harnesses`, names them and
the install route for each harness -- which is why it names harness directories
too, being written for a person setting a clone up rather than for an agent
following a rule.

Before changing anything structural, read the sections of
`docs/ARCHITECTURE.md` that the change touches. Before changing anything
visual, read the sections of `docs/DESIGN.md` that it touches. List a
document's sections with `grep -n '^#' <file>`, then read the ones you need.
Look up a term in `docs/GLOSSARY.md`, or for a deployment or operations term in
`docs/DEPLOYMENT.md`, with `grep`; do not read the whole table.
Before writing or reviewing copy, in any Language, read `docs/LOCALIZATION.md`.

## Non-negotiable

- **If unsure, ask.** Any design decision not already fixed in
  `docs/ARCHITECTURE.md`, or in an `Accepted` ADR under `docs/adr/`, requires
  stopping and asking, not inventing. A `Deferred` ADR is neither: the decision
  is taken and deliberately not built. Read it before designing anything in that
  area, and stop and ask before building it -- being decided does not authorise
  the work.
- **No new npm dependencies** without proposing them first, with a reason.
- **Search before writing.** Duplicate reimplementation is the most common
  failure mode in this repo.
- **Introduce an interface only when there are two or more implementations.**
  No speculative abstraction.
- **Code carries no comments.** `repo/no-comments` allows only an
  `eslint-disable` family directive or `@ts-expect-error`, each with
  `-- <reason>`. A reason worth keeping goes into a test, a name, its ADR or
  `docs/ARCHITECTURE.md` -- never a new document. Test names and messages
  describe behaviour and never carry history or issue numbers. ADR-0025.
- **Tests assert behaviour, not mocks.** A test that only checks a spy was
  called will be rejected by the mutation threshold, and the fixture in
  `fixtures/mutation/` shows exactly that failure.
- **Repositories are integration-tested against a real Postgres**, not mocked.
  Name the file `*.integration.test.ts` and put it beside the adapter. It runs
  under `pnpm test:integration`, which starts the container; `pnpm test:unit`
  excludes it and must stay runnable without Docker.
- **Nothing reaches `main` without an approval.** Every PR into `main` needs one,
  so you cannot merge there alone, whatever the change is. A milestone branch is
  the only place work proceeds unattended.
- **One milestone branch per Feature with a criterion the app does not yet
  meet.** A Feature states one or more acceptance criteria. `milestone/<name>`,
  branched from `main`. The specs of every criterion the Feature states land on
  it first, in one pull request, reviewed by the Driver against the Feature
  (ADR-0038); a schema change lands next, its migration in a pull
  request of its own, reviewed by the owner as code owner (ADR-0024); feature
  branches then target the milestone and merge with no review; the milestone
  goes to `main` once every spec is green. Feature flags are for anything
  incomplete that reaches `main`, not for work in progress on a milestone.
- **A PR touches `e2e/` or everything else, never both.** The specs are the
  requirements, and they land before the behaviour. Changing a spec beside the
  code it judges is how a failing requirement gets made to pass, so the
  `Spec isolation` job fails it. The exception is a milestone meeting `main`,
  which carries both halves. A spec that is wrong is corrected in its own PR:
  onto the milestone in progress, or onto `main` for a spec of behaviour the app
  already has. See
  ADR-0002.
- **Review in a fresh session**, separate from the one that wrote the code,
  against the original acceptance criteria.
- **Use a Scenario for exploratory and UI checks**, not books typed in by hand:
  `pnpm db:seed`, described in `docs/DEPLOYMENT.md` under `## Seeding`. When
  reporting what you saw, record its Scenario, version, seed, reference date and
  Language. A feature that brings a new corner case adds a Case to the Edge Cases
  Scenario, with the expected result a use case gives, and raises its version.

## Work tracking

The work lives in GitHub Issues and the project board, not in a session. Read
`docs/agents/issue-tracker.md` before opening, refining or implementing an
issue; the `implement-issue` Skill builds a Task, or a whole Feature.

The domain glossary is `docs/GLOSSARY.md`. A term resolved while designing,
refinement with the `grill-with-docs` Skill included, goes into its table. Three
kinds of word live elsewhere: how this repository is worked on, in
`docs/agents/harnesses.md`; how the product looks, under `## Terms` in
`docs/DESIGN.md`; and deployment and operations, under `## Terms` in
`docs/DEPLOYMENT.md`. Each term is defined in exactly one of the four.

## Where code goes

Feature-first. A new feature named `x` looks like:

```
packages/contracts/src/x.ts
packages/core/src/x/domain/        pure functions, entities
packages/core/src/x/ports/         interfaces
packages/core/src/x/application/   use cases
packages/core/src/x/adapters/      port implementations
packages/core/src/x/index.ts       feature public surface
packages/db/src/schema.ts          tables + migration
apps/web/server/routers/x.ts       parse input -> invoke use case -> map response
apps/web/server/container.ts       wiring (composition root)
apps/web/app/(app)/x/page.tsx      composition only
apps/web/app/(app)/x/actions.ts    Server Actions: parse, invoke, revalidate
apps/web/messages/en.ts            copy, grouped by the UI that renders it (ADR-0007)
apps/web/app/fonts/                font files and their licences
apps/web/app/images/               Illustration files
```

`apps/web/app/fonts/` and `apps/web/app/images/` are each one directory for the
whole app, not one per feature.
The metadata files and the route handlers that serve icons follow "Metadata
files" in `docs/ARCHITECTURE.md`.
Add the feature to the `exports` field of `packages/core/package.json`. Do not
create directories outside this shape, and never create `lib/`, `utils/`,
`helpers/`, or `common/`.

`packages/core/src/health/` is the reference implementation. Copy its shape.
Do not delete it.

Amounts of money and entity ids already have types. Use them, do not re-invent
them:

- `Money` and `moneySchema` in `packages/contracts/src/money.ts`; every
  operation on an amount comes from `@repo/core/money` and returns a `Result`.
- `uuidV7Schema` in `packages/contracts/src/id.ts`. Each entity brands its own
  id beside its own schema. Generating an id is an effect: a use case takes a
  generator in its dependencies the way `createGetHealth` takes `now`, and
  `apps/web/server/container.ts` supplies it. A lint rule stops `uuid` being
  imported into `domain`, `application`, or `ports`.

## Before opening a PR

```bash
pnpm gates
```

An Implementer runs `pnpm gates:local` instead, which is the same list without
the full mutation run and `verify:gates:mutation`. In CI, `Mutation testing`
runs the full mutation run and `Gate liveness fixtures` runs
`verify:gates:mutation`. The pull request body says that the full mutation run
is left to CI's `Mutation testing`. A Markdown-only pull request is the
exception; the term in `docs/agents/harnesses.md` says what stands as
evidence.

If a gate fails in a way that looks wrong, the gate is probably right. Do not
weaken a rule to make a change pass without saying so explicitly in the PR.

Write every pull request body with the `pr` Skill, opening or rewriting it.
Its three sections -- Summary, Evidence, Merge Danger -- are always there, in
that order, and nothing replaces one of them. Anything else the pull request
should record, required or not -- the gates, a mutation score, review
follow-ups, notes, `Closes #<n>` -- goes in sections of its own after Merge
Danger, as many as it needs. Where a Harness can refuse the command that writes
a body before the Skill has run, it does; `docs/agents/harnesses.md` says
where.

## Things that will bite you

- Element patterns in `packages/config/eslint/boundaries.mjs` match **folders**.
  A pattern ending in `/**/*` matches nothing and silently disables that rule.
- A glob skips a dot folder, so `apps/web/app/.well-known/` is named on its own
  in `apps/web/tsconfig.json` and in `boundaries.mjs`. A new dot folder needs
  the same, or its files escape type-aware lint and the boundaries.
- `include` and `exclude` in an extended tsconfig resolve relative to the file
  that declares them, so they live in each package, never in the shared preset.
- TypeScript is pinned to `~6.0.x`. Raising it past 6.1 silently disables every
  type-aware lint rule, because `typescript-eslint@8` does not support it.
- `pnpm add <pkg>@latest` will fail for a release under 7 days old. That is
  `minimumReleaseAge` doing its job. Use a range, not an exact pin.
- Build-script approvals live in `allowBuilds` in `pnpm-workspace.yaml`, keyed
  `name@version`, and a new dependency with a postinstall script fails the
  install until it has an entry. `onlyBuiltDependencies` and
  `ignoredBuiltDependencies` are the pnpm 10 names for it and pnpm 11 reads
  neither. Adding an entry locally proves nothing on its own: an existing
  `node_modules` already records the answers in `.modules.yaml`, so only a cold
  install asks, and the refusal lands in CI.
