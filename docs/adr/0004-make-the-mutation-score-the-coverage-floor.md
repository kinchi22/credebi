# ADR-0004: Make the mutation score the coverage floor

**Status:** Accepted
**Date:** 2026-09-13
**Amended:** 2026-09-24, PR #116
**Amended:** 2026-10-16, PR #481, which widens the decision to
`apps/web/components`; amended rather than superseded by the owner's choice
**Amended:** 2026-10-17, PR #483, which excludes request shells under
`apps/web/server`; amended rather than superseded by the owner's choice
**Amended:** 2026-12-19, PR #1498, which gives the reason `container.ts` stays excluded
once a test of its wiring exists; amended rather than superseded by the owner's choice
**Amended:** 2026-12-20, PR #1564, which lists `packages/seeder` among what stays
outside; amended rather than superseded by the owner's choice
**Amended:** 2026-12-20, PR #1572, which lists all three request shells and what
a spec judges of each; amended rather than superseded by the owner's choice
**Amended:** 2026-12-22, PR #1694, which names the specs that judge the redirect in
`readOfRequest`; amended rather than superseded by the owner's choice
**Amended:** 2026-12-28, PR #1999, which says where the floor is judged once CI
mutates the surface in shards; amended rather than superseded by the owner's choice
**Amended:** 2026-12-29, PR #2046, which records that the `milestone`
ruleset was found without code owner review and has it again; amended rather than superseded
by the owner's choice
**Amended:** 2026-12-29, PR #2052, which says what else `fixtures/mutation/` proves;
amended rather than superseded by the owner's choice

## Problem

There was no coverage gate in this repository, and the mutation gate was not one
either: `mutate` was `packages/core/src/*/domain/**`, which is what the bootstrap
brief asked for ("Stryker (domain layer only)"). Measured on `2c63ee5`: `Found 2
of 424 file(s) to be mutated`, 53 mutants, score 96.23.

Two files were measured. Everything else could have had no test at all and every
gate would still have been green:

- `packages/core/src/health/application/get-health.ts` -- the only use case.
- `packages/contracts/src/health.ts` -- unit tested since ADR-0003 and unmeasured,
  which that ADR recorded and left for this one to decide.
- `apps/web/server/domain-error.ts` -- the whole HTTP mapping, with no test.

The reason contracts was outside is recorded in the brief rather than in a
decision: the package held zod schemas and types, so there was no behaviour to
measure. ADR-0003 ended that by moving `toHealthStatus` into it, on the grounds
that what `checkedAt` has to be is a property of the contract. Once a package
holds behaviour, the premise of the exclusion is gone.

`test:unit` collects `{packages,apps}/**/*.test.ts` since ADR-0003, and no test
lived under `apps/` at all, so the `apps` half of that glob was exercised by
nothing.

## Decision

The mutation score is the coverage floor, and widening `mutate` is how a file is
required to be tested. A file nobody tests scores 0, and 0 on any file large
enough to matter takes the total under the break threshold of 90. There is no
line-coverage tool and no `@vitest/coverage-v8`.

`mutate` states a surface in patterns, not a list of files:

```
packages/core/src/*/{domain,application}/**/*.ts
packages/contracts/src/**/*.ts
apps/web/server/**/*.ts
packages/ui/src/**/*.ts
apps/web/components/**/*.ts
!apps/web/server/{container,context,trpc,root-router}.ts
!apps/web/server/routers/**
!apps/web/server/**/*-request.ts
!apps/web/components/**/use-*.ts
!apps/web/components/**/*-classes.ts
!**/*.test.ts
```

A new feature's `domain/` and `application/`, a new file in `contracts`, a
testable new file under `apps/web/server`, and a new `.ts` module in
`packages/ui/src` or `apps/web/components` are therefore measured the moment
they exist, with no edit to the config. `.tsx` stays outside in both
directories: the unit environment is `node`, with no DOM. A glob that has to
be widened by hand is a glob that silently stops covering things, which is the
failure ADR-0003 exists about.

