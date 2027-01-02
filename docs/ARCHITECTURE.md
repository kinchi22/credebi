# Architecture

## Design principle

Verifiability is the architecture. Documentation and conventions do not constrain
output; failing tests and CI gates do. Every rule below is enforced by a gate
that exits non-zero, and every gate is shown to fail on purpose. A gate that
runs real tooling has a fixture in `fixtures/` that breaks it; a gate that is a
pure function takes the same deliberate breakages as inputs in its own test. The
split follows what can rot: a tool resolves paths and can silently stop
matching, a function over values cannot. A rule that is only written here is not
a rule.

That claim is itself gated. `tools/gates/rule-coverage-gate.test.ts` reads the
shipped ESLint and dependency-cruiser configuration and fails if a rule is turned
on without a fixture, so a new rule cannot arrive unverified. The escape hatch is
an explicit exemption in `tools/gates/fixture-map.ts` carrying a reason why a
fixture is impossible rather than merely absent; there are two today, both listed
in `fixtures/README.md`.

## ADRs

`docs/adr/` holds only decisions that are hard to reverse, surprising without
their context, and the result of a real trade-off. An ADR records the problem,
what was chosen, what it costs and what was rejected. This file states the rule
as it stands today; the ADR states why it stands, and whether it is in force.

Current configuration and operating instructions do not become ADRs. They live
beside the thing they configure and Git carries their history. Removing a record
does not renumber the records after it or make its number available again, so
the index may have gaps.

`Deferred` marks a decision taken and deliberately not built. It is not a rule,
so nothing enforces it, and it is not an open question either, so it is not for
deciding again. Adopting one edits that ADR in place.

`tools/gates/adr-gate.test.ts` checks the shape: unique numbers, the status
vocabulary, the required sections, a trigger on every deferred ADR, an adoption
line on every ADR that waited, and the status in the table below against the
status in the ADR itself.

