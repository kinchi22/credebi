# Credebi

Full-stack web app for double-entry bookkeeping.

**Status: Phase 0 complete.** The pipeline is built and every gate is verified
alive. No product feature code exists yet beyond the `health` slice, which is a
pipeline probe rather than a feature and should not be deleted.

## Requirements

- Node.js, at the version in `.nvmrc` (`nvm install` reads it)
- pnpm 11.28.13 (`corepack enable` uses the workspace pin)
- Docker with Compose v2+ (local Postgres only; not needed to build or test)
- `git`, `jq` and `openssl` with `-addext` (OpenSSL 1.1.1+ or LibreSSL 3.1+) on PATH, for `pnpm verify:gates`

## Getting started

```bash
pnpm install
cp .env.example .env
pnpm db:up                     # local Postgres in Docker, waits until healthy
pnpm build
pnpm dev                       # http://localhost:3000
```

`/` shows the Landing page, and `/api/trpc/health.get` should report `postgres`
reachable.

`health.get` answers without a *reachable* database too: the probe reports
`postgres` as unreachable and the status degrades rather than erroring. That is
deliberate: a healthcheck must not fail because a probe did.

The smoke run against Production says so out loud instead of accepting it. The
spec that calls `health.get` asserts `healthy`, so a deployment whose database
is down fails that run while its pages still render. ADR-0020.

`DATABASE_URL` itself is not optional. It is validated on the first request, in
`apps/web/server/env.ts`, and a missing or malformed one fails that request
instead of degrading -- no probe can tell an unset variable from an outage, so
the two are separated here. ADR-0005.

### Migrations

```bash
pnpm --filter @repo/db db:generate   # schema change -> new migration
pnpm --filter @repo/db db:migrate    # apply to the database in DATABASE_URL
pnpm db:drift                        # fails if the schema has no matching migration
```

Generated SQL is committed in the same PR as the schema change that caused it.
`pnpm db:drift` regenerates into a scratch copy and fails if that would produce
anything new, so a schema edit cannot reach main without its migration. Every
integration run applies the committed migrations to its container with the same
command a deployment uses, so a migration that will not apply fails in CI rather
than during a deploy.

`packages/db/drizzle/` is currently just an empty journal. Phase 1 adds the
first migration alongside the acceptance criterion that justifies the table.

### Local database

```bash
pnpm db:up      # start, wait for healthy
pnpm db:down    # stop, keep data
pnpm db:reset   # stop, DESTROY the volume, start again
```

It listens on host port **5433**, not 5432, so it does not collide with another
project's Postgres. Data lives in a named Docker volume, so `db:down` keeps it
and only `db:reset` throws it away.

`.env` is the single source of configuration: `docker compose` interpolates it
when starting the container, and `pnpm dev` / `pnpm --filter @repo/db db:*` load
it through Node's built-in `--env-file-if-exists`. No dotenv dependency.
It is gitignored; `.env.example` holds the placeholders.

## How the app is wired

A page is a React Server Component that calls a tRPC procedure in-process
through `createCaller`, with no HTTP hop. Writes go through Server Actions in
`app/**/actions.ts`, which call the same procedures and then invalidate what
they made stale. `/api/trpc` exists for clients outside this app; nothing in
`apps/web` uses it.

Contracts are JSON-safe: an instant crosses as an ISO 8601 string and becomes a
`Date` only inside `core`. See "Dates on the wire" in `docs/ARCHITECTURE.md`.

## Dependency updates

Enable the dependency graph, Dependabot alerts and Dependabot security updates in
GitHub's Advanced Security settings. The root pnpm workspace receives security
update pull requests. GitHub Actions receive individual weekly version updates.
A person reviews and merges each update after the required checks pass. Changes
to workflows require code-owner approval.

The frozen install keeps the seven-day release-age policy and version-specific
build-script approvals in force. For a security update, check that the lockfile
diff changes the vulnerable dependency path reported in the advisory.

## Gates

Run in this order; any failure blocks a merge.