`packages/contracts` joins whole, not file by file. Cherry-picking `health.ts`
would leave the same silent gap for the next contract that carries behaviour.

Every exclusion is a file no unit test can usefully run, rather than a file whose
tests are missing, and each is one of four kinds:

- A file no unit test can import without a mock. Each reaches
  `apps/web/server/container.ts`, which imports `server-only`, whose `exports`
  resolve outside the `react-server` condition to a module whose entire body is
  a `throw`. Amended 2026-12-19: `container.ts` itself stays excluded because
  it opens real connections and builds every use case, so a mutant in it is
  judged by the specs, not by a unit test; a wiring test that mocks
  `server-only` and asserts the behaviour of the real wiring, such as
  `apps/web/server/container.test.ts`, is allowed (ADR-0003) and is not measured.
- A hook shell, `use-*.ts` under `apps/web/components`, whose whole body runs
  inside a React render. A hook in a `.ts` module of `apps/web/components`
  lives in a `use-*.ts` module holding no logic a `node` unit test could run;
  such logic moves to a measured module, as the scrim press lives in
  `scrim-press.ts` and the local day in `local-day.ts`. What is left is glue
  that the E2E suite judges. A hook local to a `.tsx` component is outside the
  rule, as `.tsx` is outside the surface.
- A class-string module, `*-classes.ts` under `apps/web/components`, whose
  only content is Tailwind classes. A test of it would restate the strings.
- A request shell, `*-request.ts` under `apps/web/server`, every export of
  which reads `next/headers` or calls `next-intl/server`. Under `node`,
  `next-intl/server` outside `react-server` resolves to stubs that throw,
  `getRequestConfig` included, and `cookies()` and `headers()` throw outside a
  request. The shell's logic lives in a measured module it calls, as
  `i18n-request.ts` resolves its config through `configForRequest` in
  `request-config.ts`, which takes the request's sources as a plain function.

The last three kinds are named by a pattern, never by a file. The hook shell
and the class-string module are scoped to `apps/web/components`:
`packages/ui/src/type-classes.ts` derives its classes from the tokens, has a
test, and stays measured. The request shell is scoped to `apps/web/server`.

So the answer to a broken threshold is a test. Adding a name to that list is
not available as a quiet answer: the config is an owned path in
`.github/CODEOWNERS`, so a pull request that edits it pulls the owner in as
reviewer, on a milestone branch too, where nothing else does.

What enforces that is the rulesets rather than `CODEOWNERS` on its own, which only
requests a reviewer: both set `require_code_owner_review` -- `main` alongside one
required approval, `milestone/**` alongside none. That is a repository setting, like
the required checks, so nothing in this repository tests it: on 2026-12-28 the
`milestone` ruleset was found with no pull-request rule at all, and until it was
put back on 2026-12-29 only the Driver's stop held an owned path there (#2008).

Ownership is cheap because the surface is patterns. A milestone that adds a
feature adds `core/src/x/{domain,application}` (matched), `contracts/src/x.ts`
(matched), `server/routers/x.ts` (already excluded by directory) and pages under
`app/**` (outside), and needs no edit here at all.

The config moves from `stryker.config.json` to `stryker.config.mjs`, because an
exclusion list whose entries are claims about `server-only` needs to carry that
reason beside it and JSON cannot hold a comment. It is `stryker.config.ts` now,
and carries no comment (ADR-0025). Nothing referenced the file by name;
`pnpm test:mutation` passes the path explicitly rather than relying on
discovery.

`apps/web/server/domain-error.test.ts` is the first unit test under `apps/`, so
it is also what proves ADR-0003's widened include reaches there. `apps/web`
declares `vitest` as a devDependency, the way `packages/contracts` and
`packages/core` already do: three lines in the lockfile and no new package in the
store.

Measured on this branch: 11 files mutated, 86 mutants, score **97.67**, against
two files, 53 mutants and 96.23. Stryker's `Found N of M` line is quoted above for
the baseline and not here, because `M` counts whatever sits in the working tree and
moves on its own.