| ADR | Status |
| --- | ------ |
| [ADR-0002: Land the specs first, under human review](adr/0002-land-the-specs-first-under-human-review.md) | Accepted |
| [ADR-0003: Collect every test file, wherever it lives](adr/0003-collect-every-test-file.md) | Accepted |
| [ADR-0004: Make the mutation score the coverage floor](adr/0004-make-the-mutation-score-the-coverage-floor.md) | Accepted |
| [ADR-0005: Validate the environment once, at first use](adr/0005-validate-the-environment-once-at-first-use.md) | Accepted |
| [ADR-0006: Gate main on the specs, run against a build](adr/0006-gate-main-on-the-specs-run-against-a-build.md) | Accepted |
| [ADR-0007: Keep copy in one catalogue](adr/0007-keep-copy-in-one-catalogue.md) | Accepted |
| [ADR-0008: Localize without a locale in the URL](adr/0008-localize-without-a-locale-in-the-url.md) | Accepted |
| [ADR-0009: Deploy to Vercel against two Neon projects](adr/0009-deploy-to-vercel-against-two-neon-projects.md) | Superseded by ADR-0024 |
| [ADR-0010: Model a record as a balanced entry of lines](adr/0010-model-a-record-as-a-balanced-entry-of-lines.md) | Accepted |
| [ADR-0011: Make an aggregate write atomic](adr/0011-make-an-aggregate-write-atomic.md) | Accepted |
| [ADR-0012: Run the specs against a real database](adr/0012-run-the-specs-against-a-real-database.md) | Accepted |
| [ADR-0013: Land a migration before the milestone that needs it](adr/0013-land-a-migration-before-the-milestone-that-needs-it.md) | Superseded by ADR-0024 |
| [ADR-0015: Model accounts as data](adr/0015-model-accounts-as-data.md) | Superseded by ADR-0026 |
| [ADR-0016: Correct an entry by reversal](adr/0016-correct-an-entry-by-reversal.md) | Accepted |
| [ADR-0017: Authenticate before the MVP](adr/0017-authenticate-before-the-mvp.md) | Superseded by ADR-0021 |
| [ADR-0018: Log infrastructure failures through a port](adr/0018-log-infrastructure-failures-through-a-port.md) | Accepted |
| [ADR-0020: Keep `health.get` as the deployment's healthcheck](adr/0020-keep-health-get-as-the-healthcheck.md) | Accepted |
| [ADR-0021: Authenticate every user with Google](adr/0021-authenticate-every-user-with-google.md) | Accepted |
| [ADR-0024: Promote a Production deployment only after its migration](adr/0024-promote-production-only-after-its-migration.md) | Accepted |
| [ADR-0025: Ban comments in code](adr/0025-ban-comments-in-code.md) | Accepted |
| [ADR-0026: Keep a chart of accounts per User](adr/0026-keep-a-chart-of-accounts-per-user.md) | Accepted |
| [ADR-0027: Total by Account, and name an Entry by its Title](adr/0027-total-by-account-and-name-an-entry-by-its-title.md) | Accepted |
| [ADR-0028: Remove an Account no shown Entry names](adr/0028-remove-an-account-no-shown-entry-names.md) | Accepted |
| [ADR-0029: Run the engine-dependent specs in mobile WebKit too](adr/0029-run-engine-dependent-specs-in-mobile-webkit.md) | Accepted |
| [ADR-0030: Draw charts with Recharts](adr/0030-draw-charts-with-recharts.md) | Accepted |
| [ADR-0031: Authorize MCP clients with our own OAuth server](adr/0031-authorize-mcp-clients-with-our-own-oauth-server.md) | Accepted |
| [ADR-0032: Identify a retried post by its Request key](adr/0032-identify-a-retried-post-by-its-request-key.md) | Accepted |
| [ADR-0033: Report the Change score beside the floor](adr/0033-report-the-change-score-beside-the-floor.md) | Accepted |
| [ADR-0034: Record tolerated mutants in a reviewed register](adr/0034-record-tolerated-mutants-in-a-reviewed-register.md) | Accepted |
| [ADR-0035: Inject section faults in the E2E build](adr/0035-inject-section-faults-in-the-e2e-build.md) | Accepted |
| [ADR-0036: Seed development books from a package outside the runtime](adr/0036-seed-development-books-from-a-package-outside-the-runtime.md) | Accepted |
| [ADR-0037: Use what is Baseline newly available](adr/0037-use-what-is-baseline-newly-available.md) | Accepted |
| [ADR-0038: Review by risk](adr/0038-review-by-risk.md) | Accepted |
| [ADR-0039: Check a migration against the books it upgrades](adr/0039-check-a-migration-against-the-books-it-upgrades.md) | Accepted |
| [ADR-0040: Delete a User by one cascading delete](adr/0040-delete-a-user-by-one-cascading-delete.md) | Accepted |
| [ADR-0041: Leave Resend out of the healthcheck](adr/0041-leave-resend-out-of-the-healthcheck.md) | Accepted |
| [ADR-0042: Block a pull request on its Change score](adr/0042-block-a-pull-request-on-its-change-score.md) | Accepted |
| [ADR-0043: Tell whether an Occurrence was entered from the Entries](adr/0043-tell-whether-an-occurrence-was-entered-from-the-entries.md) | Accepted |
| [ADR-0044: Keep the books out of the model's hands](adr/0044-keep-the-books-out-of-the-models-hands.md) | Accepted |

## Package layout

```
apps/web          Next.js. Composition only, no logic.
packages/contracts zod schemas and shared types. Zero internal dependencies.
packages/core     domain + application + ports + adapters, per feature.
packages/db       Drizzle schema and client.
packages/ui       design system, domain-agnostic.
packages/seeder   the development seeder: a command outside the runtime that nothing imports (ADR-0036).
packages/config    eslint / ts / tailwind / dependency-cruiser presets.
tools             repository commands, their shared modules and the gate tests.
```

Code several tools share lives in a flat module directly under `tools/`, named
for what it does. A module in a directory under `tools/` is imported only from
inside that directory; once anything outside needs it, it moves directly under
`tools/`. The `tool-directories-are-private` rule of `pnpm dep-cruise` enforces
this, except for the configuration files at the repository root, which it does
not cruise and review covers.

`packages/core/src/money/` is a shared kernel rather than a product feature: it
holds the vocabulary any feature that touches an amount depends on, so it has
`domain/` and nothing else. An amount has no ports, no adapters, and nothing to
orchestrate. It is the only directory under `core/src` that is allowed to be
shaped that way, and a second one needs a reason in review.

`packages/core/src/logging/` is the other module that is not a product feature:
how an adapter, a use case or an entry point reports. It has `domain/` (`describeError`, what of an
error may be logged) and `ports/` (`Logger`), and no adapter: the implementation
is pino, built in the composition root. ADR-0018 gives the reason it is shared.

`packages/infra` deliberately does not exist yet. Adapters live in
`core/src/<feature>/adapters/` and are promoted to their own package once there
are two or more external integrations.

## Allowed dependency matrix

Whitelist: anything not marked allowed is a violation.

| from -> to        | contracts | core | db  | ui  | apps/web |
| ----------------- | :-------: | :--: | :-: | :-: | :------: |
| **contracts**     |     -     |  x   |  x  |  x  |    x     |
| **core**          |     y     |  y   |  x  |  x  |    x     |
| **core/adapters** |     y     |  y   |  y  |  x  |    x     |
| **ui**            |     x     |  x   |  x  |  y  |    x     |
| **apps/web**      |     y     |  y   |  x  |  y  |    y     |

apps/web reaches core only through its public surface (`@repo/core`,
`@repo/core/server`, `@repo/core/<feature>`), never into a layer directly.

Inside apps/web, `messages/` imports nothing else in the repo, and only
`server/` imports it; `app/` and `components/` read copy through `next-intl`.
That line is `eslint-plugin-boundaries` alone: dependency-cruiser treats
`apps/web` as one unit. ADR-0007.

### Layer rules inside `core`

- `domain/**` must not import `application`, `ports`, or `adapters`
- `application/**` must not import `adapters`; it depends on `ports`
- `domain`, `application`, and `ports` must not import `drizzle-orm`, `next`,
  `react`, `@repo/db`, a database driver, `fetch`, or `process.env`
- `packages/core/package.json` lists neither `next` nor `react`. The ability to
  break the rule is removed rather than policed.

Enforced by `eslint-plugin-boundaries` (import statements) and again by
`dependency-cruiser` (the resolved module graph, including type-only imports).
The overlap is intentional: the two tools fail differently.

## Two failure modes this configuration exists to prevent

**Dead rules.** An `eslint-plugin-boundaries` element pattern that matches
nothing does not fail loudly; it silently stops checking. Element patterns match
*folders*, and pnpm resolves workspace packages through a `node_modules`
symlink, so the element list in `packages/config/eslint/boundaries.mjs` names
both the real path and the linked one. The first element a folder matches wins,
so the catch-all for `packages/core/src` comes after the four layer folders.
The plugin's resolver is given the TypeScript extensions, without which every
relative import resolves to nothing and is classified unknown, and externality
is decided by the import specifier rather than the resolved path, without which
every `@repo/*` import would be external and skip the matrix.
`boundaries/no-unknown-files` is on so an unclassified source file fails instead
of escaping the matrix. Element patterns are relative to the working directory,
so `fixtures/violations/` is a miniature copy of the repo root, linted from its
own root with the production preset unmodified: a relaxed fixture config would
prove nothing about the gate that runs in CI.

**Silently unsupported tooling.** TypeScript is pinned to `~6.0.x` because
`typescript-eslint@8` supports `<6.1.0`. On TypeScript 7 the parser degrades and
every type-aware lint rule stops running while the config still looks correct.
Raise the TypeScript major only together with `typescript-eslint`.

## Fixed decisions

| Item                 | Decision                                                              |
| -------------------- | --------------------------------------------------------------------- |
| Error model          | Domain returns `Result<T, DomainError>`. No throwing.                  |
| HTTP mapping         | In tRPC routers, via `apps/web/server/domain-error.ts`, and in the OAuth routes `/oauth/token` and `/mcp`, which cannot be tRPC: they answer OAuth errors, and a Domain error inside a tool is a tool result, not an HTTP error. ADR-0031. The E2E-only release route `/api/e2e/faults/<token>/<section>/release` is a route handler too: it carries no Domain error, only a 204 or a 404, and is not part of the app's API. ADR-0035. |
| IDs                  | uuid v7, branded per entity from `uuidV7Schema`. Generators are injected, never imported into a pure layer. |
| Money                | A branded integer in contracts, scale 0: no decimal places, no currency symbol, locale grouping at display only. Arithmetic only through `@repo/core/money`, which returns `Result`. A per-book scale is the additive path if a decimal currency ever appears. |
| Dates                | An instant is stored in UTC as `timestamptz` and converted only at display. A calendar day -- the day an entry is posted -- is a `date`: it holds no time, so there is nothing to convert. ADR-0010. |
| Transaction boundary | A repository method that writes one aggregate is atomic by itself and may open a transaction to be so. Any boundary wider than one aggregate is owned by the use case, which draws it with a unit of work: a port that runs the work against a transactional repository and commits or rolls back as one. A repository never opens such a boundary itself. ADR-0011. |
| Authorization        | Checked at the use case entry point. Controllers pass the auth context, which `sessionProcedure` resolves from the `session` cookie, and the MCP endpoint from an Access token; a use case given none answers `UNAUTHENTICATED`, 401. An Access token's auth context also carries its Connection's scopes, which the MCP controller checks before a tool runs: a tool outside them is not listed and answers 403 `insufficient_scope`. ADR-0031. It carries the Connection too, which Post entry records beside a Request key and nothing shows. ADR-0032. Every repository method over user data takes the `userId`, and another User's row is `NOT_FOUND`. ADR-0021. |
| Signed-in pages      | The `(signed-in)` layout checks the session before it renders anything and sends a signed-out request to sign-in, which guards a full page load and a client-side navigation that enters the signed-in pages from outside them. A navigation between signed-in pages does not render the shared layout again: there the page's own check or its sections' reads send the User to sign-in, so a page that makes no read has to check for itself. A layout is given no path, so the proxy forwards the request's path and query in `x-requested-path` and the layout builds the return path from it with `signInPathFor`. `readOfRequest`, which the sections read through, and the Server Actions that answer a default range or month wrap their calls in `orSignIn`. ADR-0021. |
| Structure            | Feature-first: layers inside features, not features inside layers.     |
| Hooks                | A hook in a `.ts` module of `apps/web/components` lives in a `use-*.ts` module holding no logic a `node` unit test could run; such logic moves to a measured module. A hook local to a `.tsx` component is outside the rule. ADR-0004. |
| Migrations           | Generated SQL committed with the schema change, on the milestone that needs it, and backwards compatible with Current Production. Applied from CI after the owner approves, and before the Production deployment carrying it can be promoted. CI asks for that approval only when a file under `packages/db/drizzle/` changed since the last commit the production database was migrated at. ADR-0024. |
| Dynamic imports      | Forbidden everywhere, the composition root included. ADR-0002.         |
| Client writes        | Server Actions in `apps/web/app/**/actions.ts`, invoking `createCaller`. |
| Wire types           | Contracts are JSON-safe. An instant crosses as an ISO 8601 string; `Date` exists only inside core, and the serializer that converts lives beside the schema. |
| Logging              | Adapters, use cases and entry points report through the `Logger` port, an infrastructure failure with `error`, an authentication refusal with `warn` and a Registration with `info`, and the Assistant's model calls as said under 'How the browser writes' (`info` for an answer, `warn` for a provider failure, `error` for a refused key or spent credit), as an event name and fields, describing any error with `describeError` (a failed model call of the Assistant logs the error's name and code alone); a field's type admits no raw error or object. pino writes one JSON object per line to stderr, built in the composition root; core never imports it. A request that fails on the server is logged by `onRequestError` in `apps/web/instrumentation.ts`, or, for a section read that catches its own failure, by `readSection` ('How a page loads'). ADR-0018. |
| Operational events   | `packages/core/src/operational-events/` wraps the `Logger` the composition root builds: the wrapper writes each line as before, then classifies it in the order `classify` applies and `docs/DEPLOYMENT.md` lists, counts it per function instance over a sliding window, and at its threshold sends one Discord message, to the webhook of its severity, through `after()`, with one attempt, a 3-second timeout and no retry. Suppression is a property of each event in the catalog: after an attempt an event is suppressed for one hour, except `User registered`, which has none and sends one message for each Registration. State is in memory, shared by every bundle of a process through `globalThis`, because a database or a durable queue would need the very infrastructure whose failure it reports. There is no recovery message, because one instance cannot know the others have recovered; two instances may each send, and a restart forgets the counts, both accepted. Only Production sends: `alert` events to `DISCORD_ALERTS_WEBHOOK_URL`, and `warning` and `info` events to `DISCORD_EVENTS_WEBHOOK_URL`, and either webhook works without the other. `info` is informational: the application's only `info` event is `User registered`, from the `info` line `auth.user_registered` that sign-in writes when it creates a User, and no other `info` line is an event or counts towards one. `warning`, used by application-side events alone, is for a record and not a call to act, because an outsider can provoke it with a request of their own: the `Authentication refusals` event counts `warn` lines (`auth.google_sign_in_refused`, `mcp.access_token_not_live`, `oauth.token_invalid_grant`, through `classifyRefusal`) and not a User cancelling, an MCP request with no token or an expired Session. A `warn` line never counts towards an Alert. Google refusing the app's credentials is an `error` line, `auth.google_client_rejected`, and sends on its first occurrence; only Google's own answer at the token endpoint, with a status below 500, produces it, and nothing a callback URL carries does, so no outsider can raise it. The CI notifier, `tools/discord-notify.ts`, has no installed dependencies, and its local imports are copied with it, and a gate test fails when the two messages' shared fields or colours differ. An unexpected exception is logged once, at the entry point that sees it: a tRPC middleware for every procedure (HTTP, Server Action or page), a wrapper on `createContext`, a wrapper on the MCP and token route handlers, on each MCP tool and on the Access token lookup. `container.ts` builds the logger that `trpc.procedure_failed`, `context.failed`, `mcp.request_failed`, `oauth.token_failed` and the hook use, from `parseOperationalEnv` alone, so the rest of the environment can be invalid, and reads nothing until the first failure; the MCP tool, token-lookup and refusal lines use the container's own logger. `apps/web/server/reported-failures.ts` remembers what was logged, in a `WeakSet` on `globalThis` that every bundle of a process shares, so the request-error hook marks such a `request.failed` `alreadyLogged` and it counts once; `toTrpcError` marks a failed dependency, which an adapter has logged. The hook in `apps/web/instrumentation.ts` is bundled apart from the container but imports it, takes the same logger from `getReportingLogger` and shares counts through `globalThis`; where `after()` has no request scope it awaits the send through `settleReports`. That a connection error on a request-level line counts as nothing rests on every adapter catching and logging its own database failure. |
| Environment          | `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AUTH_TEST_LOGIN`, `E2E_SECTION_FAULTS`, `RESEND_API_KEY`, `CONTACT_EMAIL`, `CONTACT_FROM_EMAIL`, `ANTHROPIC_API_KEY`, `DISCORD_ALERTS_WEBHOOK_URL`, `DISCORD_EVENTS_WEBHOOK_URL` and Vercel's `VERCEL_DEPLOYMENT_ID`, `VERCEL_GIT_COMMIT_SHA` and `VERCEL_URL`, validated by `parseEnv` in `apps/web/server/env.ts` and read in `apps/web/server/container.ts` alone, at first use rather than at import. Missing or malformed fails the request; unreachable degrades to the probe's amber dot. `AUTH_TEST_LOGIN` or `E2E_SECTION_FAULTS` with `VERCEL_ENV=production` fails it too, and so does any of `RESEND_API_KEY`, `CONTACT_EMAIL` and `CONTACT_FROM_EMAIL` missing there. Elsewhere an unset `RESEND_API_KEY` selects the recording Mailer, and a set one needs both addresses. An `ANTHROPIC_API_KEY` unset or blank with `VERCEL_ENV=production` fails nothing: the Assistant is unavailable, and elsewhere it is available without a key, answered by the scripted model. `DISCORD_ALERTS_WEBHOOK_URL` and `DISCORD_EVENTS_WEBHOOK_URL` are read on Production alone, by `parseAlertsWebhook` and `parseEventsWebhook`, which read only `VERCEL_ENV` and their variable, so it holds when the rest of the environment is invalid; unset or malformed, each turns off its own channel and fails nothing. The three `VERCEL_*` variables are the exception: unset or blank, the Deployment identity reports `null` and the request goes on. ADR-0005, ADR-0021, ADR-0024, ADR-0035, ADR-0041. |
| Healthcheck          | `health.get` is the deployment's healthcheck, not a demonstration of the Phase 0 slice, and outlives the panel that renders it. Every external component the app depends on reports through it as a named component, and the smoke run asserts the strict answer: `healthy`, with `postgres` reachable. It also carries the Deployment identity, which never changes the status. Resend is not a named component: checking it costs an API call per healthcheck and its outage breaks only the Message to the owner. Anthropic is not one either, for the same reasons: a check is a paid call, and its outage breaks only the Assistant. A refused key or spent credit sends an Alert from the call that met it. ADR-0020, ADR-0024, ADR-0041. |
| Barrels              | One `index.ts` per public surface. No barrels inside a package.        |
| Metadata files       | The favicon, icons, web manifest and share image use Next.js metadata file conventions at the root of `apps/web/app/`, drawn from the `Logo` module's geometry and the tokens. An image the conventions cannot name, such as a web manifest icon, is served by a route handler at `apps/web/app/<name>/[param]/route.tsx` that renders it and nothing else: its params come from `generateStaticParams`, with `dynamicParams` off. The shared rendering lives in `apps/web/components/`. The share image sets its text in IBM Plex Sans from `apps/web/app/fonts/IBMPlexSans-Regular.ttf`, because `ImageResponse` cannot read woff2. |
| User-facing copy     | In `apps/web/messages/en.ts`, a plain object read through `next-intl` (`getTranslations` in a server component, `useTranslations` in a client one), grouped by the part of the UI that renders it, with `ko.ts` and `ja.ts` beside it holding exactly its keys. `repo/no-inline-copy` rejects copy written as a literal in `apps/web/app` or `apps/web/components`. ADR-0007. The request config in `apps/web/server/request-config.ts`, called from the request shell `i18n-request.ts`, serves each request the Language `resolveLanguage` picks from the `locale` cookie, then `Accept-Language`, then `en`; a metadata file prerendered at build time names `en` outright. The Language switch on `/sign-in` writes the cookie, and signing in rewrites it with the User's own Language; signing out leaves it. A User's Language is one of their Settings; changing it at `/settings` saves it and rewrites the cookie (ADR-0008). |

## Testing layers

| Layer                        | How it is tested                                      |
| ---------------------------- | ----------------------------------------------------- |
| `domain/**`                  | Unit tests, pure. Measured.                            |
| `application/**`             | Unit tests against stub ports, never spies. Measured.  |
| `ports/**`                   | Nothing. An interface has no behaviour to test.        |
| a feature root, such as `operational-events/*.test.ts` | A suite that drives a feature through its own adapter. It sits beside the feature's `index.ts` because the boundaries rule bars an `application` or `adapters` test from importing the other layer, and the source files it covers are measured like any other. |
| `adapters/**`                | `*.integration.test.ts` against a real Postgres. Unmeasured: the mutation runner does not run that suite. |
| `packages/contracts`         | Unit tests, pure. Measured since ADR-0004.             |
| `packages/ui`                | Its pure `.ts` modules, such as the design tokens: unit tests, measured. Its `.tsx` components: Playwright, where the app renders them. |
| `packages/seeder`            | Its pure modules: unit tests, unmeasured. Its run function and CLI: `*.integration.test.ts` against a real Postgres. |
| `tools/test-upgrade.ts`      | Its pure decision module, `tools/upgrade-report.ts`: unit tests in `tools/gates/`, run by `verify:gates`. The command itself: `tools/test-upgrade.integration.test.ts`, which starts its own Postgres, so it runs under `pnpm test:integration` and is unmeasured. It runs a whole upgrade for a passing migration, a failed comparison beside a broken write path, a failing second migration and a declared change of balances. A rejection by one of the upgrade fixtures alone is proved only by `pnpm verify:gates:upgrade`, which `Gate liveness` runs and neither `pnpm gates` nor `pnpm gates:local` does. |
| `tools/assistant-evals/` | The evals of the Assistant (`pnpm evals:assistant`): the manual command that measures the real model on synthetic messages through `createSendAssistantMessage`, the Anthropic adapter and the app's own checks, at most $1 a run. Nothing runs it automatically, and no gate does: the `Assistant evals` workflow is started by hand and waits for the Owner's approval (`docs/DEPLOYMENT.md`, "The evals"). Its cases, grading, measures, spending cap and run summary: unit tests beside them, with a stubbed model and a stubbed `fetch`, run by `verify:gates`. The command's shell, `run.ts`: unit tests beside them run it with no key, with `--regrade` on stored runs, to an exit of success for a pass and of failure for a result not settled, into a pipe read late, and to a failure when it has no key or no stored runs. |
| `tools/operational-events/send-samples.ts` | The manual command that sends a sample of every application-side Operational event to `#test` (`pnpm alerts:sample`), through the app's own delivery code. Its messages come from `sampleMessage`, unit tested in `packages/core`. The command itself has no test of its own: the Owner runs it once as UAT. |
| `tools/mutation-run.ts` | The shard, merge and floor commands of `Mutation testing`. Their pure module, `tools/mutation-shards.ts`, which splits the files, merges the reports and judges the floor: unit tests in `tools/gates/`, run by `verify:gates`. The commands have no test of their own: `Mutation testing` runs them on every pull request, and the workflow's jobs are held by gate tests. |
| `tools/db-constraints.ts` | Its pure comparison module, `tools/constraints-comparison.ts`: constraint sets in, problems out, unit tests in `tools/gates/`, run by `verify:gates`. The command itself has no test of its own: `Integration` runs it on the real migrations and `pnpm verify:gates:constraints` runs it on a migration that drops a foreign key. |
| `tools/read-json-records.ts` | The plain-object guard for reading JSON: unit tests in `tools/gates/`, run by `verify:gates`. |
| `tools/books-comparison.ts`, `tools/books-records.ts` | The comparison of a migration's rows before and after (ADR-0039). The decision, records and snapshots in, problems out: unit tests in `tools/gates/`, run by `verify:gates`. Taking a record: `tools/books-records.integration.test.ts`, against a real Postgres of its own, run by `pnpm test:integration` and unmeasured. |
| `tools/entry-lines-user-backfill.integration.test.ts` | A migration's backfill: for each migration it cuts at, it migrates a Postgres of its own to that migration, inserts the rows, applies the rest and reads them back, through the helpers in `tools/postgres-container.ts`. Run by `pnpm test:integration` and unmeasured. |
| `apps/web/components`        | Its `.ts` modules: unit tests, measured, except hook shells (`use-*.ts`) and class-string modules (`*-classes.ts`). Those and its `.tsx` components: Playwright. |
| `apps/web/server`            | Every `.ts` file under it that `stryker.config.ts` mutates: all of them except the composition root (`container.ts`, `context.ts`, `trpc.ts`, `root-router.ts`), `routers/**` and the request shells (`*-request.ts`). Unit tested and measured, so a new file is covered by existing. `container.ts` is unmeasured, but `container.test.ts` pins that it wraps the `Logger` for Operational events, with `server-only` and `next/server` mocked. |
| the composition root, `routers/**`, `app/**` | Playwright, against a production build in CI (`E2E build`), on a Postgres service container migrated before the suite. The only unit test that imports them is a wiring test of the composition root that mocks `server-only` and a framework boundary and asserts the behaviour of the real wiring, never the mock (ADR-0003). |

"Measured" means the mutation score, which is the only coverage floor here:
there is no line-coverage gate and no `@vitest/coverage-v8`. `stryker.config.ts`
states the measured surface as patterns rather than a list, so a new file in a
measured directory is measured by existing. A file nobody tests scores 0, and the
break threshold of 90 is over the whole surface, so what fails is a named file
rather than a percentage. The current figures are in the job summary of the latest
`Mutation testing` run on `main`.

The exclusions in that config name files no unit test can usefully run, not files
whose tests are missing: under `apps/web/server` each reaches the composition
root, which imports `server-only`, or, for a request shell (`*-request.ts`),
reads `next/headers` or calls `next-intl/server`, which throw outside a
request; a test may mock `server-only` only as ADR-0003 says; `container.ts` stays out because it opens real connections and builds
every use case; under `apps/web/components` they are hook
shells and class-string modules, named by pattern. So the rows above that say
Playwright are outside every automated coverage gate, and `tools/**` is outside
too, for a different reason -- its tests run under `vitest.gates.config.ts`,
the browser suite in `vitest.e2e-liveness.config.ts`, or, for the
`tools/test-upgrade.integration.test.ts` command test and the backfill test beside it, the integration config,
and the mutation runner runs the unit config. ADR-0004 carries the reasoning, the numbers and the
limits; the config is an owned path below, so the exclusion list cannot grow
without the owner seeing it.

In CI the surface is mutated in shards, four of them (`MUTATION_SHARDS`, set in
the `Mutation testing plan` job). The files the `mutate` patterns select are
sorted by path and dealt to the shards in turn, so a run needs no earlier report
and splits the same way every time. A shard runs the Stryker configuration on its
own files with the break threshold off, and uploads its JSON report, its list of
files, its time and its HTML report. `Mutation testing` is the aggregate over
them: it merges the JSON reports into one, making test ids unique because each
shard numbers its own, and judges the floor on the merged report with the break
threshold of `stryker.config.ts`, counted as Stryker counts. It fails when a
shard did not succeed, and as incomplete, naming the reason, when a shard's
report is missing or unreadable, a file was given to no shard or to two, or a
report holds a file its shard was not given. The job summary shows each shard's
Stryker time and marks the slowest. There is no merged HTML report.
`pnpm test:mutation` stays one unsplit run.

When a shard's Stryker step passes 8 minutes, add a shard or make the tests of
the costliest mutants cheaper. The rule blocks nothing and sends no alert: the
job summary's shard times are where growth is seen.

Beside the floor, every pull request's `Mutation testing` job reports its
Change score, the score of its Changed mutants alone, against a target of 95,
and a Module score for each Module of the surface: the changed Modules open,
the rest collapsed. A push to `main` reports the whole-surface score and the
whole Module table, with no Change score, since no pull request is there to
measure, and each Module's change from the report of the nearest earlier `main`
commit. Its `mutation-json` artifact keeps `mutation.json` and
`change-report.json`, which holds the Module results. On a pull request the
Change score carries a verdict: with 20 or more scored Changed mutants, the
untriaged ones, survived or no-coverage that no live register entry tolerates,
may be at most 5% of the scored, from raw counts; with fewer, none may be. A
failed verdict, an incomplete report or an invalid register fails the required
job, after the summary and the artifact are written. A push to `main` carries
no verdict, and Regressed mutants and Module scores stay advisory, so does a
failed Baseline lookup on a push, which is stated as no Baseline. ADR-0033,
ADR-0042.

Which files those suites run is gated too. The unit project collects
`{packages,apps}/**/*.test.ts` as one glob, and
`tools/gates/test-collection-gate.test.ts` compares every test file in the
working tree against what each root `vitest*.config.ts` reports collecting, so a
test file that no project collects fails CI instead of being invisible. What it
does not check is that a config is wired into a script or a CI job; ADR-0003
records that limit. There are no component tests: `.tsx` is not in the include,
which means a `*.test.tsx` is collected by nothing and fails that gate.

Adapters are integration-tested with testcontainers rather than against the
docker-compose database. A shared development database makes the gate
conditional on a developer having remembered `pnpm db:up`, and a conditional
gate is the failure mode this repository exists to avoid. The container URL
travels as `TEST_DATABASE_URL`, never `DATABASE_URL`, so a test cannot reach a
real database by accident.

## Route handler rule

tRPC procedures and Server Actions do three things: parse input, invoke a use
case, map the response. A lint rule caps procedure bodies at 20 lines and
complexity at 4, so anything longer has to move into `core`. The cap covers
`server/routers/**`, `app/api/**` and `app/**/actions.ts`, because a rule that
applied to one write path and not the other would just tell logic where to
accumulate.

## How the browser writes

Writes go through Server Actions, not through a tRPC client. The action calls
`createCaller`, so it goes through the same router the HTTP endpoint uses and
the same use case underneath; only the transport differs. `/api/trpc` stays for
clients outside this app.

The reason is reversibility rather than preference. A tRPC client can be added
later on top of routers that already exist, and it costs a provider and a
hydration boundary to remove again. Until something needs a client-side cache or
a second consumer, the actions path adds no dependency and no wiring that gates
cannot see.

The Assistant's `sendToAssistant` is the one that calls a model, and the call
writes nothing to the books, only the time of the message it counts. The browser
holds the conversation and sends it, the proposed entries and generated screens
included, with its calendar day. A conversation too large for a Server Action's
1 MB body is not sent. The action parses it against
`assistantConversationSchema`, which bounds it, and the use case checks access,
refuses a message or a conversation over its limit, rebuilds what the model
receives, counts the message, and calls the model port up to 4 times before it
answers, all within 60 seconds, sending back an answer whose proposal or
generated screen it refuses. The count is one transaction that locks the User's
`assistant_access` row, so parallel messages are counted one after another: a
single conditional insert lets them pass the limit. Before that it takes a key
share lock on the `users` row, the order User deletion locks them in, or
counting and deleting at once deadlock. It answers a reply, never a redirect or
a refresh, so the conversation stays on the page. Pressing `Edit` on a card
reads the chart, the Titles and the entry form mode through `loadCardBooks`, a
Server Action, so the page itself reads the Assistant's state alone. Saving in
the entry form sends nothing: the browser checks the Proposed entry by the
domain's rules against that chart, and `Post` checks it again.

An entry the model proposes is either a new one, given whole, or one that
replaces a card, which gives only what changes. The use case fills the rest from
the card as the request holds it, by the Account ids the browser sent, and checks
the filled entry as it checks a new one, so what the model does not name it cannot
undo.

With `ANTHROPIC_API_KEY` set, the model port is
`createAnthropicAssistantModel`, which calls Claude Haiku 5.5 at low effort with
both tools strict, their schemas derived from the contracts an answer is parsed
against. The instructions are fixed text. Everything else, the Accounts, the
User's words, and the earlier answers and cards the browser sends back and could
have forged, goes in one user message as JSON records marked as data, so no
text in it can start a record or reach the instructions. A call that fails is
tried once more at most, each try ends after 20 seconds, and the message's
60-second signal ends the tries and the wait between them. The 4 calls count
the answers asked for, so the SDK's retries are not among them. Each call logs
one line with its model, duration and outcome code, and nothing it sent or
received: `assistant.model_called` for a usable answer and
`assistant.model_failed` for one cut off, refused or off its schema, both with
the token counts. A call that got no answer has no token counts, logs the kind
of its failure (the name of the error caught, the code of its innermost cause,
and the HTTP status and error type, where there are any) and never its message,
as `assistant.model_failed`, `assistant.key_refused` or
`assistant.credit_spent`. A refused key (401 or 403) and spent credit (402, the
spend cap's error code, or a 400 whose message says the credit balance or a
usage limit is reached, which is all Anthropic gives to tell it from a bad
request) are `error` lines and an Alert. Every other failure is a `warn` line,
which counts towards no Operational event.

The use case hands each try it refuses, with what the model answered and why, to
an optional `onRefused`. The app leaves it unwired, so no refused answer is
logged or kept; the evals alone wire it (`docs/DEPLOYMENT.md`, "The evals").

The Assistant's other action, `postProposedEntry`, is what `Post` on a card
sends. The model takes no part, and the use case checks access before it posts
through Post entry with the card's Request key. A reply that leaves an Entry in
the books revalidates Entries and Entry search.

`useFormStatus` and `useActionState` cover pending state and form errors, so a
client component that needs them needs nothing installed.

The actions that keep a Collapsed group, `keepCollapsed` for the Income
statement, Assets and liabilities and the Budget page, or a Chart view,
`keepShownTrendLines` for the Assets and liabilities trend and
`keepShownIncomeTrendSeries` for the Income statement trend, call `refresh`
from `next/cache` when the choice was kept. On back and forward the router
restores a page from its own cache, so without the refresh a visit with a query
shows its groups or trend series as first rendered, not as last chosen; a visit
with no query asks again. When nothing was kept there is no newer choice to
read, and a refresh could replace the page as the User left it with a missed
section or a redirect to sign-in. The refresh does not remount a group or a
trend chart, so each, while mounted, follows the value it is given: when that
differs from the one it was last given, it takes the new one, and a choice made
on another device is taken up the same way. While a save it sent is unanswered,
it records the given value as the last given and does not show it, then or when
the answer comes: a visit with no query asks again after each kept choice, and
that answer can predate the next toggle. A refused or failed save ends the wait
too. The read that follows a kept save brings the choice, and after a refused
one the page stays as toggled, with one accepted limit: when a second toggle is
made before the page has taken up the refresh that follows the first save, and
only the second save is refused or fails, the page falls back to the choice last
kept. A User who leaves and returns before the save has finished sees the earlier
state until the save and that read have finished.

`keepShownAccountTrend`, the Chart view of the Account trend, is the one that
does not call `refresh`, kept or not: the render it would bring reads the daily
figures again. The page's memory does what the refresh did
(`apps/web/components/account-trend-choice.ts`). It holds whether the panel was
last shown open and what the saved choice is last known to be, which a kept save
sets, as a newer render does, and a refused or failed one leaves. A newer render
that differs from that known choice was chosen elsewhere and is taken up, so a
panel stays as pressed after a save that failed. Each render of Entry search
also marks its id as soon as its shell is on screen, before the trend has
arrived: a page marked no later than the last press or answered save is drawn as
the panel was last shown, while a newer one says for itself. While a save is
unanswered, every page is drawn as last shown and none sets the known choice, so
a User who searches again before the save has finished sees the panel as
pressed, kept or not. One page can still show the earlier choice: one read
before a save was kept whose shell comes on screen after the answer. The next
render of it takes the kept choice up.

A read is not a write. Entry search and the four reports -- the Income
statement and its trend, Assets and liabilities and its trend -- each have a
`GET` form, so what it asks for travels in the URL's query and the page reads it on the render
path: a search or report is reloadable, bookmarkable and walkable with the back
button, and no Server Action is involved. Each is Next's `Form`, so a submit is
a client navigation to that URL, without prefetch, and the submit button's
pending state is React's form status, which the router's transition drives.
Their markup is a native `GET` form, so a report's form can be submitted before
hydration, while the Entry search form is held until then ("Held until
hydrated").

The Budget page's `Budget period` form is a `GET` of the same kind, carrying a
range of months as `from` and `to`, as the two trends' do; `budget.report` takes
that range and sums each Account's Budgets month by month. Its plan is a page of
its own at `/budget/plan`, carrying one `month`, and saving it is a write,
through the Server Action `saveBudget`.

Six reads are the exception, because only the browser knows today: the server
has no clock that is the User's calendar day. A visit with no query to the Budget
page shows the browser's month, one to Entry
search searches the last month, one to the Income statement shows the calendar
month holding the browser's day, one to Assets and liabilities shows the
browser's day itself, and one to either trend, of the Income statement or of
Assets and liabilities, shows the months up to the browser's; each leaves its
URL as it is. The trend of the Income statement does the same for a query that
holds a valid `unit` and neither `from` nor `to`, showing the browser's months
in that unit. The page checks the
session itself and sends a signed-out visit to sign-in, then the browser
computes what to ask -- `defaultSearchRange` for Entry search, `calendarMonth`
for the Income statement, the day alone for Assets and liabilities,
`defaultTrendRange` for both trends, the day's month as both ends of a range for
the Budget page -- and fetches the answer through a Server
Action, `searchDefaultRange`, `showDefaultRange`, `showDefaultDay`,
`showDefaultTrendRange`, `showDefaultIncomeStatementTrendRange` or
`showDefaultPeriod`. The action parses its argument as any action does and
calls the same procedures as the render path: `entries.search`,
`entries.incomeStatement`, `entries.assetsAndLiabilities`,
`entries.assetsAndLiabilitiesTrend` or `entries.incomeStatementTrend`, either
with `charts.view`, or `budget.report`. The six pages share
`useDefaultAnswer` for this. When Entry search repeats that search for the
same range after a change and it fails, the Entries already shown stay and the
list rereads them; the Section error is for a range never answered. Only an
absent query, or that `unit` alone, is defaulted: one that is present but empty,
malformed or repeated is refused on the render path. An empty From or To in Entry search's
query is not such a case: it is no bound on that end. Pressing Search or Show
puts the range or day into the query, and from there the page reads it on the
render path as above.

The Account trend is drawn from the render path, which reads its daily figures
only while the panel's Chart view has it expanded. Collapsed, the section takes
whether any Entry matches from the search the results make for the same request
(`searchOfRequest`). An expanded panel that has no figures asks for them through
the Server Action `readAccountTrend`, whether or not a choice was kept: one that
was pressed open, one restored as open from a render that brought none, and one
left open by a failed save once an Entry changes. It draws the `answer` its
render brought, or else what it asked for, which it keeps in its own state, so
collapsing and expanding it again reads nothing. Both belong to one render: the
next one, as after an Entry is edited or deleted, replaces the first and drops
the second, and a panel that is collapsed then reads on its next opening. A
failed read is dropped on collapse.

The lists that load a page at a time are the other exception: the Entry log
loads and rereads through the Server Actions `loadEntryLog` and
`rereadEntryLog`, and Entry search through `loadSearchPage` and
`rereadSearchPage`. Each parses its cursor and, for Entry search, its Search
criteria, calls `entries.log` or `entries.search`, and answers loaded or failed
to the shared paged list. Its rules are in a
pure module, `apps/web/components/paged-list-state.ts`, and the component makes
the reads and draws. An Entry dialog that has to close on the result asks the
list, through `useWatchListRead`, before it runs its action, and closes when a
page served since then has been read, successfully or not. It waits outside the
action's transition: the refreshed page does not commit while that is pending.

A date preset is the same `GET`. The browser computes each preset's range from
its own day with the preset functions of `@repo/core/entries`, and choosing one
fills From and To and submits the form, so the range lands in the query exactly
as if the User had typed it and pressed Search.

A Period step is that `GET` too. A step that moved a range by days adds
`step=days` to the query, which changes only how the next step is worked out,
never the range shown. A step alone writes it, so any other submit drops it.

## How a page loads

A signed-in page appears at once and its sections fill in as their data
arrives. A page that reads data follows these rules, and a new one is built the
same way.

- **Sign-in first.** The signed-in layout checks the session and redirects a
  signed-out request to sign-in before anything renders, on a full page load and
  on a client navigation that enters the signed-in pages from outside them. A
  navigation between signed-in pages does not render the layout again, so there
  the page's own check or its sections' reads redirect, and a page that makes no
  read has to check for itself. A page whose return path carries a query
  redirects by that check or those reads with the query, so the User comes back
  to the same one. A signed-out full page load never reaches a Suspense
  boundary, so it never sees data or an error.
- **Shell immediately.** The page heading and every section that needs no data
  render without waiting. A form whose fields come from the URL's query alone
  renders from it, normalised by a pure function such as `periodOfQuery`, and
  does not wait for the read it asks for. A form that also needs data, as the
  entry form needs the chart of accounts and titles and the Entry search form
  needs them for its account choices, has its own Skeleton and does not wait
  for what stands below it. What stands below either form does wait for it
  (below).
- **One boundary per data dependency.** Each section that waits for data has a
  Suspense boundary, whose fallback is that section's Skeleton, and an error
  boundary, and `LoadingSection` pairs the two. The exceptions are the entry
  form on Entries and the search form on Entry search with a query ("Keyed by
  query"). Each has an error boundary of its own, around the form alone, but its Suspense boundary
  also holds what stands below it, the Entries list or, on Entry search, the
  Account trend, for a query that names an Account, and the results, each of
  whose `LoadingSection` sits inside it, and falls back to the form's Skeleton
  and the Skeleton of the Entries list or of the results. React
  cannot reveal the inner boundary before the outer one, so the list or the
  results are never shown before the form, which does not wait for them, and a
  failed form does not hide them. A form's height can depend on what its
  Skeleton cannot know, so without this its arrival would move what a User can
  already see. The Account
  trend's slot is an exception too: a Suspense boundary of its own, falling back
  to the heading's Skeleton, waits for the saved choice and holds the
  `LoadingSection` that waits for the figures, so the Skeleton drawn there is
  that of the panel the choice asks for. Boundaries follow data
  dependencies, not components: the Entries page has one for the entry form and
  one for the Entries list, Settings one per section, a report one for the
  report, the Budget page one for its period and one, on its own page, for the
  plan. The figures of one report come from one read and sit in one boundary,
  so a total never disagrees with its rows.
- **Skeleton and failure.** The Skeleton is drawn in the section's own frame
  (`docs/DESIGN.md`, "Skeleton") from the shared blocks in
  `apps/web/components/skeleton.tsx`, beside the section it stands in for. A
  section that throws shows one shared message and `Try again`, which refreshes
  the route, in its own place; the rest of the page keeps working. A visit with
  no query to a report, the Budget page or Entry search asks a Server Action
  from the browser, and where that fails `Try again` does not refresh the route:
  it remounts the attempt by `key`, which asks the action again. Entry search's
  first read of the settings, accounts and titles is not such a failure: its
  `Try again` refreshes the route. The pending
  state of that button is that of the React transition the retry runs in, which
  the shared Section error component starts around whatever retry it was given,
  so no code of ours sets or clears it; the remount takes the button away with
  its commit, and the Skeleton shows at once. Where the failure is ordinary
  output, the alert stays mounted through the retry, so the same transition
  counts the attempt that keys it, and a read that fails again inserts it anew.
  The other failures mount a new Section error. A read that fails after an
  action of a section's dialog replaces the section, that dialog included, so
  `SectionErrorBoundary` holds outside the boundary whether such an action is
  awaiting its read, and only then does the Section error focus `Try again`.
- **What was shown stays.** The entry form, the Entries list, the search form
  on Entry search with a query, the Entry search results, Entry search with no
  query and the Assistant page do not let a failed read reach the error
  boundary, which would unmount what they show and whatever was typed there.
  `readSection`, in `apps/web/server/section-read-request.ts`, throws Next's
  own redirects on, logs any other failure as `request.failed` and answers that
  the read was missed. That line matches the request-error hook's but for the
  `digest`, and Next prints no error of its own for it. `KeptRead` holds the
  last data it was given and counts each miss as a missed refresh, on which the
  paged list rereads what it shows and the Frequent entries list says it may be
  out of date. The two forms show what they were last given, with nothing said.
  The Section error shows when nothing was given yet, on a first visit or a new
  query, and when a render is missed while the Entries list shows no Entry. On
  Entry search with no query only the Settings, accounts and titles go through
  `readSection`. The search is a Server Action: its failure is thrown, reaches
  the request-error hook, and is handled in the browser without reaching the
  error boundary.
- **A report's failed read is a render.** A report asked for with a query, the
  Budget page's period and its plan and the Account trend of Entry search
  included, reads through `readSection` too and answers a miss with the Section
  error as ordinary server output, so `Show`, or `Search` on Entry search, with
  the same query replaces it with whatever is read next. Thrown to the error
  boundary it would stay through that press: its navigation changes neither the
  pathname nor the key, so only the boundary's `Try again` would clear it.
- **Keyed by query.** A result boundary on a page that takes a query carries
  `key={JSON.stringify(query)}`, so a changed filter shows the result's
  Skeleton instead of the previous result. A report's form sits outside it and
  is keyed by what it shows -- the day of Assets and liabilities, the period of
  the Income statement, the range of either trend, the period of the Budget page --
  so after going back or
  forward its fields match the report; on a visit with no query it is keyed by
  today. The Entry search form waits on data: with a
  query, one Suspense boundary keyed by the query, whose fallback is both
  Skeletons, holds the form, then the Account trend, for a query that names an
  Account, and the Entry search results, each in a `LoadingSection` of its own,
  keyed by the query too ("One boundary per data
  dependency" says what that order gives). The Account trend waits for its
  saved choice in a Suspense boundary of its own, outside its `LoadingSection`,
  whose fallback is the heading's Skeleton alone, so neither the form nor the
  results wait for the choice. Once it is read, the `LoadingSection` falls back
  to the Skeleton of the panel as chosen. The
  router commits only the latest navigation, which is
  why an older response never overwrites a newer one.
- **Shared reads are memoised per request.** A read that more than one section of
  a page makes goes through React's `cache`, as `settingsOfRequest`,
  `chartOfRequest` and `titlesOfRequest` do in
  `apps/web/server/signed-in-read-request.ts`, so splitting a page into
  boundaries adds no database reads.
- **Held until hydrated.** A form that would lose what a User types before
  hydration, because React puts back the value it holds, is held whole until
  then: `HeldUntilHydrated` marks its content `inert` in the server's HTML and
  drops that, and its loading indicator, once the browser has hydrated it. The
  indicator's 300ms delay is CSS, so it works before any JavaScript runs. The
  entry form, the Entry search form, the Budget plan and the Assistant's message
  field are held. A form that
  keeps its text, as the Contact page's does, and one whose only typed fields are
  dates or months, as the report forms and the Budget period form are, are not. If the JavaScript never loads, a held form stays
  held.
- **Drawn for the days it can be.** The server does not know the browser's day,
  so until the browser has hydrated it, the entry form on Entries offers the
  Accounts active on at least one day it can then be anywhere on Earth: from the
  calendar day at UTC-12 to the one at UTC+14, a range of two or three days. The
  range is read from the server's clock and handed to the form, so the server's
  render and hydration agree. An Account whose Active period starts or ends in
  or next to that range can still appear or disappear at hydration, and may then
  move what is below the form.
- **Nothing else.** No route-level `loading` file, which would replace the whole
  page on every navigation. No client fetching, polling or artificial delay:
  streaming happens inside the one request the navigation already makes. There
  are two exceptions. One is the Account trend expanded while it has no
  figures, which asks `readAccountTrend` for them ("How the browser
  writes"). The other is the visit with no query to a report, to the Budget
  page or to Entry search, which
  "How the browser writes" describes: the browser's day decides what to ask, so
  the heading and form render at once and the answer is fetched through a Server
  Action behind the same Skeleton.

The E2E build can hold a named section until a spec releases it, or fail it,
per request, so a spec asserts the Skeleton and the failure state without
sleeping (ADR-0035).

## Dates on the wire

`checkedAt` is a `Date` in `core` and an ISO 8601 string in `packages/contracts`,
and `toHealthStatus` converts between them, beside the schema whose shape it
produces. A contract describes what crosses a wire, JSON has no date type, and a
`Date` in a contract types the value as something the transport cannot carry:
over HTTP the client is handed a string while the type promises an object, and
nothing notices until the first `.getTime()`.

The conversion sat inline in the router until ADR-0003. Nothing in
`apps/web/server` that reaches the composition root could be unit tested without
mocking `server-only`, which throws outside a React server runtime -- so the one
piece of logic in the router was reachable by the E2E suite and by nothing else.
A test may mock it today only when it asserts the behaviour of the real wiring
(ADR-0003, amended); the router's logic still belongs where no mock is needed.

The alternative -- a superjson transformer that reconstructs `Date` on the other
side -- was rejected because it makes the contract type mean "correct for a
JavaScript client that shares this transformer" rather than "correct".

## Human review surface

Every pull request into `main` needs one approval. An agent cannot land anything
there alone -- a document, a gate, a dependency bump included -- and the place it
works unattended is a milestone branch.

Five paths are owned on top of that, and so is every Spec correction:

| Path                     | Why                                                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `packages/db/drizzle/**` | An applied migration is the one change a later fix cannot undo.                                                        |
| `packages/db/src/hand-written-constraints.sql` | The constraints the migrations create by hand that `schema.ts` cannot express. `pnpm db:constraints` applies it to the pushed database, so a change to it changes what the migrations are held to. |
| `.github/**`             | The gates, and the ownership list itself: how everything else on this page stops being a promise.                      |
| `stryker.config.ts`      | The coverage floor. One `!` line takes a file out of the only gate that requires it to be tested, and on a milestone branch nothing else would review that. ADR-0004. |
| `tolerated-mutants.json` | The Tolerated-mutant register. An entry excuses a survived mutant from being killed, and on a milestone branch nothing else would review that judgement. ADR-0034. |

`.github/CODEOWNERS` declares exactly these five: this table and that file are
the same list said twice, and `tools/gates/review-surface-gate.test.ts` fails
when they stop agreeing. They disagreed until ADR-0002, and what fell through
the gap was `e2e/`.

`e2e/` is owned by a check rather than a path: the `Spec correction` check fails
a Spec correction until the owner has approved its current head. A milestone's
first specs pull request is not one: the Driver reviews it against the Feature,
and it merges without the owner. A pull request into `main` is outside the
check, since it needs an approval anyway. ADR-0038. The check reads the reviews
when it runs, on the pull request's own events only. A review submitted or
dismissed starts `Spec correction recheck`, which reruns that same check run on
the head instead of adding a second `Spec correction` beside it: branch rules
keep judging the failed run from before the approval, however many later runs
of the same name pass.

Ownership does two different jobs depending on where a pull request lands. Into
`main`, where an approval is required anyway, it decides *whose*: a change under
an owned path needs the code owner's. Into `milestone/**`, where no approval is
required, it is the entire rule -- an owned path or a Spec correction is
reviewed, and everything else merges unattended, behind the gates. Both rulesets
require the code owner's review, so GitHub refuses the merge of an owned path
without it, on a milestone as on `main`.

Schema changes, auth and permission logic, money and `apps/web/server/container.ts`
were on this list and came off it. ADR-0002 says why, and ends the lint exemption
the composition root carried on the strength of being read by a person.

## How a criterion ships

A specification of a criterion the app does not yet meet lands before the
behaviour it describes. Such a spec can only be green after the behaviour
exists, so it needs somewhere to be red in the meantime, and that is a milestone
branch: one branch per Feature that states an acceptance criterion the app does
not yet meet, branched from `main`, named `milestone/<name>`. A Feature states
one or more criteria, and the specs of all of them land on it in one pull
request, those of a criterion the app already meets green on arrival. A Feature
whose every criterion the app already meets has no milestone: its specs go to
`main` green.

| Pull request                | Approved by | E2E    | Isolation |
| --------------------------- | ----------- | ------ | --------- |
| specs -> `milestone/x`      | the Driver, against the Feature | the Feature-specs advisory check on the pull request, red by design; the two advisory checks on the merge | e2e only |
| migration -> `milestone/x`  | the owner, as code owner of `packages/db/drizzle/` | as for a feature | no specs |
| feature -> `milestone/x`    | nobody      | the Feature-specs advisory check on the pull request, compared with the milestone; the two advisory checks on the merge | no specs |
| `main` -> `milestone/x`     | the owner, who bypass-merges it as a merge commit | as for a feature | exempt only from a head named `main` |
| `milestone/x` -> `main`     | the owner, like every pull request into `main` | green, required | exempt |
| specs -> `main`, for a Feature whose every criterion the app already meets | the owner, like every pull request into `main` | green, required | e2e only |
| spec correction -> `milestone/x` | the owner, enforced by `Spec correction` | as for a feature | e2e only |

A feature branch merges with no approval at all: what it may do was settled when
the spec was approved, and the one thing it must not do -- edit the spec -- is
checked rather than reviewed. A spec that turns out to be wrong is corrected in
its own pull request. On a milestone in progress it goes onto the milestone, a
Spec correction the owner approves; a spec of behaviour the app already has is
corrected in a pull request into `main`.

Nothing forces product code through this route. A pull request straight into
`main` is allowed and sometimes right -- a fix to a spec, a tooling change, a
fix with no criterion behind it. What stops a behaviour from arriving with no
specification is the approval on that pull request, not a rule about paths.

Every pull request onto a milestone is squashed, except a sync from `main`,
which lands as a merge commit. A squashed sync copies `main`'s commits without
making them ancestors of the milestone, and the first later edit to a file they
touched conflicts when the milestone meets `main`: `milestone/authentication`
did exactly that, over one ADR. The `milestone/**` ruleset therefore allows both
methods, and what squashes every other pull request is the Driver's
`gh pr merge --squash`, not the ruleset.

A sync is a pull request from a branch that has merged `main` into the
milestone. It usually carries `e2e/` beside everything else, so `Spec isolation`
fails it, and no approval clears that. The check exempts a head named `main`,
but `main` cannot be brought up to date with a milestone that has moved on, as
the ruleset requires. Exempting a branch by a `sync/` name would let any pull
request change a spec beside the code it judges. So the owner, the one bypass
actor on that ruleset, for pull requests only, reads the other required checks
and bypass-merges it. A milestone is synced only when it needs something from
`main`. Most need no sync at all: they branch from `main` and return to it soon.

A milestone carries its own migration. The schema change and its generated SQL
land on the milestone in a pull request of their own, after the specs and before
the Tasks that need the schema, and the owner reviews it because
`packages/db/drizzle/` is owned. The integration pull request then carries
specs, schema, migration and behaviour into `main` together, and "How a release
reaches Production" below keeps that behaviour from receiving traffic before
its migration is applied. ADR-0024.

Two milestones may each carry a migration at once. Drizzle's journal is linear,
so when one reaches `main` the other's migration is regenerated on its milestone,
in an owner-reviewed pull request of its own, before its integration pull
request opens: the conflict is never resolved inside the integration.
`docs/agents/migration-regeneration.md` has the procedure.

`tools/check-pr-isolation.ts` decides the isolation column from the pull
request's file list and the two branch names, and the `Spec isolation` job fails
when both sides moved. It reads a pull request, so it has no local equivalent
and `pnpm gates` does not run it.

The E2E column is the `E2E build` workflow: the suite against a production build
of the commit, run on every pull request into `main`, on `main` itself, on a
push to a `milestone/**` branch, and, as the Feature-specs advisory leg alone, on
a pull request onto a milestone. That leg is red by design while the behaviour
is unbuilt, and ADR-0002 does not let the specs block the milestone, so it is in
no ruleset. The push run lands as each Task merges, and it is advisory -- in no ruleset,
blocking no merge -- because no gate can tell a spec that is red by design from
one that regressed: the run reports, and the driver reading it judges, which is
a step in the `implement-issue` Skill's loop. The job brings a
`postgres:18-alpine` service of its own and migrates it first, so a spec that
writes is judged against the schema its own commit carries; the smoke runs
against deployed URLs are not merge checks and run the `@smoke`-tagged reads
alone. ADR-0012.

On a milestone push the workflow runs two advisory groups instead of the suite,
through `pnpm test:e2e:advisory <existing|feature>`
(`tools/run-advisory-specs.ts`), as five matrix legs and one result job. The
Feature specs are one leg. The existing specs are four legs, each a Playwright
`--shard` of the selection that judges nothing, and `e2e-build-result` judges
them together. Only the two checks in the table are read; a shard's own check
is not a verdict:

| Check | Runs | Read as |
| ----- | ---- | ------- |
| `E2E build (advisory, existing specs)` | every current spec file the merge-base already had, edited or renamed ones included, in four shards `E2E build (advisory, existing specs, shard n/4)` judged together by this check | a failure is a regression candidate |
| `E2E build (advisory, Feature specs)` | the spec files added since the merge-base | the Feature's progress: red until its Tasks land |

The command classifies by file, against the milestone commit's merge-base with
`origin/main` rather than `main`'s latest tree, so `main` advancing changes
nothing until the owner merges it into the milestone. A spec file added since
then is a Feature spec; one the merge-base had stays an existing spec when it is
edited, and so does a rename Git recognises, under its new name. A helper is not
a spec file and decides no group, and a test appended to an existing file runs
as an existing spec ("Writing a spec"). Each
run prints the classification, including the spec files removed since the
merge-base: no group runs them, and none counts as passing.

A pull request onto a milestone runs the Feature-specs leg alone, as `E2E build
(advisory, Feature specs)`, never as `E2E build`; the existing-specs leg does
not run there, and a pull request whose changed files all end in `.md` runs
nothing. It is in no ruleset and blocks nothing. Its job summary, and the output
summary of its check run, which `gh api repos/<repo>/commits/<sha>/check-runs`
returns without a job log read, compare each Feature spec with the milestone as
it stands, without building or running the base again: the baseline is the JSON
report in the `playwright-report-advisory-feature` artifact of the latest
completed push run of the workflow on the pull request's base branch
(`tools/find-advisory-baseline.ts`), and of no older run. The summary names that
run and its commit, and groups each test, per project, as turned to passing,
turned to failing, unchanged, other change, inconclusive, new (absent from the
baseline) or gone, with its state on both sides. A test that never ran, or was
interrupted when the run stopped, is `not run`: distinct from a deliberate skip
and from a failure, in the tally and in the comparison. A test that is `not run`
on either side, and present on both, is Inconclusive and never counts as turned
to passing or turned to failing; one absent from the other side is new or gone,
and counts as neither. The report of a push run that ran out of time is still
the baseline, and the summary says that baseline is incomplete; no older run
stands in. A Task that builds a behaviour shows its specs turning to passing;
none turned, or one turned to failing, is for the driver to read as a finding.
When that run kept no report, the lookup failed or the report cannot be read,
the summary says "no baseline" with the reason and lists every test as new: that
is not a pass, and no older run stands in for it. The term is this report's
alone; an unresolved merge-base is the failure below.

The comparison is read with one call and no job log, and it picks the latest run
after a rerun:

```bash
gh api repos/<repo>/commits/<sha>/check-runs --jq '[.check_runs[] | select(.name == "E2E build (advisory, Feature specs)")] | max_by(.id) | .output.summary'
```

It holds the comparison only once that check run's `status` is `completed`. To
wait for that, and for nothing else, poll the status of the same run, bounded at
30 minutes, which covers the leg's 20-minute budget and its queueing. The poll
exits non-zero when the bound is reached:

```bash
for i in $(seq 60); do
  s=$(gh api repos/<repo>/commits/<sha>/check-runs --jq '[.check_runs[] | select(.name == "E2E build (advisory, Feature specs)")] | max_by(.id) | .status')
  [ "$s" = completed ] && exit 0
  sleep 30
done
exit 1
```

The Feature-specs leg has a 20-minute budget and each existing-specs shard 35,
preparation included. Both run each test once with no retry, wait at most 10
seconds for an action (`actionTimeout`, a constant of `playwright.config.ts` for
every advisory run, so a spec for an element the app does not have yet fails in
10 seconds, not after the whole test timeout; the strict `E2E build` and the
liveness run keep their own), and keep the trace of a failed first attempt,
where the strict `E2E build` shards keep those of failed attempts and retries,
without DOM snapshots or screenshots (ADR-0006);
`fail-fast: false` keeps one leg's failure or timeout from cancelling another. A
leg checks out the whole history, which brings `origin/main`. A missing base
reference, an unresolved merge-base or a failed Git command fails the leg before
any test runs, and a run Playwright did not finish fails it too: none is a green
result. A group with no spec file is reported as skipped, green, and Playwright
is not started, since an empty selection would run the whole suite; with no spec
file added, every current spec runs as an existing spec. The Feature-specs leg
keeps the order a shard follows, Playwright's own limit of 15 minutes below its
step's 17 below its job's 20: a leg that runs out of time stops through
Playwright, still writes its JSON report, summary and artifact, and fails as
incomplete, naming the tests that did not run under "Not run tests"; the
existing-specs aggregate names them the same way, and a deliberate `test.skip`
or `test.fixme` stays skipped, by its annotation, even when the run stopped
before it. Once it finished, passing, failing or incomplete, it uploads its HTML
report, traces and JSON report as `playwright-report-advisory-feature`; a leg
its job cancelled uploads none.

The existing specs run in shards because one runner with two workers could not
finish the suite inside its budget as it grew. A shard runs `pnpm
test:e2e:advisory existing --shard n/4`: it computes the selection from the
merge-base, runs its share through Playwright's `--shard`, which splits by test,
and writes a blob report, judging nothing. A shard has the strict shards'
limits, Playwright's own of 28 minutes below its step's 30 below its job's 35,
so a shard that runs out of time stops through Playwright, still
writes its blob report and fails, where a job that ran out would be cancelled and
leave nothing. A shard uploads its blob report as
`advisory-existing-blob-report-n` whatever its run did, unless its step was
skipped. It judges nothing, but its step exits with Playwright's own status, so
its check goes red when a test in its share fails. That is not a second verdict:
only the aggregate is read, and it lists the same failures with the specs that
never ran.

`e2e-build-result` is the aggregate. On a milestone push it is named `E2E build
(advisory, existing specs)`, needs every leg and never skips. It checks out the
whole history, downloads the blob reports, and runs `pnpm test:e2e:advisory
existing --blobs <directory>`, which recomputes the selection on its own
checkout so that no shard vouches for its own completeness, merges the blobs
into the group's one HTML and JSON report, and judges them as a whole-group run
does: the tally, the failed tests, the specs `selected but never run` and those
`run but never selected`. With no blob report, or one it cannot read, the run is
incomplete and fails, and it judges whatever merged. It uploads the merged
report as `playwright-report-advisory-existing` and writes its judgement to the
output summary of its own check run, so the query above, with that name, reads
it. A failure in the listed tests is a regression candidate. A spec listed as
never run, whatever the reason -- a shard that timed out, was cancelled or never
reported -- and any test counted `not run` in the tally are inconclusive:
neither a pass nor a regression, and the check fails so it is never read as one.
A whole-group run, which is what `pnpm test:e2e:advisory existing` does locally
with no shard, needs no aggregation.

When a shard's test step, advisory or strict, passes 13 minutes, make the slowest
files cheaper or add shards: 13 is the maximum of 16 minutes of running time that
#1978 allows a strict run, less about 2.5 of preparation and merging. ADR-0006
declined six and eight shards, eight because by estimate it takes one pull request
to the account's limit of 20 concurrent jobs, so weigh that before adding any. No
automatic warning is built. To see where the time goes, the job summary of a strict run of `E2E build`, and of the
advisory existing-specs aggregate, shows each shard's test time, the slowest
marked, and the ten slowest spec files with their test counts and times.
`tools/e2e-time-summary.ts` writes it from the blob reports that arrived; it
changes no result and sends no alert.

Run 47681481253, a push of commit 8c404b8 to a temporary milestone branch
(82 existing spec files, no Feature spec), measured the sharding: the four
shards took 3m51s, 5m37s, 9m00s and 7m41s from start to finish, preparation
included, and the aggregate 27s. From the first shard's start to the aggregate's
end was 9m30s, and from the run's creation 9m40s. The
legs run concurrently and the aggregate starts after the last of them, so the
peak was five concurrent jobs, the four shards and the Feature-specs leg, with
the classification finished before any began. The account allows 20.

Every check name is distinct from `E2E build`, which is what the `main` ruleset
requires, because a required check's name must resolve to one run: a
milestone's last commit is both the tip of the branch and the head of the
integration pull request, so a shared name would put red advisory runs and the
green gate on one commit. Into `main` and on `main` the workflow runs the whole
suite with two retries, split by Playwright's `--shard` across four strict legs,
`E2E build (shard 1/4)` to `E2E build (shard 4/4)`: unsharded, a green run took
up to about 19 minutes, most of it the suite on two workers, and each shard
repeats only the few minutes of preparation. Each shard writes a blob report.
The second job, `e2e-build-result`, carries the required name `E2E build`: it
waits for every leg, merges the blob reports into the one HTML report
`playwright-report-build`, and fails unless every leg succeeded. It never skips,
since a skipped job reports a success under a name it never resolved, so on a
milestone event, which runs no strict leg, it takes a name of its own: the
aggregate above on a push, and `E2E build (advisory, nothing to merge)`, running
nothing, on a pull request onto a milestone. That second job is
the one exception to the legs coming from one matrix. Each shard has a 35-minute
budget: one that fails widely and retries each failure still has to reach
Playwright's final tally rather than be cancelled before it. Playwright stops a
shard's run itself after 28 minutes,
failing it and writing its tally and report, and its step has 30: a step that
runs out fails, where a job that runs out is cancelled, which shows no red and
sends no failure notification. A step killed at its limit writes no report, so
Playwright's own limit ends first. Every CI run of this workflow's specs, strict
or advisory, uses two workers, chosen by measurement (ADR-0006); a local run
keeps Playwright's default, and the liveness run sets its own. The server the
specs start keeps an idle connection open for 2 minutes longer than that
28-minute limit, because Playwright reuses kept-alive connections across tests
and a server closing one just as a request is sent fails that spec with a
connection reset. A shard also
stops once 10 of its tests have failed every attempt: a defect that breaks the
suite widely then shows red in a few minutes, with its tally and report, instead
of after the budget. A flaky test passes on a retry and does not count. Neither
limit applies to the Feature-specs leg, which must run every spec to compare it,
and a shard stops on no number of failures for the same reason; only its time
limit applies. The legs come from the
matrix rather than from jobs behind `if:`, because a skipped job still reports
a success under its name.

Required checks belong to a ruleset, and there are two: `main`, which requires
one approval, a code owner's where one applies, and seven checks -- `Gates`,
`Integration`, `Mutation testing`, `Gate liveness`, `Spec isolation`,
`E2E build` and `Migration upgrade`; and `milestone/**`, which requires the first five,
`Migration upgrade` and `Spec correction`, with
"Require branches to be up to date" on, and no approval except a code owner's
where one applies, allows squash and merge commits, and lets the owner bypass it
to merge a sync, for pull requests only. Both dismiss an approval once new
commits are pushed. A `Spec correction` pass can go
stale when a sibling's specs land, and the up-to-date requirement closes that.
ADR-0038.
That is how the suite is required on the trunk alone: it is a line in the first
of them and not in the second. ADR-0006.

Every required check, in both rulesets, is accepted from GitHub Actions only.
With "any source", GitHub's documentation says anyone with write access to the
repository, or a GitHub App allowed to write checks or commit statuses, can set
a check's state without the job running. What the source does not stop is a pull request adding a workflow of
its own with a job of the same name; that is a change under `.github/`, so it
needs the owner. Rulesets are repository settings rather than files, so no gate
here checks them.

A green suite does not prove a spec asserts anything, so `Gate liveness`, which
runs on every pull request, runs the specs against an empty page, in parallel
shards whose union it judges, and fails unless each one fails on a line of its
own. A spec that asserts nothing is caught on the pull request that lands it,
on the milestone or on `main`.

This is what "one PR per acceptance criterion" in `AGENTS.md` now means: one
milestone per Feature that states a criterion the app does not yet meet, one
specs pull request stating every criterion of that Feature, and as many feature
pull requests underneath it as the work takes.

## Writing a spec

The specs run in parallel against one database in `E2E build`, and a retry
writes again. So a spec that writes finds what it wrote by a value no other run
can have written, such as a memo carrying a fresh UUID, never by counting rows
or by position in a list. Where order is the subject, it reads position only
among the rows it wrote itself, after asserting how many there are. Which specs
may run against Production is the Smoke tag's rule (`docs/DEPLOYMENT.md`, `## Terms`).
ADR-0012. Which specs also run in mobile WebKit is the WebKit tag's rule (`docs/GLOSSARY.md`).
ADR-0029.

A spec of a criterion a milestone does not yet meet goes in a spec file of its
own, never appended to an existing one: the advisory run classifies by file, so
an appended test would be read as a regression rather than as progress.

Behaviour that several places share is stated in full at one representative
place, but only if the code shows that they share its implementation. Every other
place keeps one test that it is wired up, and tests of what differs there;
behaviour a place implements itself is stated in full there. Tests of criteria
the app already meets that share an expensive set-up are merged into one that
keeps every assertion; a spec of a criterion not yet met keeps its own file, as
above.

An absence is asserted only after a presence: after the list it would be
missing from has visibly rendered, or after the same question has been shown to
have an answer. An absence alone is satisfied by an empty or failed page. An
absence is asserted by role or structure; where only wording can do it, it
reuses the locator that proved a presence in the same test.

A spec pins exact wording only where the wording itself is the requirement, in
these three cases, for every Language alike:

1. a canonical term of `docs/LOCALIZATION.md`, or the product name;
2. a representative localization check: a few short labels per Language that
   prove the page is in it;
3. wording that an acceptance criterion of the Feature explicitly names as the
   requirement.

Any other message is asserted by its place and role, such as an alert or a
dialog, and by the facts the User must receive: a limit, an Account's name, a
day, the next step. Where no such fact tells one message from another, a short
key phrase does, defined once in a test helper, and changing that phrase remains
a spec change. Which kind of message is shown is told apart in English. Korean
and Japanese assert the document language, one of the representative labels of
case 2 and the language-neutral facts, and a difference in meaning that matters
in those Languages is named as a criterion. Specs do not import the message
catalogues, and production markup gains no message key.

A spec still finds a control by its role and accessible name, which a test ID
does not replace, and renaming that name stays a spec change (ADR-0002). A name
several spec files use lives in one helper. These rules on wording and names
bind a new spec and a spec being corrected; there is no sweep of the others.

A spec that writes three or more Entries through the form carries
`test.slow()`, because it spends most of its budget before it reaches what it
tests. The fixed threshold limits unnecessary extensions of the test budget:
hooks and waits outside the action timeout can still consume that budget in
`Gate liveness`. By default the liveness command uses four workers
(`E2E_LIVENESS_WORKERS`), a one-second action timeout for missing elements and a
two-second assertion timeout (`E2E_LIVENESS_EXPECT_TIMEOUT`); test timeouts
retain their normal budgets. It can run one shard (`E2E_LIVENESS_SHARD=i/N`,
evidence in `E2E_LIVENESS_EVIDENCE`), and `pnpm verify:gates:e2e:union`
judges the union of the shards against the collected inventory. In CI,
`Gate liveness` is the aggregate job over a plan that sets the shard count
(`LIVENESS_SHARDS`, four), a fixtures job and one leg per shard; it needs
them all, never skips, and fails unless each succeeded and the union of the
evidence of every leg holds. ADR-0006. The Playwright config sets
`captureGitInfo: { diff: false }`. On a pull request Playwright would otherwise
run `git fetch origin`, whose timeout leaves child processes holding the pipes
open, so a stalled network hangs the run. `tools/gates/e2e-liveness-command.browser.test.ts`
fails when a run made as on a pull request fetches.

## How a release reaches Production

A Production deployment, its Promotion and Current Production are three
different things, defined in `docs/DEPLOYMENT.md`, `## Terms`: a deployment can exist, built
and green, without receiving traffic. ADR-0024.

Vercel builds a Production deployment for every push to `main` through its Git
integration, and its Deployment Checks leave it unpromoted until three checks
pass on its exact commit:

| Check | Where | What it proves |
| ----- | ----- | -------------- |
| `Production ready` | job in `.github/workflows/ci.yml` | `Gates`, `Integration` and `Mutation testing` passed, the release sequence finished for this commit, and Current Production passed smoke on the resulting schema |
| `E2E build` | `.github/workflows/e2e-build.yml` | the whole suite, against a build of the commit on a database migrated with its own migrations |
| `Candidate Production smoke` | commit status from `.github/workflows/candidate-production-smoke.yml` | the `@smoke` specs, against the candidate deployment's own URL |

`Gate liveness`, `Spec isolation` and `Spec correction` stay merge checks and are not Deployment
Checks: a commit on `main` has already passed them. `Mutation testing` is a merge
check too, and runs again on the push to `main`, where the release sequence
waits for it.

**Migration ordering.** The release sequence,
`.github/workflows/production-release.yml`, runs once `Gates`, `Integration` and
`Mutation testing` pass on a push to `main`:

1. *Select.* The commit must still be `main`'s head, or the sequence stops and
   its `Production ready` fails.
2. *Migrate preview.* The shared Preview database is migrated, as a canary. An
   unset `PREVIEW_DATABASE_URL` fails.
3. *Recalculate pending migrations.* `tools/find-pending-migrations.ts`
   compares `packages/db/drizzle/` at this commit with the last commit the
   production database was migrated at, and treats every doubt as pending. The
   commit is checked against `main`'s head again, just before approval is
   asked.
4. *Apply migrations*, only when something is pending, in the
   `production-database` environment, after the owner approves. An unset
   `PRODUCTION_DATABASE_URL` fails.
5. *Smoke Current Production* on the new schema, with the specs of its own
   commit, against its fixed deployment URL: the deployment `PRODUCTION_URL`
   still routes to, the previous one. This runs when nothing was pending too.

`tools/production-release.ts` decides from those results whether the commit is
ready, and `Production ready` fails unless it is and step 5 passed. An
intentional no-migration skip and a skipped or failed prerequisite reach it as
different values, so a skipped `Apply migrations` is never read as success.

**Migration risk categories.** Every migration pull request is judged on this
scale, and the Driver names its category in `## Needs owner`, so the owner sees
the risk before reading the SQL. The categories change no approval rule:
`packages/db/drizzle/` stays owned (ADR-0038).

| Category | Changes |
| -------- | ------- |
| Additive | a new table; a nullable column; an index whose locking is acceptable |
| Classified by actual impact | a rename; a new constraint; an index with locking risk; a compatibility change |
| Owner required | a destructive change; a risky type conversion; a backfill or other data transformation; a financial recalculation; a change to user ownership or isolation |

An uncertain classification is owner-required. A change in the middle category
is judged by what it does to the data and to Current Production, and lands in
Additive or Owner required accordingly. Before an owner-required migration is
built, the owner agrees the data transformation, compatibility, failure
recovery and invariants.

**Data change declaration.** A migration that is meant to change data says so
in a JSON file, `packages/db/drizzle/declarations/<migration tag>.json`, beside
the migration and under the owned path, so the owner reviews it with the SQL
(ADR-0039). Per table, under `tables`, it states `addRows` (rows may be added,
which also allows a new table to hold rows), `removeRows` (rows may be removed)
and `changeColumns` (the columns whose values may change); each defaults to
nothing allowed, and any other property is refused. `Migration upgrade` applies
the declarations of every pending migration together, as a union. A difference
a declaration covers passes and is summarised in the report, naming the
declaration that covered it; a declaration that allowed a change which did not
happen is reported and does not fail. A file that is not valid JSON or does not
match this shape, or whose name is not a tag in the journal, fails the check.
A declaration travels with its migration, so a regenerated migration renames it
to the new tag (`docs/agents/migration-regeneration.md`).

**Migration safeguards.** The owner reviews every migration's SQL, because
`packages/db/drizzle/` is owned; that is not repeated below. The table lists what
else stands between a migration and a User's books without a person, and what
is missing, so relaxing that review waits on evidence (#1096). Each gap is a
Feature issue of kind `Infra`. "None" means nothing checks it without a
person.

| Safeguard | Current state | Gap |
| --------- | ------------- | --- |
| Upgrade from populated prior schemas | `Migration upgrade`, on every pull request: it migrates a throwaway Postgres with the base branch's migrations, seeds it with that commit's own `pnpm db:seed all` (seed and date under `## Seeding` in `docs/DEPLOYMENT.md`), then applies the pull request's pending migrations and fails when one errors or when the comparison of the books before and after rejects it (see "Data preservation") or leaves an Entry Unbalanced (see "Every Entry stays Balanced"). It also runs the base's repository integration tests on the head's schema (see "Compatibility with Current Production"). It passes at once when nothing under `packages/db/drizzle/` changes. `Integration` and `E2E build` still migrate an empty database. | None. |
| Data preservation | `Migration upgrade` records every table's row count and every row's values before and after the pending migrations (ADR-0039) and fails on a difference in row count or in a column the base and head snapshots agree on, naming table, key, column and both values; a removed or added row is named column by column. Rows are paired by the prior primary key; a table with no primary key or a changed one is compared by row count only. A table the base snapshot lacks fails when it holds rows after the migration. A column added, dropped or retyped is not compared. A difference a Data change declaration allows passes and is summarised with the declaration that covered it. | None. |
| Every Entry stays Balanced | The domain rejects an Unbalanced Entry when it is posted or edited. After the pending migrations, and only once the comparison of "Data preservation" passes (a failed comparison is reported alone), `Migration upgrade` runs `pnpm db:summarize` at the head, which reads every Entry of every Seed User and records, per Entry, whether the head's `domain/` finds it Balanced, with its debit and credit totals, in a JSON summary carrying a format version. The check fails naming every Unbalanced Entry, its Seed User and its totals, and no Data change declaration excuses one; a failure to run the command, or a format version the check does not know, fails it too. | None. |
| Account balances and Net worth, where a migration does not change them by design | `Migration upgrade` runs `pnpm db:summarize --date <the seeding reference date>` twice: in the base commit's worktree before the pending migrations, and at the head after them, each computing with its own commit's code, through `@repo/core` use cases, every Seed User's Account balance for every Account and the Net worth on the reference date and on the latest calendar day any of that User's Entries falls on. It runs once the checks above pass. The check fails on any difference, naming the Seed User, the Account or the day, and both values, unless a pending migration's Data change declaration sets `changesBalances`; a declared difference is summarised, and a declaration that changed nothing is reported. When the base commit has no `db:summarize` the comparison is skipped and the report says so; any other failure to summarise, or summaries of mismatched format versions, fails it. | None. |
| Referential integrity | Postgres enforces the foreign keys in `schema.ts`. `db:drift` compares `schema.ts` with the snapshots and `db:check` checks the journal and snapshots agree; neither reads a `.sql` file. `pnpm db:constraints`, a step of `Integration` and not part of `pnpm gates`, builds two empty databases in a throwaway Postgres, one migrated with the migrations and one pushed from `schema.ts`, reads each one's primary keys, foreign keys with their referential actions, unique and check constraints, not-null columns and indexes from the catalog, and fails naming every difference, every extra or missing constraint and every constraint that is not valid. A constraint the migrations create by hand that `schema.ts` cannot express is restated in `packages/db/src/hand-written-constraints.sql`, which the command applies to the pushed database. `pnpm verify:gates:constraints` proves in `Gate liveness fixtures` that a migration dropping a foreign key fails it. | None. |
| User isolation | Per-method `*.integration.test.ts` over `userId` (ADR-0021), on a database migrated from empty. Across a migration, `user_id` and the foreign keys that lead to it are columns like any other in the comparison of "Data preservation", so a row moved to another User fails it, and only a Data change declaration covering the difference (a `user_id` column, a foreign key column that leads to it, or rows removed and added) allows one. | None. |
| Compatibility with Current Production | `Migration upgrade` also runs the base commit's `packages/core` repository integration tests, which are the repository adapters' `*.integration.test.ts` files, user isolation tests included, against a throwaway Postgres migrated with the head's migrations, extra migrations included. It runs whenever a migration is pending, whatever the comparison and the Entry balance check concluded, and needs only a successful base checkout and install. A failure names the step and carries every failed base test and its error. The base's user-removal test (ADR-0040) covers only the tables its own `schema.ts` declares and the database also has, so a table the migration adds or drops passes this test (a dropped table the base code still uses still fails that table's own repository tests); at the head the same test fails a declared table with no seeded row. No declaration excuses a failing base test: a migration that breaks one is split into expand and contract migrations. The base commit approximates the previous deployment (the milestone for a pull request onto it, `main` for an integration pull request), as the "Upgrade from populated prior schemas" row already does for the books. `pnpm verify:gates:upgrade` proves in `Gate liveness fixtures` that a backfilled NOT NULL column with no default on a table the previous code inserts into fails it. Step 5 of the release sequence, and the smoke seams below, remain. | None. |
| Recovery | "Rollback and incidents" in `docs/DEPLOYMENT.md`; "Restoring the production database" there, with its snapshot rule for Owner required migrations and its last rehearsal. | None. No restore point beyond the 6-hour window for a migration that was not Owner required is an accepted risk, as that section says. |

**Status tracking.** Migration state is recorded apart from Promotion. A
successful `production-database` deployment, which GitHub writes when `Apply
migrations` succeeds, is the durable record of the last migrated commit, and
step 3 of every later release reads it. It is written before the compatibility
smoke or any Deployment Check runs, because a failure there cannot undo the
DDL: the next release sees the migration as applied rather than pending.

**Release concurrency.** The `release` job in `ci.yml` holds the concurrency
group `production-release` and queues rather than cancels, so a migration that
started, or is waiting for approval, is never cancelled by a newer push. The
queued runs behind it are coalesced to the newest commit: each rechecks
`main`'s head before touching a database, so only the newest does anything, and
it recalculates what is pending after the running release has finished. An
older commit's `Production ready` fails, so its Production deployment is never
promoted.

**Three smoke seams.** Each runs the same read-only `@smoke` specs, signed in
as the Smoke User and past Deployment Protection with the bypass secret:

| Seam | Target | Triggered by | On failure |
| ---- | ------ | ------------ | ---------- |
| Compatibility | the fixed URL of the deployment `PRODUCTION_URL` routes to, still the previous Current Production | step 5 of the release sequence | `Production ready` fails, nothing is promoted |
| Candidate | the Production deployment's own URL | Vercel's `vercel.deployment.ready` event, once `Production ready` passes on the event's SHA | the `Candidate Production smoke` status fails on that SHA |
| Post-Promotion | `PRODUCTION_URL`, the new Current Production | Vercel's `vercel.deployment.promoted` event | reported; the owner decides, nothing rolls back |

The candidate and post-Promotion runs check out the SHA their event carries, so
a newer `main` commit can never satisfy an older deployment's check. Each skips
an event for another environment, such as a Preview's, and fails one with no
environment or no valid SHA rather than smoking the default branch.

**Version binding.** Each seam runs the specs of the commit the deployment it
tests was built from, never a newer one, so a Feature's new `@smoke` spec is
never asked of the deployment it replaces. A deployment names itself: `health.get`
carries its Deployment identity, `{ id, commit, url }`, from Vercel's
`VERCEL_DEPLOYMENT_ID`, `VERCEL_GIT_COMMIT_SHA` and `VERCEL_URL`, `null` where
they are unset, without touching the health status. `tools/production-release.ts`
reads it and fails on every doubt:

- *Compatibility.* The production domain and the fixed URL it names must report
  one deployment. The run installs that deployment's commit in a `git worktree`
  and smokes its fixed URL, while the release commit orchestrates. The domain
  is asked again afterwards: a change discards the result and repeats the run
  once against the new deployment, and a second change fails.
- *Candidate.* The event's URL must report the event's SHA before it is smoked.
- *Post-Promotion.* The production domain must report the promoted SHA. A
  mismatch fails the run, but the domain is smoked anyway, so the incident
  comes with its evidence.

A deployment that reports no identity, as one built before this existed, fails
the compatibility run, so its successor is held back. ADR-0024.

Force Promote cannot be taken away by repository code, so the rule for it lives
in `docs/DEPLOYMENT.md` with the rest of operating a release. Preview
deployments share one Preview database that only `main` migrates, and are best
effort: nothing above reads them.