| # | Command                      | What it enforces                                      |
| - | ---------------------------- | ----------------------------------------------------- |
| 1 | `pnpm typecheck`             | TypeScript strict; `any` forbidden; no deep imports    |
| 2 | `pnpm lint`                  | Boundaries matrix, layer purity, no-throw, ASCII-only, no inline copy |
| 3 | `pnpm dep-cruise`            | Cycles, orphans, layer violations in the module graph  |
| 3b| `pnpm db:drift`              | Schema changed without a migration                     |
| 3c| `pnpm db:check`              | Migration journal is consistent                        |
| 4 | `pnpm test:unit`             | Vitest over `packages` and `apps`, no IO               |
| 4b| `pnpm test:integration`      | Adapters against a real Postgres (Docker required)     |
| 5 | `pnpm test:mutation`         | Stryker over domain, application, contracts and the testable half of `apps/web/server`; break threshold 90. The only coverage gate. |
| 6 | `pnpm build`                 | Next build, including the `server-only` RSC boundary   |
| 7 | `pnpm test:e2e`              | Playwright against a production build; in CI, `E2E build` on every pull request into `main`, where the ruleset requires it |
| 8 | `pnpm jscpd`                 | Duplication threshold                                  |

`pnpm gates` runs everything in this table except E2E. A liveness script (see
"Gate liveness" below) is in it only when the check it proves is there, so it
leaves out these:

- `pnpm verify:gates:e2e`, which runs the specs against an empty page and fails
  unless every one of them fails: it needs a browser, and `pnpm test:e2e` is
  outside too.
- `pnpm verify:gates:e2e:union`: it judges the evidence of CI's shards.
- `pnpm verify:gates:upgrade`: it takes 3 to 5 minutes in CI, and
  `pnpm test:upgrade` is outside too.
- `pnpm verify:gates:constraints`: `pnpm db:constraints`, a step of
  `Integration`, is outside too.

E2E and `pnpm verify:gates:e2e` need browsers
(`pnpm exec playwright install chromium webkit`): a spec tagged `@webkit` runs in
mobile WebKit as well as Chromium (ADR-0029). CI runs them in `E2E build` and
`Gate liveness`. ADR-0006.

`pnpm gates` prints one line per step, and at the first failure only that
step's tail and the path of its full log; every step's output is under
`reports/gates/`. `pnpm gates:local` runs the same list without `pnpm test:mutation`
and `pnpm verify:gates:mutation`. CI covers both, except on a Markdown-only pull
request (`docs/agents/harnesses.md`): it mutates the same surface in shards that
the required `Mutation testing` job merges and judges, and `Gate liveness
fixtures` runs `pnpm verify:gates:mutation`.

`pnpm test:mutation:changed [--base <ref> | --file <path>...]` is not a gate, but it gives
the verdict CI's `Mutation testing` job gives (ADR-0042): it
prints the Change score of local work, committed or not, against the
merge base with `origin/main` (or `<ref>`), running Stryker over the changed
files only and writing `reports/mutation-changed/`. Stryker's own output goes to
`reports/mutation-changed/stryker.log`, not the console; the summary names that
file when Stryker ran, and a failed run prints the log's tail. It exits non-zero when
the run is incomplete or fails, or the verdict fails; a low File score fails nothing. `--file <path>`, repeatable
and never with `--base`, measures the named source files whole and prints their
File score instead, for a change to tests alone. ADR-0033.

CI runs one more check that has no local form. `Spec isolation` fails a pull
request that changes `e2e/` and anything else in the same change: the specs are
the requirements, they land before the behaviour, and editing one beside the code
it judges is how a failing requirement gets rewritten into a passing one. It
needs a pull request to read, so `pnpm gates` cannot run it.

Every pull request into `main` needs an approval, whatever it changes. Work
proceeds unattended on a milestone branch instead, one per Feature with an
acceptance criterion the app does not yet meet: the specs of every criterion the
Feature states land on `milestone/<name>` first and the Driver reviews them,
feature branches merge into it unreviewed, and a later change to the specs is a
Spec correction the owner approves, and it goes to `main` when the suite
is green. A Feature whose every criterion the app already meets has no
milestone: its specs go to `main` green, reviewed by the owner. See "How a
criterion ships" in `docs/ARCHITECTURE.md`, and ADR-0002.