Widening to `apps/web/components`, measured on `7675e2c` with the hook shells
renamed: 13 files and 389 mutants join, every one killed, and the whole surface
measures 89 files, 2,889 mutants and **98.20**. The surface before the widening,
76 files, 2,500 mutants and 97.92, is derived from that run minus the components
files, not measured separately. Before the hooks were split out and the untested
modules given tests, the directory's `.ts` files scored 61.46 over 615 mutants,
most of the zero being hook glue and class strings.

Excluding the request shell, measured on `2e5aca8` with the shell's logic
moved to `request-config.ts`: `i18n-request.ts` scored 15.79 over 19 mutants
before, its 16 unkilled all in what is now the shell, and `request-config.ts`
scores 100 over 7. The whole surface measures 89 files, 2,877 mutants and
**98.75**.

One fact about the runner that shapes where a test has to live: Stryker sandboxes
the repository and symlinks `node_modules`, so a workspace import of
`@repo/contracts` resolves to the original, unmutated package. A mutant in
`packages/contracts/src` is therefore killable only from a test inside that
package, importing by relative path. Tests in `core` that exercise contracts code
prove nothing about it here, which is the correct shape anyway -- a package's own
tests are what measure it -- but it is why `result.ts` and `errors.ts` scored 0
while being executed by every other suite in the repository.

Amended 2026-12-28: CI mutates the surface in shards, so no one Stryker run
sees it whole. Each shard runs with the break threshold off, and the
`Mutation testing` job judges the floor on the merged report of every shard, with
the break threshold read from `stryker.config.ts` and counted as Stryker counts:
killed and timeout over killed, timeout, survived and no coverage. A shard below
the threshold on its own fails nothing. The job fails when a shard did not
succeed, a shard's report is missing or unreadable, a file was given to no shard
or to two, or a report holds a file its shard was not given, so an unmeasured
file never reads as tested. A file with no mutant is absent from a report and is
not an error. `pnpm test:mutation` stays one unsplit run with Stryker's own break
threshold.

The code that judges the floor, `tools/mutation-shards.ts`,
`tools/mutation-run.ts` and the counting in `tools/change-score.ts`, is not an
owned path, so a pull request into a milestone can change it without the owner's
review. The owner accepts this. The threshold stays in `stryker.config.ts`, which
is owned.

## Consequences

These are permanently outside every automated coverage gate, covered by the
E2E suite except where an item says otherwise and, for `container.ts` alone, by
the wiring test that ADR-0003 allows,
which pins one behaviour and measures nothing. Stated plainly, because this is
the gap that the widening does not close:

- `apps/web/server/routers/**`
- `apps/web/server/container.ts` (with `container.test.ts` pinning its Operational events wiring), `context.ts`, `trpc.ts`, `root-router.ts`
- `apps/web/app/**`, including Server Actions, which reach the composition root
  the same way
- the `.tsx` components of `packages/ui` and `apps/web/components`, which are
  presentational; their `.ts` modules are measured
- the hook shells and class-string modules of `apps/web/components`
- the request shells of `apps/web/server`:
  - `i18n-request.ts`, whose `Accept-Language` read `e2e/language.spec.ts`
    judges and whose prerendered app copy `e2e/brand.spec.ts` judges through the
    manifest's name
  - `section-fault-request.ts`, where `e2e/progressive-held-section.spec.ts`
    judges a held section and `e2e/progressive-failed-section.spec.ts` a failed
    one
  - `signed-in-read-request.ts`, whose `isSignedIn` `e2e/auth.spec.ts`,
    `e2e/landing.spec.ts` and `e2e/legal-pages.spec.ts` judge. The redirect to
    sign-in in `readOfRequest` is judged by the Entries and Settings cases of
    `e2e/session-ended.spec.ts`, which follow a Sidebar link once the Session
    has ended: on a full page load the signed-in layout redirects first. The
    `orSignIn` it calls has a unit test. No spec judges that its shared reads
    are made once per request through `cache`
