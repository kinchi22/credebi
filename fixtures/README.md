# Violation fixtures

Writing a rule and having a working rule are different things. In a monorepo,
path and alias resolution break silently all the time: an element pattern that
matches nothing does not fail loudly, it just stops checking. Every rule in this
repo was verified by breaking it on purpose, and this directory keeps those
deliberate breakages so a rule that dies later surfaces immediately.

Each file below is written to break one named rule. `tools/gates/` asserts that
the corresponding gate actually reports it. If a fixture stops failing, the gate
is dead and CI fails -- which is the point. Some fixtures trip a second rule as a
side effect (an unresolvable import is also an unresolvable import to
dependency-cruiser); only the named rule is asserted.

`tools/gates/fixture-map.ts` is the list. It is read from two directions:
`lint-gate.test.ts` and `dep-cruise-gate.test.ts` check every row still fires,
and `rule-coverage-gate.test.ts` checks the shipped configuration has no rule
missing from the list. Adding a rule without adding a fixture therefore fails CI
instead of passing unnoticed.

Nothing here is part of the product build: the root ESLint config, tsconfig,
dependency-cruiser config, jscpd config, and Vitest unit project all exclude it.
`mutation/subject.test.ts` and `mutation/load-failure/subject.test.ts` are run by
Stryker fixtures with configs of their own, so the test-collection gate excludes
this directory too.
The two run at once, so neither may walk the other's temporary directory, which
is deleted under it: both ignore `.stryker-tmp*`, and both leave
`symlinkNodeModules` off, whose search for `node_modules` reads no ignore
pattern.

## ESLint

| Fixture                                          | Rule that must fire                              |
| ------------------------------------------------ | ------------------------------------------------ |
| `violations/.../domain/imports-adapters.ts`      | `boundaries/dependencies`                        |
| `violations/.../adapters/imports-web.ts`         | `boundaries/dependencies`                        |
| `violations/.../domain/imports-unknown.ts`       | `boundaries/no-unknown-dependencies`             |
| `violations/.../domain/imports-drizzle.ts`       | `no-restricted-imports` (ORM)                    |
| `violations/.../domain/imports-uuid.ts`          | `no-restricted-imports` (id generation)          |
| `violations/.../domain/uses-fetch.ts`            | `no-restricted-globals`                          |
| `violations/.../domain/uses-process-env.ts`      | `no-restricted-properties`                       |
| `violations/.../domain/throws.ts`                | `no-restricted-syntax` (throw)                   |
| `violations/.../domain/dynamic-import.ts`        | `no-restricted-syntax` (import())                |
| `violations/.../domain/non-ascii.ts`             | `repo/no-non-ascii`                              |
| `violations/.../domain/comment.ts`               | `repo/no-comments` (a prose comment)             |
| `violations/.../domain/directive-without-reason.ts` | `repo/no-comments` (a directive with no `-- reason`) |
| `violations/.../domain/explicit-any.ts`          | `@typescript-eslint/no-explicit-any`             |
| `violations/.../domain/value-type-import.ts`     | `@typescript-eslint/consistent-type-imports`     |
| `violations/.../domain/untyped-boundary.ts`      | `@typescript-eslint/explicit-module-boundary-types` |
| `violations/.../domain/unused-binding.ts`        | `@typescript-eslint/no-unused-vars`              |
| `violations/apps/web/server/reads-process-env.ts`       | `no-restricted-properties` (outside the composition root) |
| `violations/apps/web/server/routers/fat-handler.ts`     | `max-lines-per-function`                  |
| `violations/apps/web/server/routers/branchy-handler.ts` | `complexity`                              |
| `violations/apps/web/messages/imports-server.ts`        | `boundaries/dependencies` (the catalogue imports nothing else in the repo) |
| `violations/apps/web/components/imports-catalogue.ts`   | `boundaries/dependencies` (only `apps/web/server` imports the catalogue) |
| `violations/apps/web/server/imports-seeder.ts`          | `boundaries/dependencies` (nothing in the application imports the seeder) |
| `violations/apps/web/components/inline-text.tsx`        | `repo/no-inline-copy` (JSX text)          |
| `violations/apps/web/components/inline-attribute.tsx`   | `repo/no-inline-copy` (an attribute not listed as markup) |
| `violations/apps/web/app/inline-expression.tsx`         | `repo/no-inline-copy` (a string an expression renders) |
| `violations/apps/web/app/inline-metadata.ts`            | `repo/no-inline-copy` (`export const metadata`) |
| `violations/apps/web/components/raw-color.tsx`          | `repo/no-raw-color` (a hex literal, a Tailwind palette class and a palette colour that is not a token) |
| `violations/packages/ui/src/palette-class.ts`           | `repo/no-raw-color` (palette classes, behind a variant too) |
| `violations/apps/web/components/raw-shape.tsx`          | `repo/no-raw-shape` (a Tailwind radius and a Tailwind shadow outside the token set) |