### Unit tests

```bash
pnpm test:unit    # no Docker, no network
```

One project collects `{packages,apps}/**/*.test.ts`. A test sits beside the code
it covers, and `*.integration.test.ts` is excluded by name.

There are no component tests, so nothing here needs jsdom or a testing library:
`packages/ui` is presentational and the one client component is covered by the
E2E suite. A `*.test.tsx` file is therefore collected by no project, and
`pnpm verify:gates` fails it rather than letting it sit there never running --
which is the same check that catches a test file any other glob has stopped
matching. See ADR-0003.

`apps/web/server` is a special case: the composition root imports `server-only`,
which throws outside a React server runtime, so a test that imports a router or
the container needs a mock of it. Only a test that asserts the behaviour of the
real wiring, never the mock, may do that (ADR-0003). Logic that needs a unit
test goes somewhere that has one.

### Integration tests

Anything named `*.integration.test.ts` under `packages/*/src/**` runs against a
throwaway Postgres that `tools/postgres-container.ts` starts with
testcontainers, on the same `postgres:18-alpine` image docker-compose uses.

```bash
pnpm test:integration    # needs a running Docker daemon
```

The container is started by the suite rather than reused from `pnpm db:up`, so
the gate never depends on a developer having remembered to start the local
database, and a test can never point at a real one: the connection string
arrives as `TEST_DATABASE_URL` and nothing falls back to `DATABASE_URL`.

Repository and adapter tests belong here, not in `test:unit`. A mocked database
client only proves the adapter calls the methods it calls.

### Gate liveness

A rule that is written but not running is worse than no rule, because it buys
false confidence. `fixtures/` contains a deliberate violation of every rule, and
these commands assert each one still fails:

```bash
pnpm verify:gates            # lint, typecheck, dep-cruise, supply chain, and the test surface
pnpm verify:gates:build      # server-only, via a real next build
pnpm verify:gates:mutation   # Stryker threshold, via a mock-only test
pnpm verify:gates:migration  # migration drift, via an unmigrated schema change
pnpm verify:gates:upgrade    # migration upgrade, via migrations that lose data or break the previous code (needs Docker)
pnpm verify:gates:constraints  # schema constraints, via a migration that drops a foreign key (needs Docker)
pnpm verify:gates:e2e        # every E2E spec fails against an empty page (needs chromium)
```

They run in CI on every PR, under the one required check `Gate liveness`, which
aggregates a fixtures job and the shard legs of the E2E liveness run. See
`fixtures/README.md`.

## Supply chain

`pnpm-workspace.yaml` sets `minimumReleaseAge: 10080` (7 days): pnpm refuses to
install any package version published less than a week ago. Most malicious
publishes are caught and unpublished well inside that window, so the cooling-off
period turns them into a resolution that never happens.

Practical consequences:

- `pnpm add <pkg>@latest` resolves to the newest version that is already 7 days
  old. Exact pins on a fresh release fail to install; use a range instead and let
  the lockfile record the resolution.
- `pnpm install` reports things like `eslint 10.8.1 (10.9.0 is available)`. That
  gap is the policy working, not a stale lockfile.
- Postinstall scripts are denied by default. `allowBuilds` in
  `pnpm-workspace.yaml` lists the exceptions, keyed `name@version`, so a new
  version must be re-approved rather than inheriting trust. `onlyBuiltDependencies`
  and `ignoredBuiltDependencies` are the pnpm 10 spellings and pnpm 11 reads
  neither.
- To ship a same-day security patch, add the package to
  `minimumReleaseAgeExclude` and say why in the commit message. Keep the list
  empty otherwise.

CI installs with `--frozen-lockfile`, so the code that runs there is exactly the
code reviewed in the lockfile diff.

## Agent harnesses