- `packages/db`, which is a schema
- `packages/seeder`, a development tool, covered by its own unit and integration
  tests instead (ADR-0036)

`tools/**` is outside too, and for a different reason: the gates' own tests run
under `vitest.gates.config.ts`, Stryker runs the unit config, so mutating
`tools/` would score 0 against tests that exist. The gates are tested and
unmeasured. ADR-0002 already records the related limit that `tools/` is unowned.

`packages/contracts` now costs a test per validation rule. A schema that tightens
something -- a `min`, an `enum` member, a `refine` -- has a mutant that only a
test parsing a rejected value can kill, so a rule nothing tests drags the score
instead of sitting there looking enforced. That is the intended cost.

Two mutants survive on purpose, both in `packages/core/src/health/domain/status.ts`
and both blanking a human-readable message inside a `domainError(...)`. Nothing in
this repository branches on message text -- the code is what a router maps -- so
killing them would mean asserting wording in a domain test and making it brittle
for no behaviour. The threshold has room for them at 97.67. If copy ever becomes
behaviour, which is what step 7's i18n catalogue would do, that changes.

An exclusion is still an escape hatch, and what closes it is a person rather than
a gate: nothing proves an excluded file is genuinely unimportable, that a hook
shell or a request shell holds no logic, or that a class-string module holds
only classes. The owner reviews the list. `fixtures/mutation/` proves nothing
about it: it proves that the threshold itself is alive and, since 2026-12-29, how
a load failure is classified (ADR-0033).

One of the five is unimportable for a reason that could change without anyone
touching it. `trpc.ts` reaches the composition root through
`import { type AppContext } from './context'`, an inline type specifier that
`verbatimModuleSyntax` keeps as a side-effect import; turn that setting off and the
file becomes importable, which would make it excluded and testable -- the one state
this list should not contain.

The run is slower, by less than the surface grew: five times the files and 1.6
times the mutants, for about one and a half times the wall clock. Locally 1m23s to
1m43s across runs against 55s; the CI job went from 29s to 36s. The initial dry run
dominates, which is why 33 more mutants cost half a minute.

`stryker.config.ts` is typechecked by the root `tsconfig.json`, which includes
`*.config.ts`. It loses the `$schema` reference that gave the JSON file editor
validation.

## Rejected alternatives

**`@vitest/coverage-v8` with a threshold.** Strictly weaker in both directions. A
global percentage absorbs an untested file instead of naming it, and it rewards
executing code rather than asserting on it -- exactly the test that
`fixtures/mutation/subject.test.ts` is, which has full line coverage and kills no
mutant. Mutation score already refuses that test, so a second number would only
give an argument for lowering something.

**Naming `apps/web/server/domain-error.ts` in `mutate`.** The original plan for
this step. It measures the one file that needed it today and leaves the next
testable file under `apps/web/server` -- `env.ts`, next -- silently unmeasured.
That is the failure shape ADR-0003 was written about, one directory over.

**Mutating `adapters/**` or the routers anyway.** Stryker runs the unit config, so
neither is executed by any test it can see. Every mutant would survive, the score
would sit near zero, and the only way to green would be lowering the threshold --
which is the move this gate exists to prevent.

**Keeping `stryker.config.json` and putting the reasons in this ADR alone.** The
exclusion list would then be five bare paths in a file a reader cannot ask "why
is `trpc.ts` here" of. Every other configuration file in this repository carries
its reasoning inline, and the two failure modes `docs/ARCHITECTURE.md` names are
both "the config looks right and has stopped doing anything".

**A gate that proves each exclusion is genuinely unimportable**, by walking the
module graph for a transitive `server-only` import. It is the strongest option and
it was rejected on cost against frequency: the exclusion list moves at most once
per phase -- a new router, the common case, is already covered by directory -- and
ownership of the config buys the same protection for one line in `CODEOWNERS`. The
limit it leaves is recorded above rather than left implicit.

**Asserting the two surviving messages.** See the consequence above: it trades a
brittle test for a number that is already above threshold.