## dependency-cruiser

| Fixture                                          | Rule that must fire           |
| ------------------------------------------------ | ----------------------------- |
| `violations/.../domain/cycle-a.ts` + `cycle-b`   | `no-circular`                 |
| `violations/e2e/cycle-a.ts` + `cycle-b`          | `no-circular` (the `e2e` root is cruised) |
| `violations/tools/cycle-a.ts` + `cycle-b`        | `no-circular` (the `tools` root is cruised) |
| `violations/tools/imports-directory-module.ts`   | `tool-directories-are-private` |
| `violations/.../domain/orphan.ts`                | `no-orphans`                  |
| `violations/.../domain/imports-adapters.ts`      | `domain-is-pure`              |
| `violations/.../application/uses-adapter.ts`     | `application-not-to-adapters` |
| `violations/.../application/uses-db.ts`          | `only-adapters-touch-db`      |
| `violations/.../adapters/imports-web.ts`         | `core-not-to-app`             |
| `violations/packages/contracts/src/imports-core.ts` | `contracts-is-a-leaf`      |
| `violations/packages/ui/src/imports-core.ts`     | `ui-is-domain-agnostic`       |
| `violations/apps/web/server/uses-db.ts`          | `web-not-to-db`               |
| `violations/apps/web/server/imports-seeder.ts`   | `nothing-imports-the-seeder`  |
| `violations/.../domain/imports-unknown.ts`       | `not-to-unresolvable`         |

## Other gates