This repository is worked from an agent harness -- Claude Code or Codex -- under
the working agreement in `AGENTS.md`. Both read the same rules;
`docs/agents/harnesses.md` maps every concept that agreement names to the
mechanism each harness gives you.

Six skills from [`mattpocock/skills`](https://github.com/mattpocock/skills) are
part of the workflow:

| Skill | Invoked by | For |
| ----- | ---------- | --- |
| `grill-with-docs` | the owner, by hand | refinement, first: interrogating a Feature until it is understood |
| `to-spec` | the owner, by hand | refinement: publishing the Feature's spec |
| `to-tickets` | the owner, by hand | refinement: opening the Tasks under it |
| `tdd` | the `implement-issue` loop | building a Task test-first |
| `code-review` | the `implement-issue` loop | reviewing what comes back |
| `pr` | the `implement-issue` loop | writing a pull request's body |

They are deliberately **not vendored** here. A committed copy of someone else's
MIT skill set is a second source of truth that no gate can check against
upstream, and it freezes the version silently; left where it is, a fix upstream
arrives without any work here. The cost is that a clone is not self-contained,
which is what the rest of this section is for.

**Claude Code needs no install step.** `.claude/settings.json` is committed, and
its `enabledPlugins` entry turns the set on for this repository, so the six are
there the first time a session opens the clone.

**Codex takes one command**, once per machine, because it has no committed
equivalent of `enabledPlugins`:

```bash
npx skills@latest add mattpocock/skills --global --agent codex \
  --skill grill-with-docs to-spec to-tickets tdd code-review pr
```

Then check where they landed: `ls ~/.agents/skills` should name the six.
`~/.agents/skills` is the user-level directory Codex scans, beside
`.agents/skills` in the repository and `/etc/codex/skills`. It is **not**
`~/.codex/skills`, which holds Codex's configuration and no skills -- and the
installer's own documentation lists `~/.codex/skills` as where `--global`
writes for Codex, which is why the check is worth running rather than trusting
either document.

Leave `--global` off and the installer writes into *this repository's*
`.agents/skills/`, next to the committed `implement-issue` stub. Codex would
read them there, but they would be vendored by accident, and `git status` would
be how you found out.

Nothing else about the clone changes, so there is no setup step to run
afterwards. The one thing upstream's setup asks for is already decided here:
the issue tracker is GitHub Issues and the project board, and a Task's
readiness is the board's `Status` field rather than a triage label -- see
`docs/agents/issue-tracker.md`, which says the Status replaces the
`ready-for-agent` label.

The project board is read and written only through the tracker tool,
`tools/tracker.ts`, which takes its token from `BOARD_TOKEN` and nothing else.
The token is the owner's own, because a GitHub App can be granted an
organisation's projects but not a user's: a classic personal access token with
the `project` and `read:org` scopes and nothing else, so it cannot approve or
merge. Without `read:org`, `gh` fails with `unknown owner type`. The token
expires; check both scopes when it is reissued.

An issue's Issue Type and `Kind` field are read and written through the same
tool, but with the environment's own authentication: the agent's GitHub App
token can read and write both on this repository, so `BOARD_TOKEN` needs no
further scope for them.

Locally, export `BOARD_TOKEN` from the shell profile. In a cloud environment,
add it as an environment secret. The board needs no `gh` wrapper: every other
`gh` and `git` call keeps the environment's own authentication. How a session
authenticates as the GitHub App is outside this repository.

## Documentation

- `docs/ARCHITECTURE.md` -- dependency matrix, layer rules, fixed decisions
- `docs/GLOSSARY.md` -- one canonical name per concept
- `fixtures/README.md` -- which fixture proves which gate
- `docs/DEPLOYMENT.md` -- Neon, Vercel and GitHub setup, migrations, environment variables
- `AGENTS.md` -- the working agreement: the rules for working here, read by every harness
- `CLAUDE.md` -- one line importing `AGENTS.md`, which is how Claude Code reads it
- `docs/agents/README.md` -- index of everything else an agent needs: the harness
  mapping, the issue tracker, and the Skill bodies