| Fixture                                     | Gate that must fail                         |
| ------------------------------------------- | ------------------------------------------- |
| `violations/apps/web/server/deep-import.ts` | typecheck (exports)                         |
| `violations/tools/extensionless-relative-import.ts` | typecheck (a node-run script's relative import without its extension) |
| `server-only/client-imports-server.tsx`     | build (server-only)                         |
| `mutation/`                                 | Stryker threshold                           |
| `mutation/load-failure/`                    | Stryker reports a load failure as an error  |
| `migration/schema-with-a-table.ts`          | migration drift (`pnpm db:drift`)           |
| `migration/upgrade-not-null-column.sql`     | migration upgrade (`pnpm verify:gates:upgrade`) |
| `migration/upgrade-deletes-entry-lines.sql` | migration upgrade, comparison of rows (`pnpm verify:gates:upgrade`) |
| `migration/upgrade-unbalances-entry.sql` and its declaration `.json` | migration upgrade, every Entry stays Balanced (`pnpm verify:gates:upgrade`) |
| `migration/upgrade-moves-balances.sql` and its declaration `.json` | migration upgrade, Account balances and Net worth (`pnpm verify:gates:upgrade`) |
| `migration/upgrade-not-null-backfilled-column.sql` | migration upgrade, Compatibility with Current Production (`pnpm verify:gates:upgrade`) |
| `migration/drops-a-foreign-key.sql`         | schema constraints (`pnpm verify:gates:constraints`) |
| `e2e-liveness/no-assertions.spec.ts`        | E2E liveness (passes against an empty page) |
| `e2e-liveness/browser-failure.spec.ts`      | E2E liveness (browser never launches)       |
| `e2e-liveness/failing-a.spec.ts` and `failing-b.spec.ts` | none: E2E liveness must accept them (both fail against an empty page, run as two shards whose union it judges) |
| `e2e-projects/tagged.spec.ts`               | Playwright projects (listed in mobile WebKit as well as Chromium) |
| `e2e-projects/untagged.spec.ts`             | Playwright projects (listed in Chromium alone) |

The four E2E liveness fixtures run under a Playwright configuration of their own,
which imports the shared one. The tests that run them are in
`vitest.e2e-liveness.config.ts`, which is called by `pnpm verify:gates:e2e` after
Chromium and WebKit are installed. Each fixture run selects its specs explicitly
with `E2E_LIVENESS_FIXTURE`, a file name or a pattern such as
`failing-*.spec.ts`; the fixture configuration has no default.

The two `e2e-projects/` fixtures import the shared Playwright configuration
under a test directory of their own, and `e2e-projects-gate.test.ts` lists
which project runs each. Listing launches no browser, so it runs in
`pnpm gates`. No spec under `e2e/` has to carry `@webkit` for the filter to be
proved.

## Rules with no fixture

Two rules are deliberately uncovered, and `rule-coverage-gate.test.ts` fails if
the reason is ever deleted without a fixture replacing it. Both are unreachable
rather than unwritten:

- `boundaries/no-unknown-files` -- every root in `boundaries/include` already has
  a catch-all element, so no included file can fail to classify. The rule guards
  a future `include` entry added without a matching element. Reaching it would
  mean weakening the shared config, which would stop testing what ships.
- `no-dev-dep-in-src` (dependency-cruiser) -- the fixture tree has no
  `node_modules` of its own, so external imports resolve up into the repo root
  `node_modules`, which the shipped config excludes from the graph. The
  dependency is dropped before the rule sees it.

## Gates with no fixture

Six gates are pure functions rather than tool runs, so their deliberate
breakages are inputs in their own test file instead of files here. Nothing
resolves a path in any of them, which is what a fixture directory exists to
catch:

- `tools/gates/adr-shape.ts` -- the shape of `docs/adr/`, broken twenty ways in
  `adr-gate.test.ts`.
- `tools/gates/supply-chain-gate.test.ts` -- the build-script policy, broken by
  the scaffold pnpm writes, a bare package name, a range, and an empty map.
- `tools/check-pr-isolation.ts` -- the `e2e/` isolation rule of ADR-0002, broken
  in `pr-isolation-gate.test.ts` by a spec changed beside the code it judges, a
  spec moved out of `e2e/`, a file list that never arrived, and four branch names
  that look like a milestone and are not. That test also runs the file as a
  command, because CI depends on its exit status rather than on what it returns.
- `tools/find-pending-migrations.ts` -- whether `Apply migrations` has anything
  to apply, broken in `pending-migrations-gate.test.ts` by cancelled,
  rejected and waiting runs, a path that only starts like the migrations folder,
  no applied commit, and one git cannot compare. That test also runs the file as
  a command against a stub `gh`, because CI depends on the output file it writes.
- `tools/gates/review-surface-gate.test.ts` -- that `docs/ARCHITECTURE.md` and
  `.github/CODEOWNERS` name the same review surface. Its two readers are
  functions over file content, broken in the same file by a comment line, an
  unowned path, a table under the wrong heading, and a renamed section.
- `tools/verify-e2e-liveness.ts` -- the E2E liveness rule of ADR-0006, broken in
  `e2e-liveness-gate.test.ts` by reports shaped like real runs: a spec that
  passed against the empty page, one skipped, one that passed on a retry, specs
  that failed in the harness before a line of their own ran, no specs at all,
  and an empty page nobody requested. Its runner is exercised with the
  browser fixtures above, alongside the full app suite, by `Gate liveness`.

## Fixtures that are planted, not linted

`server-only/client-imports-server.tsx` is copied into `apps/web`, and
`migration/schema-with-a-table.ts` is appended to `packages/db/src/schema.ts`.
Both are checked and removed again in a `finally` block. Both have to run from
inside the real package, because what they break is a build rather than a lint
pass, and both tools resolve their imports from wherever the file sits.

The migration fixture is appended rather than substituted so that what it plants
is one table added to the schema as it stands. Written over the schema it would
drop the real tables in the same diff, and drizzle-kit resolves a create beside a
drop by asking whether the table was renamed -- a question it cannot ask with no
TTY. It fails and writes nothing, which the drift check cannot tell apart from no
drift, so the gate would report itself dead. Its imports are aliased for the same
reason: the real schema already binds those names.

## Support files

Not violations. They exist so a fixture has something local to import instead of
reaching across a boundary and breaking an unrelated rule:
`domain/amount.ts`, `adapters/repository.ts`, `apps/web/server/handler.ts`,
`packages/db/src/index.ts`, `packages/seeder/src/index.ts`,
`tools/extensionless-sibling.ts`, `tools/private/hidden.ts`.
