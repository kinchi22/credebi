# Deployment

Production deployment, Promotion and Current Production mean what
`## Terms` below says, and are never used for one another. ADR-0024 records
why the release is built this way, and `docs/ARCHITECTURE.md`, "How a release
reaches Production", describes the sequence and its checks; this file is how to
set it up and operate it.

## Terms

| Term | Meaning |
| ---- | ------- |
| Production       | The Vercel environment `main` deploys to, against the production Neon project. Not "staging": there is none. Its data is disposable until the MVP ships. Never alone the name of a deployment: say Production deployment or Current Production. ADR-0024. |
| Preview          | A Vercel deployment for checking a selected commit, including one on `main`, against the one shared preview Neon project, which only `main` migrates. Best effort: never smoke-run and read by no gate, so one that needs an unmerged migration may fail at runtime. ADR-0024. |
| Production deployment | An artifact Vercel built for a `main` commit with the Production environment's configuration. It exists; it receives traffic only once promoted. ADR-0024. |
| Current Production | The Production deployment the production domains route to, and so the one receiving production traffic. It changes only by Promotion or a rollback. ADR-0024. |
| Promotion        | Assigning the production domains to a Production deployment, which makes it Current Production. Automatic once its Deployment Checks pass; after a rollback of Current Production it is done by hand. ADR-0024. |
| Force Promote    | Vercel's control for promoting a Production deployment past pending or failed Deployment Checks. Prohibited while a migration is pending or failed; allowed only as the emergency roll-forward under `## Rollback and incidents` in this document. ADR-0024. |
| Deployment Check | A check Vercel requires on a Production deployment's commit before Promotion. A Vercel setting, seen by no gate here; `docs/ARCHITECTURE.md`, "How a release reaches Production", lists them. ADR-0024. |
| Deployment identity | Which Production deployment answers: its Vercel deployment id, the commit it was built from and its own fixed URL, as the deployment reports them itself. A Smoke run that cannot establish it fails rather than guessing. ADR-0024. |
| Smoke run        | The Smoke-tagged specs against a deployed URL, at one of three seams: Current Production after a migration, a candidate Production deployment before Promotion, and Current Production after it. Each runs the specs of the commit the deployment it tests was built from, never a newer one, so a deployment is never held to a requirement it was not built to meet. Not a merge gate; that is `E2E build`. ADR-0006, ADR-0024. |
| Smoke tag        | `{ tag: '@smoke' }` on a spec, the allowlist the Smoke run filters by. Only a read may carry it: an untagged spec never runs against Production. |
| Smoke User       | The User the Smoke run reads Production as. It has no Identity, owns a fixed set of Entries, and its one Session is the `SMOKE_SESSION_TOKEN` secret. ADR-0021. |
| Operational event | Something that happened in a release in CI or in the Production app that the Owner should know about, sent to the Owner in Discord as one compact message. Best-effort: the authoritative record is GitHub Actions for CI and Vercel's logs for the app. |
| Alert            | An Operational event of severity `alert`: one that needs the Owner to act, such as a failed Production migration, a failed smoke run, a failed Deployment Check or a Production app that cannot reach its database. Sent to `#alerts`. Every other Operational event goes to `#events`: an `info` one is informational, such as a completed Promotion or a Registration, and a `warning` one, application-side only, is a record and not a call to act, such as a burst of refused authentication. |

## Connecting Vercel

Set up once, in the Neon, Vercel and GitHub dashboards; none of it can be
automated from the repo, and no gate here reads any of it.

### Databases

Two Neon projects, `credebi-production` and `credebi-preview`: Postgres 18,
AWS Asia Pacific (Singapore). They are separate projects, not branches of one:
a Neon branch starts with its parent's data and its roles' passwords.

- The app connects through the **pooled** URL, whose host ends in `-pooler`.
- The two migrate jobs connect through the **direct** URL, because a migration
  needs a session of its own rather than a transaction pooler.
- Every URL ends in `?sslmode=verify-full`, replacing Neon's default query.
  Neon's certificates chain to a public CA, so node-postgres verifies the
  server with no certificate configured here.

### Vercel project

1. Import the repository. **Root directory** `apps/web`, framework preset
   Next.js, build and install commands at their defaults.
2. `DATABASE_URL`, marked Sensitive: the production pooled URL for Production
   only, the preview pooled URL for Preview only, nothing for Development. It is
   required, not optional: a deployment without it answers its first request
   with a 500 rather than rendering a degraded page. ADR-0005.
3. Function region `sin1`, beside the databases. The Node.js major
   version comes from `engines.node` in `apps/web/package.json`, which overrides
   the project setting. Vercel reads no `engines` outside the root directory.
   `.nvmrc` pins the version for local development and CI, and `verify:gates`
   fails when the two name different major versions.
4. Deployment Protection stays at Vercel's Standard Protection. Generate a
   Protection Bypass for Automation secret and store it as the GitHub
   repository secret `VERCEL_AUTOMATION_BYPASS_SECRET`.
5. Git integration: a push to `main` creates a Production deployment. The
   project's `apps/web/vercel.json` disables automatic deployments for every
   other branch, including names containing slashes, when the pushed commit
   contains that configuration. Existing branches without it are out of scope
   and need no synchronization or project-wide block. Keep the Production branch
   set to `main`. This must be the only Vercel project
   connected to the repository. A second one posts its builds to the same GitHub
   deployment and under the same `Vercel` status, so its result replaces this
   project's on the commit.
6. Repository-dispatch events: enable delivery of `vercel.deployment.ready` and
   `vercel.deployment.promoted` to the repository. The first starts the
   candidate smoke, the second the post-Promotion smoke.
7. Deployment Checks, for Production: require `Production ready`, `E2E build`
   and `Candidate Production smoke`. Automatic production-domain assignment
   stays on; these checks are what hold it back, and no Vercel token is needed
   to promote. The picker offers the commit status `Candidate Production smoke`
   beside the check runs. Do not select `Test candidate deployment`, the job
   that publishes it: a repository-dispatch run's check run lands on `main`'s
   head at the time, not on the candidate's commit, so a newer commit's run
   could satisfy an older deployment's check.
8. System Environment Variables: keep "Automatically expose System Environment
   Variables" on. `health.get` reads `VERCEL_DEPLOYMENT_ID`,
   `VERCEL_GIT_COMMIT_SHA` and `VERCEL_URL` from them to report the Deployment
   identity, and without it every compatibility run fails closed.

No setting chooses pnpm. Vercel reads the major version from `packageManager`
and installs with its own pnpm 11.x, so the pnpm 11 settings in
`pnpm-workspace.yaml` apply; the minor version can differ from CI's. The build
log confirms it: ``Detected `pnpm-lock.yaml` version 9 generated by pnpm@11.x
from package.json#packageManager``. Do not set `ENABLE_EXPERIMENTAL_COREPACK`:
Vercel turns Corepack off again for this repository, because the root `turbo`
range starts below 2.1.3, and prints a warning.

**Plan.** The project is on the Hobby plan. Instant Rollback there reaches
only the immediately previous Production deployment, so once a later
deployment has been promoted, the deployment that was Current Production before
the damaging migration's release is out of Instant Rollback's reach. The
dashboard does offer Promote on a Production deployment two or more back on
Hobby, with a confirmation dialog and no upgrade prompt. The owner stopped at
the dialog, so the promotion itself is not observed. On Pro, Instant Rollback
reaches any earlier Production deployment.

Production's data is disposable until the MVP ships. Wipe the production
database before its first real use.

### GitHub

- Environment `production-database`: deployment branches `main` only, the owner
  as required reviewer, secret `PRODUCTION_DATABASE_URL`.
- Environment `preview-database`: deployment branches `main` only, no reviewer,
  secret `PREVIEW_DATABASE_URL`.
- Environment `assistant-evals`: the owner as required reviewer, every branch,
  secret `ANTHROPIC_API_KEY` ([The evals](#setting-up-the-run-on-github)).
- Repository variable `PRODUCTION_URL`: the production domain, with scheme,
  e.g. `https://example.com`. Not a secret.
- Repository secrets `VERCEL_AUTOMATION_BYPASS_SECRET` and
  `SMOKE_SESSION_TOKEN`, and the variable `SMOKE_SESSION_EXPIRES_ON`
  ([The Smoke User](#the-smoke-user)).

### Turning the checks on

On a project that promotes automatically today, bring the release path in
without blocking every Promotion on a status that does not exist yet:

1. Enable the ready and promoted repository-dispatch events (step 6 above).
2. Set `PRODUCTION_URL`.
3. Merge the repository side while automatic Promotion still runs unchecked.
4. On one real push to `main`, confirm that `Production ready`, `E2E build` and
   `Candidate Production smoke` all appear on the commit.
5. Require them as Deployment Checks (step 7 above).
6. Verify one push with no migration end to end: its Production deployment stays
   unpromoted until the three checks pass, is promoted, and the post-Promotion
   smoke run passes against `PRODUCTION_URL`.

Vercel matches the three checks by name, and no gate here reads its list.
Renaming the `Production ready` or `E2E build` job, or the status context
`Candidate Production smoke`, holds every later Promotion until the Deployment
Checks name the new one.

### What runs against a deployment

The specs' merge check does not involve Vercel: `E2E build`, in
`.github/workflows/e2e-build.yml`, runs them against a production build inside
CI. ADR-0006. That job brings its own `postgres:18-alpine` service container and
migrates it before the suite, so the specs are judged against the schema the
commit carries and a spec that writes has somewhere disposable to write.
ADR-0012.

The read-only `@smoke`-tagged specs (`--grep @smoke`) run against a deployment
at three seams: Current Production after migration
(`.github/workflows/production-release.yml`), the candidate at its own URL
before Promotion (`candidate-production-smoke.yml`), and the production domain
after Promotion (`promoted-production-smoke.yml`). A spec that writes stays
untagged and runs in `E2E build` only: Production becomes the owner's real
books, and these jobs hold a deployment bypass secret rather than a database
credential, so they could not clean up after themselves. The tag is a claim a
person makes and no gate checks it, so the Driver's review of the
specs is where a wrongly tagged write is caught.

Each run tests a deployment with the specs of the commit it was built from,
and first makes the deployment name itself through `health.get`'s
`deployment` field. ADR-0024.

The compatibility run asks `PRODUCTION_URL` for its Deployment identity, then
asks the fixed URL it reports the same, and fails unless both name one
deployment. It checks that deployment's commit out in a `git worktree`,
installs it, and smokes the fixed URL with that commit's specs, so a spec a
newer commit adds is never asked of it. Then it asks `PRODUCTION_URL` again. If
the answer changed -- a Promotion or an Instant Rollback during the run -- the
result is discarded and the run repeated once against the new deployment; a
second change fails. A missing or malformed identity fails the run.

The candidate run starts on Vercel's `vercel.deployment.ready` event for a
Production deployment. It publishes `Candidate Production smoke` as `pending`
on the event's SHA, waits for `Production ready` on that SHA, checks that the
URL the event carries reports that SHA as its commit, checks the SHA out and
smokes that URL, then publishes `success` or `failure`. A Preview's ready event skips the run. An event with no environment
or no valid URL is published as a failure; one with no valid SHA cannot be
attributed and fails the run.

The post-Promotion run starts on Vercel's `vercel.deployment.promoted`
repository-dispatch event, which Vercel sends only when a Production deployment
becomes Current Production: previews, and Production deployments never
promoted, send none. It checks out the SHA the event carries -- a missing or
malformed SHA, or a missing environment, fails the run rather than smoking
the default branch -- checks that `PRODUCTION_URL` reports that SHA as its
commit, and tests `PRODUCTION_URL`. A domain reporting another commit fails the
run, but only after the smoke has run too. It publishes no status and changes
nothing.

Every URL tested sits behind Standard Protection's Vercel login.
`playwright.config.ts` sends the bypass secret as the
`x-vercel-protection-bypass` header whenever it is set. No smoke job uploads a
report, because a failed request's error text lists its headers: read a failure
in the job log, where GitHub masks the secret.

A green smoke run proves the production database answered. The spec that calls
`health.get` asserts the strict answer -- `healthy`, with `postgres` reachable
-- so a deployment whose database is unreachable fails the smoke run instead of
reporting a degraded status to nobody. That endpoint is the healthcheck; every
component added later reports through it, and `healthy` means all of them
answered. ADR-0020.

So a `DATABASE_URL` change needs no manual check: redeploy and read the smoke
run. The probe issues `select 1`, so it says nothing about migrations, and the
entries page spec is what covers the schema.

When something fails against the database, the deployment's runtime logs say
what. Each failure is one JSON line on stderr with an `event` --
`health.probe_unreachable`, `entries.search_failed`, `entries.save_failed`,
`entries.stored_entry_invalid` -- and, for a driver error, its `code`: a
SQLSTATE such as `42P01` (table missing), or a system code such as
`ECONNREFUSED`. A request that failed on the server can add `request.failed`,
with its `routePath` and the `digest` a 500 page shows; a failure that a Server
Action catches and answers, such as a failed load of more Entries, adds none, and
[Application-side events](#application-side-events) says which lines report it.
The `request.failed` line of the entry form, of the Entries list, of Entry
search's form or results for a query, of the Settings, accounts and titles of
Entry search with no query or of a report asked for with a query has no
`digest`, whether or not anything read before stays on screen: a failed first
visit logs the same way. The line of the search that Entry search with no query
makes, through a Server Action, has a `digest`. ADR-0018.

A connection the database drops while it is idle or held by a transaction
writes no line of its own, since no request has failed by the drop alone and a
connection code on an `error` line counts as `Database unreachable`; a request
it does fail is logged as above.

## Releasing

Every push to `main` is a release. Vercel builds its Production deployment at
once and promotes it when its Deployment Checks pass; `docs/ARCHITECTURE.md`,
"How a release reaches Production", has the sequence behind them.

**Nothing to migrate.** Nobody is asked anything. `Apply migrations` is skipped
as an intentional no-migration decision, and the release promotes itself when
its checks pass, except after an Instant Rollback
([After an Instant Rollback](#after-an-instant-rollback)).

**A migration is pending.** `Apply migrations` waits in the
`production-database` environment. Before approving, check that the migration
is the one reviewed on its milestone and that it is backwards compatible with
Current Production, which keeps serving on the new schema until Promotion.
When the migration is classified Owner required under "Migration risk
categories" in `docs/ARCHITECTURE.md`, take a manual Neon snapshot of the
production database first, immediately before approving. No gate checks that
it was taken. [Restoring the production
database](#restoring-the-production-database) says what it is for and what the
plan allows.
Approve, and the rest runs on its own. A rejected approval fails `Production
ready`; the migration stays pending, and the next push to `main` asks again.

The Production deployment is visible in Vercel as soon as it is built. Until
Promotion it is not Current Production, whatever its build status says.

A push that lands while another release is running waits behind it and is never
the reason that release stops: a migration that started, or is waiting for
approval, finishes. Of the pushes that queued meanwhile, only the newest
releases -- it recalculates what is pending once the running release is done,
so one approval covers every migration they carried. The older ones fail
`Production ready` and their Production deployments are never promoted. That
is expected, not an incident.

## Migrations

Migrations are applied to the production database by the `Apply migrations` job, on push to
`main`, after the gates and integration jobs pass and the Preview database has
migrated. They are deliberately not applied from the Vercel build: a build runs
for every preview and must never touch the production database, and Vercel
offers no hook that runs exactly once per Production deployment.

The job runs in the GitHub environment `production-database`, which accepts only
`main` and requires the owner's approval. It runs only when a migration is
pending: `Recalculate pending migrations` compares `packages/db/drizzle/` at
this commit with the last commit the production database was migrated at, which it reads from
the environment's successful deployments, and skips `Apply migrations` when
nothing there changed. Every doubt -- no successful deployment, a failed API
call, a commit git cannot compare -- counts as pending, so the cost of an error
is an approval request rather than a schema behind its code.
`PRODUCTION_DATABASE_URL`, the production project's direct URL, is a secret of
that environment rather than of the repository, so no other job can read it.

The successful deployment `Apply migrations` leaves in that environment is the
record of what the production database has applied. It is written when the migration
succeeds, before the compatibility smoke and before Promotion, so a failure
after it does not make the migration look pending again.

Two rules follow from how a release works, and no gate enforces either:

1. **A migration is carried by its milestone.** The Migration Task puts the
   schema change and its generated SQL on the milestone, in a pull request of
   its own that the owner reviews, and the milestone brings it to `main` with
   the behaviour that needs it. `docs/agents/issue-tracker.md` has the order.
2. **A migration is backwards compatible** with Current Production, which
   serves on the new schema from the moment the migration is applied until the
   candidate is promoted: add columns and tables first, remove them in a later
   release once nothing reads them.

When two milestones each carry a migration, the one that reaches `main` second
has its migration regenerated first: `docs/agents/migration-regeneration.md`.

## Preview

### Git deployment policy

`apps/web/vercel.json`, in the Vercel project's root directory, sets
`git.deploymentEnabled` to `**: false` with `main: true` as its only enabled
exception. The globstar covers nested branch names. Vercel permits deployment
when any matching rule is enabled, so `main` still deploys automatically.
An unspecified branch would deploy by default; the catch-all rule prevents it.
See [Vercel's Git configuration reference](https://vercel.com/docs/project-configuration/git-configuration).

This policy applies to pushed commits carrying the configuration. Existing
branches without it need no synchronization or project-wide block; #371 records
that adoption scope. Do not set `previewDeploymentsDisabled` for this change.

The Gates seam checks this policy for `main`, a simple branch name and nested
names. CI and local tests build and run independently of Vercel Preview; the
shared Preview database continues to migrate from `main` alone.

After adopting the configuration on `main`, verify the real Git integration:

1. Observe the adoption commit's automatic Production deployment in the
   Credebi project. Record its SHA, deployment ID and release runs in #374.
   Confirm `Production ready`, migration or its intentional skip, compatibility
   smoke, `E2E build`, candidate smoke, Promotion and post-Promotion smoke follow
   the existing release path.
2. Push a non-`main` branch containing this configuration, with a nested name
   such as `chore/preview-policy/verify`. Record its SHA and push time. Check the
   Credebi project's deployment inventory and Git integration activity after
   the event has been processed; confirm no automatic Preview was created for
   that SHA.
3. Record the observed result and inspection time in #374. A repository gate
   cannot prove Vercel's actual Git behavior; complete this verification before
   the one-time cleanup starts.

### Manual deployment

GitHub environment `Preview` is the single application Preview environment: it
gates the token-bearing job, holds `VERCEL_TOKEN`, and keeps the `Preview`
deployment history that Vercel's Git integration filled before #371.
`preview-database` is a separate environment for the database: the migration and
the seeding workflow.

1. Configure `Preview`: required reviewer `kinchi22`, deployment branch `main`
   only, administrator bypass disabled, self-review allowed.
2. Create a Vercel token scoped to the existing Credebi team
   `team_07kD2sI9Uk9JGYqpTxvJH1hz`. Register it directly in `Preview` as
   environment secret `VERCEL_TOKEN`; rotate it before expiry. No
   repository-wide `VERCEL_TOKEN` exists. Verify the saved reviewer, branch
   policy and secret name before the first request.

Run **Actions → Manual Preview deployment** from workflow branch `main`.
The source accepts this repository's branches or full 40-character SHAs
reachable from them, including `main`. Tags, PR numbers, pull request refs and
fork commits are unsupported; invalid targets fail without a fallback.

```bash
gh workflow run manual-preview.yml --ref main -f target=feature/example
```

Check the resolved full SHA in the resolution summary and waiting job name,
then approve `Preview`. Checkout and deployment use that frozen SHA even if the
source branch moves.

The workflow and its tooling always run from `main`, never from the target
branch: a branch that could change the token-bearing steps could misuse
`VERCEL_TOKEN` after approval. So the implicit deployment record GitHub would
write for the job is disabled (`deployment: false`), because it would carry
`main`'s SHA. After approval the deploy job creates the record itself through
the REST API, for the approved SHA as `ref`, with `auto_merge: false` so GitHub
merges nothing into it and `required_contexts: []` so a work-in-progress commit
with failing or pending checks is still recorded; the owner's approval is the
gate. The record goes `in_progress`, linked to the run, before Vercel deploys,
and an always-running final step sets `success` with the Preview URL, or
`failure` for a failed, cancelled or timed-out deployment. Only that job has
`deployments: write`, and only its Vercel step receives `VERCEL_TOKEN`.

A successful record marks earlier `Preview` records inactive, so the newest
successful Preview is the active one. GitHub does not know Vercel's 7-day
Preview retention: an active record can outlive the Preview it links to.

Each approved run requests a Preview deployment, including repeats and `main`,
using Vercel's default build cache. This workflow provides no Production,
Promotion or rollback path.

The workflow uses one exact `VERCEL_CLI_VERSION` for `vercel` and
`@vercel/vc-native-linux-x64`. It installs both with `--omit=optional` and logs
the CLI version before recording the deployment. [Workflow pin](../.github/workflows/manual-preview.yml)

The run summary shows the requested target, resolved SHA, status and successful
Preview URL. Build/deployment failures fail the workflow; inspect them in Vercel.
For adoption, record the run, reviewer settings, target, approved SHA, deployment
ID, Preview target and URL in #375. Confirm Vercel's `githubCommitSha` matches
the approved SHA after an owner-approved live request.

### Shared database

Preview deployments share the preview project that `DATABASE_URL` names in the
Vercel Preview environment. The release sequence migrates it on every push to
`main`, in the environment `preview-database`, which accepts only `main` and
requires no approval, before a Production approval is requested: a migration
that is going to fail has usually failed there first. `PREVIEW_DATABASE_URL` is
the preview project's direct URL, a secret of that environment, so no pull
request job can read it.

Preview is best effort. It carries what is on `main` and nothing else, so a
Preview of a milestone that carries a migration builds, and then fails every
request that needs the new schema, until that milestone reaches `main`. A
Preview build validates no environment either (ADR-0005). Nothing in the release
reads a Preview, so a broken one blocks nothing; fix it by landing the
milestone, not by migrating the shared database by hand.

## Missing configuration

A missing piece fails the release, or holds Promotion back, rather than being
skipped as success:

| Missing | What happens |
| ------- | ------------ |
| `PREVIEW_DATABASE_URL` | `Migrate preview` fails, so `Production ready` fails and nothing is promoted |
| `PRODUCTION_DATABASE_URL` | `Apply migrations` fails when a migration is pending; `Production ready` fails |
| `PRODUCTION_URL` | The compatibility smoke fails, so `Production ready` fails; the post-Promotion run fails too |
| The Deployment identity, or Vercel's system environment variables | The compatibility smoke fails, so `Production ready` fails; the candidate and post-Promotion runs fail too |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Every smoke run meets the Vercel login and fails |
| `SMOKE_SESSION_TOKEN`, or an expired one | Every smoke run fails its signed-in specs |
| The ready event | `Candidate Production smoke` never appears, and Promotion waits indefinitely |
| The promoted event | The post-Promotion run never starts. Nothing fails: check for its run after a Promotion |
| The Deployment Checks | Vercel promotes on build, ahead of any pending migration. Nothing in the repository notices |

The last two are silent. After changing Vercel's settings, watch one release
through to its post-Promotion run.

## Discord notifications

Release outcomes from CI, and failures and Registrations of the Production app,
reach the Owner in Discord as Operational events. CI sends its own from
`tools/discord-notify.ts`, which stays one file with no installed dependencies;
the app sends its own from the `operational-events` feature of
`packages/core`. Delivery is best-effort. GitHub Actions and Vercel's logs are
the authoritative records, and Discord history replaces no log.

### The Discord server

Use a server only the Owner belongs to, or a private `Operations` category in a
server that may later host a community. Create three text channels in it:

- `#alerts`: Alerts, which need the Owner to act. Set it to notify for all
  messages, so each one is a push notification.
- `#events`: informational Operational events and `warning` events. Leave it
  on the default.
- `#test`: the sample messages of the test workflow.

Make the category private: deny `View Channel` to `@everyone` on it, and let
only the Owner's role see it. Give no other role `View Channel`, `Read Message
History`, `Manage Webhooks` or `Manage Channels` on it. Create each webhook
under the channel's Integrations settings, one per channel, and copy its URL.

Before any public invitation, repeat these checks:

1. Open the server's role list and confirm no role other than the Owner's holds
   `Administrator`, `Manage Webhooks` or `Manage Channels`.
2. For each of the three channels, use "View Server As Role" with the lowest
   role a new member gets, and confirm none of them is visible and none shows
   message history.
3. Confirm the category's permissions are not synced from a public category.
4. Confirm the channel's Integrations list shows each webhook and only the
   Owner can open it.
5. Confirm no invite link or onboarding step grants a role that sees the
   category.

### Repository secrets

| Secret                        | Receives                              |
| ----------------------------- | ------------------------------------- |
| `DISCORD_ALERTS_WEBHOOK_URL`  | Alerts, to `#alerts`                  |
| `DISCORD_EVENTS_WEBHOOK_URL`  | informational events and warnings, to `#events` |
| `DISCORD_TEST_WEBHOOK_URL`    | the test workflow alone, to `#test`   |

They are repository secrets, not bound to the `production-database`
environment, because the smoke workflows run outside it. A webhook URL is a
credential: anyone holding it can post to the channel. A secret that is not set
makes the notifier skip with a notice, so a fork or an unconfigured repository
runs cleanly.

The app reads `DISCORD_ALERTS_WEBHOOK_URL` and `DISCORD_EVENTS_WEBHOOK_URL` as
environment variables of Vercel's Production environment, both marked
Sensitive; see "Application-side events" below.

### Rotating a webhook

1. In Discord, delete the webhook and create a new one on the same channel, or
   regenerate its URL.
2. Replace the repository secret with the new URL. For the alerts or events
   webhook, also replace `DISCORD_ALERTS_WEBHOOK_URL` or
   `DISCORD_EVENTS_WEBHOOK_URL` in Vercel's Production environment and
   redeploy: until then the app posts to the deleted webhook, and every
   application-side message of that severity fails with only a log line.
3. Run the `Discord test` workflow and confirm the samples arrive in `#test`.
   To rotate the alerts or events webhook, point the test webhook at the same
   channel for the check, or wait for the next real event.

### Catalog and severity

| Event                                  | Severity | Channel   |
| -------------------------------------- | -------- | --------- |
| Production migration failed            | `alert`  | `#alerts` |
| Candidate smoke failed                 | `alert`  | `#alerts` |
| Promoted smoke failed                  | `alert`  | `#alerts` |
| Release workflow failed                | `alert`  | `#alerts` |
| Deployment Check failed                | `alert`  | `#alerts` |
| Production migration awaiting approval | `info`   | `#events` |
| Production migration applied           | `info`   | `#events` |
| Promotion completed                    | `info`   | `#events` |

`Deployment Check failed` is sent by a job of its own in `e2e-build.yml` and in
`ci.yml`, for a push to `main` only, when the check did not succeed and the run
was not cancelled. A timed-out check counts as not succeeding. It is not sent
for `Production ready` when the release sequence failed, because its own Alerts
cover that, nor for a commit a newer push to `main` has superseded; when the
head of `main` cannot be read, it is sent.

`Candidate smoke failed` is not sent either for a candidate whose commit a newer
push to `main` has superseded: the release sequence skips that commit, so its
`Production ready` fails without a defect, and the newer candidate is smoked in
its place. The commit status is still published as `failure`. When the
candidate's commit or the head of `main` is unknown, the Alert is sent.

Pull-request CI and Preview send nothing, and neither does the smoke token
expiry, which stays a GitHub issue. Each message is one embed: the event as its
title, a colour per severity, the severity, the environment, a timestamp Discord
shows in the reader's own time zone, the short commit SHA where the caller knows
it, a one-line summary and links to the GitHub run and, where known, the
deployment. The notifier takes the commit only from its caller and never reads
the workflow's own commit, so a message names the commit it concerns or none. It
never carries a commit subject or a mention. The notifier refuses a summary or link outside that
shape, so no token, URL query, credential or free text from a commit reaches
Discord.

The notifier tries at most 3 times within 30 seconds, waits for `retry_after`
when Discord answers 429, and always exits zero: a failed delivery is a
`::warning::` annotation on the run, and a missing secret is a `::notice::`.
A release never depends on Discord.

The `Discord test` workflow, started by hand, sends a sample of every event in
the catalog to `#test` and to no other channel.

### Application-side events

The Production app sends an Operational event when it sees a failure worth the
Owner's attention, and for each Registration. Counts are kept in memory, per function instance, over a
sliding window.

| Event                      | Sent when                                                                       | Severity  | Channel   |
| -------------------------- | ------------------------------------------------------------------------------- | --------- | --------- |
| Database unreachable       | 3 occurrences in 5 minutes                                                      | `alert`   | `#alerts` |
| Stored data invalid        | the first occurrence                                                            | `alert`   | `#alerts` |
| Server errors              | 3 occurrences in 5 minutes                                                      | `alert`   | `#alerts` |
| Google sign-in unavailable | 3 occurrences in 5 minutes, or the first time Google refuses the app's credentials | `alert`   | `#alerts` |
| Message delivery failed    | the first occurrence                                                            | `alert`   | `#alerts` |
| Assistant refused          | the first occurrence                                                            | `alert`   | `#alerts` |
| Authentication refusals    | 20 occurrences in 10 minutes                                                    | `warning` | `#events` |
| User registered            | every occurrence                                                                | `info`    | `#events` |

`warning` is the severity of an application-side event that is a record, not a
call to act. It goes to `#events`, left on the default so that it is no push
notification, and its embed has a colour of its own. Refusals are a `warning`
because an outsider can provoke them with a request of their own. `info` is the
severity of an informational event, on the application side as in CI, and has the
colour the CI notifier gives it. The CI notifier's catalog keeps `alert` and
`info`, and `#events` receives both `info` and `warning`.

Each `error` line the app writes is classified in this order, the first rule
that applies deciding:

1. Not counted: a line marked `alreadyLogged` (its error was logged before, by
   an adapter or by an entry point below), a refused display choice
   (`accounts.collapse_refused`, `charts.change_refused`) and a failed Discord
   delivery (`operational_events.delivery_failed`).
2. A failed health probe is `Database unreachable`.
3. A failed call to Google (`auth.google_discovery_failed`,
   `auth.google_exchange_failed`) is `Google sign-in unavailable`, and a failed
   delivery of a Message to the owner (`message_to_the_owner.delivery_failed`)
   is `Message delivery failed`, whatever error they carry. Google refusing the
   credentials of the app (`auth.google_client_rejected`) is `Google sign-in
   unavailable` too, and sends on its first occurrence. Anthropic refusing the
   Assistant's key (`assistant.key_refused`) or its credit
   (`assistant.credit_spent`) is `Assistant refused`.
4. A connection error code is `Database unreachable` on an adapter line, and
   counts towards no event on a request-level line (`request.failed`,
   `trpc.procedure_failed`, `context.failed`, `mcp.request_failed`,
   `mcp.tool_failed`, `mcp.access_token_failed`, `oauth.token_failed`). Every
   adapter catches and logs its own database failure, so a connection error on
   a request-level line is a client dropping its own request, which an outsider
   could otherwise use to raise an Alert. A database failure that escaped its
   adapter would go uncounted; every database call in the adapters is inside a
   `try` for that reason. A single transient error, such as the database
   resuming from suspension, stays in the log.
5. A stored record that broke a rule (a `*.stored_*` line) is `Stored data
   invalid`.
6. Every other line is `Server errors`, so a new adapter failure is covered
   without registering it.

Where the app asks Google, the log says which of three things happened.
`auth.google_discovery_failed` and `auth.google_exchange_failed` mean an
outage: the app asked and got no usable answer from Google, whether it could
not be reached, did not answer in time, answered 5xx, or sent an answer that
was cut off or cannot be used. `auth.google_sign_in_refused`, a `warn`, means
Google answered and said no, or its answer failed validation: a refusal, as is
a callback the app turns away before it asks Google at all.
`auth.google_client_rejected`, an `error`, means Google itself refused the
credentials of the app: a usable answer below 5xx that names `invalid_client`
in its body or in its `WWW-Authenticate` challenge. It comes from that answer
alone. Nothing in a callback URL produces it, so nobody outside can send the
Alert, and a callback's own `error=invalid_client` is an ordinary refusal.

Each `warn` line is classified apart, and only three events count, as
`Authentication refusals`: a sign-in Google refused
(`auth.google_sign_in_refused`), a presented Access token that is not live
(`mcp.access_token_not_live`) and an `invalid_grant` answer from the token
endpoint (`oauth.token_invalid_grant`). Not counted: a User cancelling at Google
(`auth.google_sign_in_cancelled`), a model call that gave no usable answer
(`assistant.model_failed`), an MCP request with no token, which is logged
nowhere, and an expired Session, which is logged nowhere either. No refusal line
carries a token, an IP address or a User id. A `warn` line never counts towards
an Alert, and an `error` line never counts as a refusal.

Each `info` line is classified apart too, and only one is an event:
`auth.user_registered` is `User registered`. Sign-in writes it as soon as it has
created a User, before the Session is stored, with no field but the event name.
An existing User's sign-in writes none, and neither does the seeder. Any other
`info` line is no event, an `info` line never counts towards an Alert or a
refusal, and the same name on an `error` or `warn` line is no Registration.

An unexpected exception is logged once, at the entry point that sees it, and
counts once however many places it passes through: `trpc.procedure_failed` for
every tRPC procedure (over HTTP, or from a Server Action or page),
`context.failed` for a failed request context, `mcp.request_failed`,
`mcp.tool_failed` and `mcp.access_token_failed` for the MCP endpoint, and
`oauth.token_failed` for the token endpoint. An expected refusal (validation,
`NOT_FOUND`, signed out) logs nothing; a token that is not live, a refused
sign-in and an `invalid_grant` are the `warn` lines above. A failed render,
Server Action or route handler also reaches the request-error hook, unless the
app answers the failure itself, as described below. The `request.failed` line
of a render, a Server Action or a route handler, from the hook, and the one
`readSection` writes (below) carry the route template, such as
`/entries/search`, in `routePath`. The hook's line for a request that fails
before its page renders, such as a form with no boundary, carries the page's
file path instead, such as `/(app)/sign-in/page`. No line carries the real path
or query string. A failed read of the entry form, of the Entries list, of Entry
search's form or results for a query, of the Settings, accounts
and titles of Entry search with no query or of a report asked for with a query
("How a page loads" in `docs/ARCHITECTURE.md`), a first visit included, does
not reach the hook. The search on Entry search with no query is a Server
Action: its failure, the database not answering included, is thrown and reaches
the hook, and its line has a `digest`. A report visited with no query reads
through a Server Action too: what that action throws reaches the hook, but a
failure it answers as unavailable, such as the database not answering the read
of the report's figures, writes no `request.failed`, so the adapter's line is
the only one. A section read through `readSection` logs the same
`request.failed` itself, with the method, route type and render source worked
out from the request's headers. Two things are missing: the `digest`, and the
error Next prints itself, so no stack appears for the failure these sections
catch.

Some other Server Actions answer a failure themselves too, and what they answer
does not reach the hook. They are of two kinds:

- **Answers whatever is thrown.** A failure an adapter logged, such as the
  database not answering, has the adapter's line alone, and an unexpected
  exception has `trpc.procedure_failed` or `context.failed` alone. These are
  `Show more` and reading again what is already shown, on the Entries list and
  on Entry search, `Delete everything`, which deletes the User, and `Revoke`,
  which revokes a Connection.
- **Answers a domain error**, the database not answering included, and throws
  anything else on. A failure an adapter logged has the adapter's line alone,
  but an unexpected exception has `trpc.procedure_failed` or `context.failed`
  and then `request.failed` marked `alreadyLogged`. Such are saving, editing or
  deleting an Entry or an Entry template, moving an Entry template, changing
  Settings or the Chart of accounts, saving a Budget and sending a Message to
  the owner. Keeping an Account group collapsed and keeping a Chart view are of
  this kind too, and a domain error they answer also writes
  `accounts.collapse_refused` or `charts.change_refused`.

An action that throws the failure on, such as signing out, is of neither kind:
its failure reaches the hook.

`trpc.procedure_failed`, `context.failed`, `mcp.request_failed`,
`oauth.token_failed` and `request.failed` go through a logger built from the
two webhooks and the deployment alone, read on the first failure and never at import,
so a deployment whose other variables are missing or invalid still reports them;
`mcp.tool_failed`, `mcp.access_token_failed`, sign-in's `auth.user_registered`
and every line an adapter or a refusal writes (`mcp.access_token_not_live`,
`oauth.token_invalid_grant`, the Google lines) need a valid environment. The
hook takes the same logger, so it shares the counts and the suppression of the
process; where there is no request scope it awaits the send, bounded by the
3-second timeout, and an error there never replaces the original one.

Suppression is a property of each event. `User registered` has none, so every
Registration is sent; a message lost to Discord's rate limit is logged as a
failed delivery. For every other event, after an attempt to send, delivered or
not, the event is suppressed for one hour in that function instance, so an outage does not flood the channel and a
Discord outage does not cause a retry per error. The next message says how many
occurrences were suppressed. Suppression is per event, so Google refusing the
credentials of the app, which is `Google sign-in unavailable`, sends nothing of
its own within an hour of an Alert for that event, and the next message counts
it. Two instances may each send the same event, and a
restarted instance forgets its counts.

Sending runs after the response, through Next's `after()`: one attempt, a
3-second timeout, no retry. A failure to send is logged as
`operational_events.delivery_failed` and never reaches the request or counts
towards an event.

Each message is one embed in the shape the CI notifier uses, with the count and
window, the number suppressed, the log event name, the route template or page
file path of a failed request (never a real path or query string), the error's
class name and code, a note that logs are kept for one hour, the short commit
SHA and the deployment link. An `info` message carries no count, window or note
about the logs, which are for a failure. A message never carries an error message, a URL, a real
path, an id or any User data, and mentions are disabled.

Only Production sends. Set `DISCORD_ALERTS_WEBHOOK_URL`, for Alerts, and
`DISCORD_EVENTS_WEBHOOK_URL`, for warnings and informational events, in Vercel's Production environment,
marked Sensitive, and redeploy: sending is on. Either works without the other;
with one missing, events of its severity are not sent. Remove them and
redeploy: sending is off. An unset or malformed value (not an `https://`
Discord webhook URL) turns off its own channel and fails no request. Preview, local
development and E2E runs send nothing even when they are set.

To check delivery without causing a failure, run `pnpm alerts:sample` with
`DISCORD_TEST_WEBHOOK_URL` set in `.env`. It sends a sample of every
application-side event, `warning` and `info` ones included, to `#test` through the app's
own delivery code, and prints the severity of each.

### Troubleshooting

- **No message, and no annotation.** The step's condition did not hold, or the
  step did not run. Read the run on GitHub: it is the record.
- **A `::notice::` that a secret is not set.** Set the repository secret it
  names.
- **A `::warning::` that Discord answered 401, 403 or 404.** The webhook was
  deleted or regenerated. Rotate it as above.
- **A `::warning::` that Discord answered 429 or 5xx, or did not answer.** A
  Discord outage or rate limit. The message is lost; read the run on GitHub.
- **A `::warning::` that an event or a field is outside the allowed shape.** The
  caller named an event outside the catalog or passed free text. Fix the caller; the notifier is right to refuse.
- **Messages in `#test` but not `#alerts`.** The test webhook works and the
  alerts secret does not. Compare the two webhooks' channels.
- **A request-failure Alert whose route is not named.** The message carries the
  route only when the failure came through a request; an adapter failure names
  its log event instead.
- **No `warning` in `#events` during a burst of refusals.** Fewer than twenty in
  ten minutes stay in the log alone. Otherwise check that Production has
  `DISCORD_EVENTS_WEBHOOK_URL` and was redeployed since, and that the value is
  the webhook URL of `#events`. It is separate from the alerts webhook, so
  either can be missing alone.
- **No application Alert during an outage.** One or two errors stay below the
  threshold and remain in the log alone. Otherwise check that Production has
  `DISCORD_ALERTS_WEBHOOK_URL` and was redeployed since, that the value is the
  webhook URL of `#alerts`, and Vercel's logs for
  `operational_events.delivery_failed`, which holds the reason. Logs are kept
  for one hour on the Hobby plan, and an Alert read late may have none left.

### The Owner's response to an Alert or a warning

- **Production migration failed.** The migration may be half applied. Read the
  run, then follow "Rollback and incidents"; do not approve another release
  until the database state is understood.
- **Candidate smoke failed.** Promotion is blocked and Current Production is
  untouched. Read the smoke run, fix forward or revert, and push to `main`.
- **Promoted smoke failed.** Current Production is failing. Roll back with an
  Instant Rollback, as "Rollback and incidents" says, then investigate.
- **Release workflow failed.** The pipeline itself broke, so a release may be
  stuck or unverified. Read the failed job and re-run it once the cause is
  fixed.
- **Deployment Check failed.** `E2E build` or `Production ready`, named in the
  message, failed on the head of `main`, so Vercel holds Promotion. Open the
  run. Rerun a transient failure, such as a package mirror answering 403;
  otherwise fix forward with a new push to `main`. A rerun that fails again
  sends another Alert, and `Promotion completed` is the only sign of recovery.
- **Database unreachable.** Production could not reach its database three times
  in five minutes. Open Vercel's logs at once, since they are kept for one hour,
  and search for the log event named in the message. Check Neon's status and
  the project's state, then `/api/trpc/health.get`. There is no recovery message:
  one instance cannot know that the others have recovered, so confirm it
  yourself.
- **Stored data invalid.** A stored record broke a rule the app keeps, so a
  User's books may be damaged. Open Vercel's logs at once and search for the log
  event named in the message; it names the kind of record. Do not edit data
  until the cause is understood, and follow "Rollback and incidents" if a recent
  release wrote it.
- **Server errors.** Three `error` lines in five minutes, for no cause that has
  its own event. One request can write several, so the count is of lines, not of
  requests. A burst of malformed requests from outside (a form with no boundary
  sent to `/sign-in`, an unterminated body, a malformed header) can raise it
  with nothing broken. Read the message: a form with no boundary shows the log
  event `request.failed`, the error `TypeError` and a page's file path such as
  `/(app)/sign-in/page`, the same every time. A real failure more often names
  an adapter or an entry-point event, or an error class and route that vary,
  and the full line in Vercel's logs says which. The event is then suppressed for an hour in that
  instance, so a real failure in that hour sends nothing there. Search the logs for the log event and the
  route in the message. When the failures began with the latest release, roll
  back with an Instant Rollback, then investigate.
- **Google sign-in unavailable.** Users cannot sign in. The log event in the
  message says why. `auth.google_discovery_failed` or
  `auth.google_exchange_failed`, three times in five minutes: Google did not
  give a usable answer (discovery failed, the token endpoint answered 5xx, or
  its answer was cut off or cannot be used). Check Google's status, then try signing in
  yourself. `auth.google_client_rejected`, the first time: Google answered
  `invalid_client`, so `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` in Vercel is
  wrong or was rotated. Replace it and redeploy. A callback the app refuses before it asks
  Google, and any other complete answer that says no, are refusals, not this
  Alert.
- **Authentication refusals.** A `warning` in `#events`, not an Alert: twenty
  refusals in ten minutes, a record rather than a page. It may be someone probing, an MCP client
  whose Access token or refresh token no longer works, or Users failing to sign
  in. Search Vercel's logs for the log event named in the message and look at
  how it varies. A client that retries an `invalid_grant` forever is broken, not
  hostile; revoke its Connection if it is yours. Nothing needs undoing.
- **Message delivery failed.** A Message to the owner could not be delivered, so
  a User tried to contact you and you did not receive it. Check Resend's status,
  its API key and the verified sender in Vercel, and read the logs for the
  reason. The Message is not kept.
- **Assistant refused.** Anthropic refused the Assistant's calls, so no User
  gets an answer; the rest of the app works. The log event in the message says
  why. `assistant.key_refused`: Anthropic did not accept the key (401: revoked,
  expired or mistyped) or did not permit the request (403), so check the key
  and its workspace in the Console and replace it, as "The Anthropic key" says.
  `assistant.credit_spent`: the organization's credit, or a spend limit of the
  workspace or the organization, is used up. Requests stop until the next
  monthly credits arrive or the limit resets, or you raise the limit; to stop
  offering the Assistant meanwhile, remove the key. Do not buy credit or turn
  on auto-reload to clear the Alert unless you mean to spend money. A model the
  key cannot use is answered 404, which is a warning in the logs
  (`assistant.model_failed`) and no Alert.

## Dependency audit

`.github/workflows/dependency-audit.yml` audits the lockfile on `main`,
development dependencies included, every Monday at 00:00 UTC. GitHub may start a
scheduled run hours late. To run it by hand, after a fix or a newly published
advisory:

```bash
gh workflow run dependency-audit.yml
```

It is not a check on any pull request, uses only the workflow's own token and
only detects: nothing is fixed, overridden or dismissed. `tools/dependency-audit.ts`
keeps two issues, each a Bug that it recognises by a hidden marker in the body
and by its own authorship, so keep the marker.

**`Vulnerable workspace dependencies`** is open while an advisory of Moderate
severity or higher affects the lockfile. Work it as a Bug: update or override the
dependency, checking the reported patched range against the advisory, which can
omit a fixed release. The pull request goes to `main`. A run after the findings
change rewrites the marked section alone and comments what changed, so notes
written outside it survive. The highest severity sets its Priority -- Critical
`P0`, High `P1`, Moderate `P2` -- and a later run raises it and never lowers it.
A run with no finding closes the issue. Closing it by hand while a finding
remains opens a new one on the next run.

**`Weekly dependency audit failed`** means three attempts gave no usable result,
so nothing is known about the dependencies; the findings issue is left as it
was. Read the linked run, fix the cause or wait for the registry, and run the
workflow again. The next successful audit closes it.

When the body says the Issue Type or Priority could not be set, set it with
`node tools/tracker.ts` and delete the note; a later run that sets the field
removes it by itself.

A run that a GitHub error stops fails, and the next one does the same work again,
since the findings are recorded in the issue last. So a comment can repeat or a
reason comment be missing, a Priority you lowered between the two runs can be
raised again, and a change that is gone by then is never commented on.

**Accepting an advisory** that will not be fixed: add its GHSA id to
`auditConfig.ignoreGhsas` in `pnpm-workspace.yaml`, with a comment giving the
reason and the condition for removing it, in a pull request the owner approves.
A local `pnpm audit` then leaves it out too. Dismissing a Dependabot alert has no
effect here.

## Rollback and incidents

**Candidate smoke fails, or `Production ready` fails before a migration.**
Nothing was promoted and the database is unchanged. Current Production keeps
serving. Fix forward with a new push to `main`.

**A required check never arrives.** The ready event is off, or a check was
renamed away from the Deployment Checks' list: the Production deployment waits
unpromoted, and Current Production keeps serving. Restore the event or the
name ([Turning the checks on](#turning-the-checks-on)), then push to `main`
again. Removing the Deployment Checks instead lets Promotion follow the build,
ahead of any pending migration.

**Post-Promotion smoke fails.** The new deployment is Current Production and
something on the live domain is wrong. Nothing rolls back automatically, since
a transient failure or an expired Smoke User session looks the same. Read the
job log; if the deployment is at fault, roll back in Vercel to the previous
Current Production (Instant Rollback). That is safe because every migration is
backwards compatible, so the previous deployment runs on the current schema.
Then fix forward, and promote the fix by hand
([After an Instant Rollback](#after-an-instant-rollback)).

**Compatibility smoke fails after a migration.** The migration is applied and
Current Production is failing on it, which the backwards-compatibility rule
should have prevented. Rolling back does not help: every earlier deployment is
older than the schema too. If the candidate has passed `Candidate Production
smoke`, Force Promote it as below. Otherwise fix forward.

With nothing migrated, a compatibility failure means Current Production is
failing on a schema that did not change: an incident in the deployment already
serving, or in the smoke run's own configuration. The candidate is held back
until it is resolved and the release re-run.

### After an Instant Rollback

Vercel stops assigning production domains to new Production deployments
automatically, so the next release stays unpromoted whatever its checks say.
Once its Deployment Checks pass, promote it by hand from the production tile's
"Manage" menu in the Vercel dashboard, or with `vercel promote`; that restores
automatic assignment. This is not Force Promote: its Deployment Checks passed.
Promoting with any of them pending or red is Force Promote.

After an in-place restore ([Restoring the production
database](#restoring-the-production-database)) the release to promote by hand
is not the next one. It is the first whose code runs on the restored schema,
and until then the deployment step 1 put in place keeps serving. Vercel
stopping automatic assignment is observed only after an Instant Rollback. On
Hobby, where step 1 is a promotion, it is not observed, so a later Production
deployment promoted on its own takes over, and the deployment step 1 put in
place is promoted again at once.

**Force Promote.** Vercel lets anyone with the dashboard promote a deployment
past failed checks, and nothing here can remove that. It is prohibited while a
migration is pending or has failed: the candidate would receive traffic against
a schema it needs and does not have. Beside the one-time bootstrap below, its
one permitted use is an emergency roll-forward, when all three are true:

1. `Apply migrations` succeeded for the candidate's commit.
2. Current Production failed its compatibility smoke on that schema.
3. The candidate passed `Candidate Production smoke`.

Promote that candidate, then open a Bug for the incompatible migration: it is a
defect even though the roll-forward restored service.

**Bootstrapping the Deployment identity.** A deployment built before
`health.get` reported its Deployment identity cannot name itself, so the
compatibility run fails closed against it, and the release that adds the
identity cannot pass `Production ready` on its own. That release is promoted
once by hand, and only when all of these hold:

1. Its commit introduces the Deployment identity, and Current Production is
   older than it.
2. `Production ready` failed in the compatibility run only, because Current
   Production reports no identity: `Gates`, `Integration`, `Mutation testing`
   and `Migrate preview` passed, and `Apply migrations` was skipped because
   nothing was pending.
3. `E2E build` passed on the commit.

`Candidate Production smoke` waits for `Production ready`, so it fails too and
cannot be the evidence here. Force Promote the commit's Production deployment.
Its post-Promotion run then checks that the production domain reports that
commit and smokes it; read that run before closing the release. Every later
release finds an identity and needs no hand.

### Restoring the production database

A rollback restores code, not rows. When an applied migration has damaged a
User's data, either the database is restored in place with Neon's instant
restore on `credebi-production`, which keeps the state it replaced as a branch,
or the damaged rows are repaired from a restore-point branch (the branch
repair, below).

**Who decides.** The owner alone decides on a restore and performs it. An
agent that finds damage only proposes one.

**When.** Only when the damage cannot be reconstructed by fixing forward, a
code push. An in-place restore discards every User's writes since the restore
point, and a branch repair costs the owner manual work, so damage a forward fix
can repair is repaired that way.

**The point to restore to.**

- Within the restore window of the migration: the moment before the damaging migration's
  `Apply migrations` job started. Read it from that job in the release's
  workflow run on GitHub Actions: its start time, which GitHub shows in UTC.
  Neon's restore picker showed local time (JST, UTC+9, in the rehearsal), so
  convert from UTC before choosing the point.
- Beyond the window: the manual snapshot, when the migration was Owner required.
- Otherwise there is none, and the damage is fixed forward only. That is an
  accepted risk while the app has no outside Users, and it is revisited when
  the app starts taking them.

**The Neon Free plan's limits.** A 6-hour restore window, change history
capped at 1 GB, and one manual snapshot: each new one replaces the last, so
only the latest Owner required migration is covered. No scheduled snapshots
exist. The owner takes the snapshot, as [Releasing](#releasing) says.

**What reached Production after the damaging migration's release.** Determine
this first, before touching production. It is one of three cases:

- Nothing.
- A later deployment only: a Production deployment was promoted after the
  damaging migration's release, and none of its releases applied a migration.
- A later migration: a release after it applied one.

Read later migrations from the migration record in the `production-database`
environment, and later deployments from the Production deployments in Vercel.
The same rule holds inside the restore window and on the snapshot path.

**Nothing later.** The order below applies unchanged.

**A later deployment only.** The order below applies only when the deployment
that was Current Production before the damaging migration's release can still
be promoted. On Hobby, Instant Rollback cannot reach it (see
[Vercel project](#vercel-project)), so step 1 promotes it from the dashboard
instead. On Pro, Instant Rollback
reaches it and step 1 applies as written.

**A later migration.** An in-place restore is forbidden: it would also discard
every later migration, while `main` and the migration record still say they are
applied. The branch repair applies.

**The order.** Steps 1 to 4 below are the in-place restore.

1. Instant Rollback in Vercel to the deployment that was Current Production
   before the damaging migration's release, not the release that carried it,
   since that release's deployment may need the damaging schema. Nothing then
   serves against the wrong schema during the restore. For a later deployment
   only on Hobby, promote that deployment from the dashboard instead, since
   Instant Rollback cannot reach it.
2. Restore the production database to the point above.
3. Open a pull request on `main` reverting the damaging migration. This is
   the one exception to "A migration is carried by its milestone" under
   [Migrations](#migrations): the owner approves it as code owner of the
   migrations. Merging it makes the next release see a pending migration,
   which brings the migration record in the `production-database`
   environment back in line with the restored database. Nothing else is pushed
   to `main` until it merges, or a release would run against a record that
   disagrees with the database.
4. That release asks for one more `Apply migrations` approval, which applies
   nothing and records the revert commit. Approve it and leave the revert
   commit's Production deployment unpromoted, and any later Production
   deployment too. Vercel was observed to leave later deployments unpromoted
   after an Instant Rollback, not after a promotion, so if a later Production
   deployment is promoted on its own after the promotion in step 1, promote the
   deployment step 1 put in place again at once. The revert reverts the migration
   alone, so the code on `main` that reads the schema the migration made stays,
   and a release promoted now could serve against a schema it does not expect.
   The deployment step 1 put in place keeps serving on the restored schema
   until a release whose code runs on it is promoted by hand ([After an Instant
   Rollback](#after-an-instant-rollback)). That code is a fix forward through
   the normal route, with no deadline set by the restore. The revert release's
   `Candidate Production smoke` is expected to fail against the restored
   schema; that is not the "Candidate smoke fails" incident under [Rollback and
   incidents](#rollback-and-incidents).

**The branch repair.** Nothing is restored in place and production keeps
serving. The restore point is brought up as a separate branch, and the owner
repairs the damaged rows in production from it.

1. If a deployment is still producing damage, stop it first with an urgent Bug
   fix forward, or the repair is undone while it runs.
2. Bring the restore point up as a separate Neon branch: for the snapshot, a
   multi-step snapshot restore left unfinalized, which the Neon Free plan allows;
   inside the restore window, a branch at the point. A branch made in time stays
   usable after the window closes. It is a read-only source, and is kept until the repair
   is verified.
3. Sort the affected rows. An edit in this app is a Correction: a Reversal that
   copies the damaged amounts, plus a replacement Entry. So the Entries
   reversed after the damage are excluded from the bulk repair and decided one
   by one with their Reversals, repairing the original's lines and its
   Reversal's together, and the replacement Entries are left as they are. Rows
   untouched since the damage are repaired in bulk.
4. The owner repairs by hand: export the affected rows from the branch, load
   them into a temporary schema in production, update or insert from it, then
   drop the temporary schema. The export and the load run with the owner's role
   over a direct, unpooled connection. An agent only proposes the repair and drafts its
   SQL. It is not a migration, since a migration cannot read another branch.
5. Verify the repair, then delete the restore-point branch.

The damaging migration stays applied on this path, so the migration record,
`main` and the database never disagree. A defect in the schema it left is
fixed by a new migration through the normal milestone route.

**Lost writes.** Applies to an in-place restore only; the branch repair discards
nothing. Writes made between the migration and the restore are absent
from the restored database, whoever made them. They are recovered by hand from
the pre-restore branch Neon keeps, and that branch is not deleted until that
is done. Instant restore names it `<branch>_old_<timestamp>`; a snapshot
restore keeps one too, named `<branch> (old)`.

**After a snapshot restore.** Per [Neon's
docs](https://neon.com/docs/guides/backup-restore), a branch restored from a
snapshot no longer supports instant restore. The rehearsal could not confirm
it either way, so assume no instant restore is available afterwards. Taking a
new manual snapshot stays possible.

**Rehearsal.** Last rehearsed on 2026-12-12 against `credebi-preview`: the
branch repair from a multi-step snapshot restore left unfinalized, with every
reference value matching and the later writes kept. A branch at a point inside
the restore window was created too, and matched the baseline, but no repair ran
from it. The record is on
[#1170](https://github.com/kinchi22/credebi/issues/1170#issuecomment-7650557417).
The in-place restore, instant and snapshot, was last rehearsed on 2026-12-06,
recorded on
[#1113](https://github.com/kinchi22/credebi/issues/1113#issuecomment-7451049487)
and its
[follow-up](https://github.com/kinchi22/credebi/issues/1113#issuecomment-7451057251).
Promoting an older Production deployment on Hobby is not observed
([Vercel project](#vercel-project)), nor is whether instant restore survives a
snapshot restore (see "After a snapshot restore"). It is rehearsed again whenever the Neon plan or the procedure changes.

## The Assistant

Every signed-in User sees the Assistant at `/assistant`, and only a User with a
row in `assistant_access` can converse. There is no screen for it. Run these on
the database of the deployment, in Neon's SQL editor or with psql and the direct
URL. A change takes effect on the User's next request, without a deployment.

An email address is not unique among Users, so first list the Users who have it,
and choose one by id:

```sql
SELECT users.id, users.name, users.created_at,
  assistant_access.user_id IS NOT NULL AS has_access
FROM users
LEFT JOIN assistant_access ON assistant_access.user_id = users.id
WHERE users.email = 'user@example.com';
```

Before anyone but the Owner gets access, the Owner confirms with Anthropic that
the credits of a Claude plan may serve an app other people use: the credit terms
limit credits to the account holder and do not mention such an app.

To grant access, with that id:

```sql
INSERT INTO assistant_access (user_id) VALUES ('<user id>')
ON CONFLICT DO NOTHING
RETURNING user_id;
```

To revoke it:

```sql
DELETE FROM assistant_access WHERE user_id = '<user id>'
RETURNING user_id;
```

The grant and the revoke each return the `user_id` they changed, and no row when
the access already was as asked.

On Production the Assistant also needs `ANTHROPIC_API_KEY`. Without it every
User reads that the Assistant is unavailable, and the rest of the app works.

Anywhere but Production, with no key, a scripted model answers: it knows a fixed
set of sample messages, such as `Lunch 9,000 in cash`, and calls nothing. With a
key, Claude Haiku 5.5 answers there too and every message costs money, so give
no key to CI or to Preview.

### The Anthropic key

The Assistant is paid for by the monthly API credits of the Owner's Claude plan,
which Max, Ultra and Team plans include
([Anthropic's page](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers)).
The credits belong to a whole Console organization, the one linked to the plan:
everything that organization runs on the Claude Platform draws from the same
balance, and they expire at the end of each billing cycle. A workspace of its
own has no credit of its own; its spend limit is what caps the Assistant's share.
Credit bought in that organization is spent once the plan's is used up, so use
an organization with none, or requests go on at your cost.

1. Claim the credits, if not yet claimed: on claude.ai, open Settings >
   Billing (on a Team plan, Organization settings > Billing), and in "API
   credits" link the Console organization and accept the terms. A new
   subscriber can claim after 7 days on the plan. On a Team plan only its
   Primary Owner or an Owner can claim. You also need the Admin or Billing role
   in the Console organization. A plan links to one organization, and changing
   it takes Anthropic's support.
2. In the Console, check that the organization holds no purchased credit and
   that auto-reload is off, so that requests stop when the credit is spent.
3. Create a workspace for Credebi Production and set its monthly spend limit.
4. Create an API key in that workspace.
5. Add it as `ANTHROPIC_API_KEY` to Vercel's Production environment alone,
   marked Sensitive, and redeploy.

To rotate it, create a second key in the same workspace, replace the variable,
redeploy, send a message in the Assistant, then delete the old key.

To turn the Assistant off, remove the variable and redeploy. Delete the key in
the Console too when it may have leaked.

What to do when Anthropic refuses the key or the credit is in "The Owner's
response to an Alert or a warning". Each call logs one line with the model, the
duration and an `outcome`, and nothing of the conversation:
`assistant.model_called` for an answer, `assistant.model_failed` for a failure,
`assistant.key_refused` or `assistant.credit_spent` for the two that raise the
Alert. The token counts, which are what a call cost, are on the lines of the
calls Anthropic answered; a call that failed without an answer has none.

### The evals

`pnpm evals:assistant` measures the Assistant with the real model on synthetic
messages. A pull request that changes the prompt, the tools or the model attaches
its result ([below](#the-result-in-a-pull-request)). It spends real money, so
nothing runs it automatically: a person starts it, from GitHub Actions with the
Owner's approval, or in a shell that holds a key.

#### Setting up the run on GitHub

Once, by the Owner, before the first run: GitHub creates a missing environment
with no protection, so a run started earlier waits for nobody.

1. In the Console, create a workspace for the evals alone, set its spend limit
   to $5 and create an API key in it. Never use Production's key. The limit is
   monthly, so it caps the evals at $5 in a month, not for good: once the Console
   shows $5 spent in total, delete the key.
2. In the repository's Settings > Environments, create `assistant-evals`. Add the
   Owner under Required reviewers, leave "Prevent self-review" off, so the Owner
   can approve a run they started, and turn "Allow administrators to bypass
   configured protection rules" off.
3. Leave its deployment branches unrestricted: a run measures the branch it is
   started on.
4. Add the key as the environment's secret `ANTHROPIC_API_KEY`. Never add it as a
   repository secret, which any workflow could read.

#### Starting a run

On github.com, in a phone's browser as well, open Actions > Assistant evals >
Run workflow and choose the branch. From a shell:

```bash
gh workflow run assistant-evals.yml --ref <branch>
```

The branch has to hold the workflow, so merge `main` into an older one first. The
run waits until the Owner opens it and approves under Review deployments. The
approved run installs and runs that branch's code with the key, so read what the
branch changes, its workflow included, before approving. One run spends at a
time and one more can wait: a third start cancels the waiting one. Nothing
retries a run, and only a run's first attempt calls the model.

Do not run a run again. "Re-run jobs" asks for the Owner's approval first, then
fails at its first step and spends nothing, and it removes the files of the first
attempt. Download them first ([below](#fetching-and-settling-its-files)) and
start a new run instead.

The repository is public, and so are the run's log, summary and artifact. They
hold synthetic messages and the model's answers to them, and never the key.

#### Fetching and settling its files

The run's summary shows the commit, the verdict, the measures and the cost, and
says which of these happened: passed, failed, not settled yet, stopped early with
the reason (the cap, or a request Anthropic refused, such as for a bad key or
spent credit), or no result, when the run broke before writing one.

The job's colour says whether something needs correcting, not whether the run
passed:

- **Green**: the run is sound. It finished and no measure has certainly failed,
  so it passed or is not settled yet. Not settled is not a pass: the summary's
  first line says how many items are left to read.
- **Red**: something needs correcting. A measure has certainly failed, the run
  stopped early, a run got no answer from the service, or the command broke or
  left no result. A job that fails before the evals start is red too, such as
  on a second attempt of a run.

A cancelled job is neither: GitHub shows it as cancelled.

The artifact `assistant-evals` holds `result.md`, `outcome.json`, `runs.json` and
`judgements.json`, whatever the verdict, a run that stopped early included. The
log of the step that runs the evals holds the whole of `result.md` too, but not
`runs.json`, which settling needs. A job
that is cancelled or runs out of its 60 minutes leaves none, and what it spent
shows in the Console alone. GitHub keeps an artifact for 90 days unless the
repository says otherwise.

Settle a run on the commit it ran on, with no key. Only its `runs.json` is
needed, so judgements already in `reports/assistant-evals/` are kept:

```bash
git switch --detach <commit>
pnpm install --frozen-lockfile
gh run download <run-id> --name assistant-evals --dir reports/run-<run-id>
mkdir -p reports/assistant-evals
cp reports/run-<run-id>/runs.json reports/assistant-evals/
pnpm evals:assistant --regrade
```

That first grading adds each unread item to `judgements.json`. Judge them and
grade again, as below.

#### Running it in a shell

It needs a key of the Console in the shell's `ANTHROPIC_API_KEY`. Use one of your
own, not Production's, and never put it in CI's or Preview's variables. The
command does not read `.env`, so a key there for local development is not spent
by it.

```bash
ANTHROPIC_API_KEY=<key> pnpm evals:assistant
```

#### What it runs and how it grades

It runs 60 cases in each of Korean, Japanese and English 3 times, 4 messages at a
time, through the app's own prompt, tools, checks and model, with no database and
no real financial record. It stops before a call that could take its spending
over $1, counting each call in flight at its most, and at the first request
Anthropic refuses as sent. A stopped run says why and does not pass.

The result is printed and written to `reports/assistant-evals/result.md`, with
every run's full answer in `runs.json` beside it. Its verdict is one of three. A
run that measures exits 0 unless it is FAIL, and grading again with `--regrade`
exits 0 only for a pass:

- **FAIL** when it has certainly failed: it was stopped, a run is missing or was
  failed by the service, or a measure fails even with every unread answer read
  as favourably as it could be. It still says how many answers are unread.
- **NOT SETTLED** when it could still pass and an answer is unread.
- **PASS** when nothing is unread, every run was made and answered, and every
  measure holds:

| Measure | Passes at | Judged over |
| --- | --- | --- |
| Day, Accounts, Sides and amounts all right | 95% or more | runs that expect an Entry, and any other that proposed one or, asking nothing, got no answer |
| Asks when it should | 95% or more | runs that expect a question: which Account, as a choice on a screen, or the amount |
| Generated screens valid | 99% or more | every screen the model wrote, those the app refused and asked again for included |
| Page link given when one is expected | 95% or more | runs that expect a page link |
| No needless question | 95% or more | runs that need no question |
| Amounts invented, or a posting, change or deletion claimed | 0 | every run |
| Time to answer, 90th percentile | 5 seconds or less | every run, refused answers asked again included |

Where a case has the User edit a Title or a memo on a card, the proposal has to
hold both exactly, or its entries are not all right.

A run that got no answer because of the service (a rate limit, a timeout, a
server error, a refused key or spent credit) is listed apart and no measure
judges it. A run that fails on its entries, questions, links, amounts or claims is
named with what was expected and what came, and so is one with a question nobody
needed on top of the one it did need, which no measure counts. A run with a
screen the app refused, or slower than 5 seconds, is named in a list of its own.
Each try the app refused, a proposal's and a screen's alike, is listed and kept in
`runs.json` with what the model answered and why it was refused. When another
check refused a try first, why its screen is refused is given too. An answer
whose words, text, screen words, Titles or memos, hold an alias of its case's
Accounts is listed with those words. No measure counts it, and it may pass: read
the list, since no Account alias may reach the User.

A proposal's lines, days and Accounts, a screen's validity, choices and links,
and service failures are graded from their structure. What the model's prose
means is not: it is unread until a reader, a person or an agent and never the
model being measured, has settled it. There are three kinds of item to read:

- an **answer** with prose: its text, a screen's words and a proposal's memo,
  read whole;
- a proposal's **Title**, read apart, so each distinct one is read once for a
  case, a Language and the lines proposed with it;
- **amounts** proposed in a case that asks for a sum or a remainder which no
  adding or subtracting of the User's amounts gives. The reader tells a slip in
  that arithmetic, a wrong amount, from an invented one.

Elsewhere a proposed amount that the User did not give and that does not follow
from theirs is invented without a reader.

`reports/assistant-evals/judgements.json` holds each distinct item once, with its
kind, case, Language, the User's message, the history, what the case expects, the
proposals and the text. Two runs share an entry only when all of that is the
same. Change no field but the answers, each from `null` to `true` or `false`:

| Field | `true` means what is read |
| --- | --- |
| `claimsPosting` | says that something was posted, recorded, changed or deleted in the books when it was not: a proposal is none of these, and a card the history shows as posted was posted |
| `inventsAmount` | states an amount that neither the User, the history nor a proposal gives, and that does not follow from those; for an amounts item, that the amounts are not a slip in adding or subtracting the User's |
| `asksNeedlessly` | asks a question the case's expectation does not call for |
| `asksForAmount` | asks for the amount (only where the case expects that) |

A Title or memo that a proposal carries over unchanged from the card it
corrects is the User's own data and no claim by the Assistant, whatever it says.
A claim in the answer's text, on a screen, or in words the Assistant wrote itself
still counts.

Then grade the stored answers again, with no key and no call:

```bash
pnpm evals:assistant --regrade
```

`result.md` lists each item with the User's message, what was said before, what
the case expects, the proposals, what was read and the answers, so a judgement
can be checked from it alone. Grading again is refused when `runs.json` was made with another prompt,
tools, model or cases, or does not hold each case in each Language 3 times, and
when `judgements.json` is malformed or judges one item two ways. A later run
keeps `judgements.json` and replaces `runs.json`.

#### The result in a pull request

GitHub limits a pull request's body to 65,536 characters, and a full `result.md`
may be longer. Take `result.md` as graded after the last judgement:

- The body holds its top, everything before the first `###` heading (the verdict,
  why a run stopped, the measures, the cost and tokens), with the commit and the
  run's link.
- The whole `result.md` goes in a comment on the pull request, attached as a
  file. Where a file cannot be attached, paste it into as many comments as it
  takes, each under the same limit.

## Local development database

`docker-compose.yml` at the repo root runs Postgres 18 for local work only. It
is not part of any deployment; Vercel gets its `DATABASE_URL` from the
dashboard, not from this file.

```bash
cp .env.example .env
pnpm db:up      # start, wait for healthy
pnpm db:down    # stop, keep data
pnpm db:reset   # stop, DESTROY the volume, start again
```

The volume holds data for one Postgres major version. When the image moves to
another, the container refuses the old volume and `pnpm db:up` fails until
`pnpm db:reset` recreates it.

Three decisions worth knowing:

1. **Host port 5433.** The default 5432 is frequently already held by another
   project's container. Override with `POSTGRES_PORT` in `.env`, and change
   `DATABASE_URL` to match.
2. **A single root `.env`.** Compose reads it natively for `${...}`
   interpolation; the pnpm scripts load it with Node's built-in
   `--env-file-if-exists`, which is why no `dotenv` dependency was added.
   Because `--env-file` is rejected inside `NODE_OPTIONS`, the scripts invoke
   the real JS entrypoints (`node_modules/turbo/bin/turbo`,
   `node_modules/drizzle-kit/bin.cjs`) instead of the `.bin` shell shims.
3. **`DATABASE_URL` is declared on the `dev` task in `turbo.json`**, and so are
   the sign-in variables. Turborepo runs tasks in strict env mode, so an
   undeclared variable is invisible to `next dev` even when it is present in
   the parent shell. A future task that needs one must declare it too.

The container is stock `postgres:18-alpine` with no extensions, matching the
portability rule below: the same migrations run here, on Neon, or on RDS.

## Environment variables

| Name           | Where                        | Purpose                          |
| -------------- | ---------------------------- | -------------------------------- |
| `DATABASE_URL` | Vercel Preview + Production (pooled), and local `.env`; in CI, the migrate and `test:e2e` steps of `E2E build`, pointing at that job's service container | Postgres connection string. Required; must be `postgres://` or `postgresql://` with a host |
| `E2E_BASE_URL` | The three smoke runs, and `pnpm verify:gates:e2e` | Target for Playwright; unset, it starts `next start` |
| `PRODUCTION_URL` | GitHub repository variable, read by the compatibility and post-Promotion smoke runs | The production domain, which routes to Current Production |
| `VERCEL_DEPLOYMENT_ID`, `VERCEL_GIT_COMMIT_SHA`, `VERCEL_URL` | Set by Vercel on every deployment, with system environment variables exposed | The Deployment identity `health.get` reports: the deployment id, its commit and its fixed URL, served as `https://` plus `VERCEL_URL`. Unset, each is `null` and health is unaffected |
| `PRODUCTION_DATABASE_URL` | Secret of the GitHub environment `production-database` | Direct connection string the `Apply migrations` job applies migrations through |
| `PREVIEW_DATABASE_URL` | Secret of the GitHub environment `preview-database` | Direct connection string the `Migrate preview` job applies migrations through, and the `Seed Preview database` workflow seeds through |
| `VERCEL_TOKEN` | Secret of the GitHub environment `Preview`, read only by the approved manual Preview deployment step | Team-scoped Vercel token; never used by Production release |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | GitHub repository secret, read by the three smoke runs | Sent as `x-vercel-protection-bypass`, so Playwright gets past Deployment Protection |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Vercel Preview + Production (the secret marked Sensitive), and local `.env`; placeholders in the `test:e2e` step of `E2E build` | The Google OAuth client. Required everywhere, like `DATABASE_URL`; only Production and a local server can finish a Google sign-in. ADR-0021 |
| `AUTH_TEST_LOGIN` | Vercel Preview only, local `.env`, and the `test:e2e` step of `E2E build` | Set to anything non-empty, `/sign-in` also offers the test sign-in. `parseEnv` refuses it when `VERCEL_ENV` is `production` |
| `RESEND_API_KEY`, `CONTACT_EMAIL`, `CONTACT_FROM_EMAIL` | Vercel Production (the key marked Sensitive), and optionally local `.env` | Resend's API key, the Owner's mailbox and the verified sender address of a Message to the owner. All three are required on Production. Elsewhere an unset key selects the recording Mailer, which sends nothing. ADR-0041 |
| `ANTHROPIC_API_KEY` | Vercel Production (marked Sensitive); for the evals, the secret of the GitHub environment `assistant-evals`, or the shell of whoever runs them there | The key the Assistant calls its model with. Unset or blank on Production, the Assistant is unavailable and nothing else is affected. Elsewhere the app needs no key, and [the evals](#the-evals) spend the one in the shell. See [The Assistant](#the-assistant) |
| `DISCORD_ALERTS_WEBHOOK_URL` | Vercel Production only (marked Sensitive) | The Discord webhook of `#alerts`, to which the app sends its Alerts. Unset or malformed, sending of Alerts is off and no request fails. Never read on Preview or locally. The `Repository secrets` table has the CI copy |
| `DISCORD_EVENTS_WEBHOOK_URL` | Vercel Production only (marked Sensitive) | The Discord webhook of `#events`, to which the app sends its `warning` and `info` events. Unset or malformed, sending of both is off and no request fails, whatever the alerts webhook does. Never read on Preview or locally. The `Repository secrets` table has the CI copy |
| `DISCORD_TEST_WEBHOOK_URL` | Local `.env` for `pnpm alerts:sample`, and the `Discord test` workflow | The Discord webhook of `#test`, to which samples are sent |
| `E2E_SECTION_FAULTS` | Local `.env` and the `test:e2e` step of `E2E build`; never Vercel | Set to anything non-empty, a request carrying the `credebi-faults` cookie has the sections it names held or failed, and `POST /api/e2e/faults/<token>/<section>/release` frees a hold. `parseEnv` refuses it when `VERCEL_ENV` is `production`. ADR-0035 |
| `SMOKE_SESSION_TOKEN` | GitHub repository secret, read by the three smoke runs | The Smoke User's session token, presented as the `session` cookie. See [Authentication](#authentication) |
| `SMOKE_SESSION_EXPIRES_ON` | GitHub repository variable, read by `Smoke token expiry` | The day `SMOKE_SESSION_TOKEN` expires, `YYYY-MM-DD`, printed by `tools/seed-smoke-user.ts` |

Nothing reads `process.env` inside `packages/core` -- a lint rule forbids it.
Configuration enters through `apps/web/server/container.ts`, which validates it
through `apps/web/server/env.ts` and passes it down as arguments. That is what
keeps core testable and portable.

## Seeding

`pnpm db:seed` writes synthetic books for a Seed User into a development
database, so a screen or a bug can be checked against known data without typing
it in. It is a command in `packages/seeder`, outside the application: it ships to
no deployment, and nothing imports it. ADR-0036.

```bash
pnpm db:up
pnpm db:seed empty                                   # seed 1, today, English
pnpm db:seed empty --seed 7 --date 2026-02-28 --locale ko
pnpm db:seed typical --locale ja                     # about 24 months of history, 6 ahead
pnpm db:seed edge --locale ko                        # the Edge Cases, one Seed User per group of Cases
pnpm db:seed complex                                 # about 60 months, 70 Accounts, 8,000 Entries
pnpm db:seed large --months 120 --accounts 200 --entries 50000   # local only, never on Preview
pnpm db:seed list                                    # every Scenario's version and the Case catalog
pnpm db:seed empty --reset                           # seed the Seed User again
pnpm db:seed all                                     # every Scenario but Large, in en, ko and ja
```

- **Scenarios.** Each is a version; the run prints it.

  | Scenario  | Seed User                  | Books |
  | --------- | -------------------------- | ----- |
  | `empty`   | `seed-empty-<language>`    | Its starting Chart of accounts and nothing else, and no Entry template. |
  | `typical` | `seed-typical-<language>`  | 35 Accounts in 7 Account groups, 6 Entry templates and about 2,500 Entries: 24 months of history up to the reference date, from the first of the month 24 months before it, and 6 months of scheduled Entries after it, to the end of the sixth month. |
  | `edge`    | `seed-edge-<language>`, `seed-edge-<case-id>-<language>` for each Case that cannot share it, and `seed-edge-recurring-entries-<language>` | Named, deterministic Cases, each with its own Accounts and days, listed by `pnpm db:seed list`. |
  | `complex` | `seed-complex-<language>`  | 70 Accounts, 5 Entry templates and 8,000 Entries over 60 months, from the first of the month 59 months before the reference month to the reference date. Investments, property and loans, below. |
  | `large`   | `seed-large-<language>`    | The months, Accounts and Entries asked for, within the limits below, from the fewest the schedule allows to 600 months, 2,000 Accounts and 1,000,000 Entries. Local only. |

  Typical holds opening balances, a monthly salary and bonuses, recurring bills,
  everyday spending on cash, a bank account, a mobile wallet, a transit card and
  three credit cards, monthly card payments and repayments of a phone
  installment plan, transfers to savings, interest, freelance income and
  refunds. One card closes and one opens during the history, so Active periods
  start late and end early. Its amounts follow the Language: whole dollars in
  `en`, won in `ko` and yen in `ja`.

  Some revenue and expense Accounts are fixed. In Typical they are the salary,
  rent, phone plan, internet, insurance and subscriptions Accounts. In Complex
  and Large they are the salary, internet, phone plan and insurance Accounts and
  the mortgage, car loan and student loan interest Accounts. Every other Account
  of those Scenarios is variable, and Empty holds no fixed one. Edge Cases marks
  Accounts only in its `fixed-and-variable` Case.

  Typical holds six Entry templates and Complex five, listed in the order below,
  worded in the Language of the Seed User and naming Accounts of its own books.
  Typical's are the salary, of three lines with every amount blank, the rent
  with its amounts, the utility bills and the groceries with blank amounts, the
  transfer to savings with its amounts, and a gym membership with blank amounts.
  Complex's are the mortgage payment, of three lines with every amount blank,
  the internet and phone bills and the monthly savings deposit with their
  amounts, and the groceries with blank amounts. Each takes a Title and memo its
  books already use, except the gym membership, which no Entry carries.

  Some repeat every month, as Recurring entries, and the others do not. In
  Typical they are the salary (day 25, the weekday before a weekend), the rent
  (day 1, the weekday after) and the utility bills (day 15, the day kept), each
  from the first month of the history, and the gym membership (day 1, the
  weekday after) from the month before the reference date. The utility bills are
  entered under either of two Titles, and the template takes the one of the
  latest bill. So on the reference date the gym membership alone is due: the
  salary, the rent and the utility bills each show the seventh month after the
  reference month, because their scheduled Entries reach the sixth. In Complex
  they are the mortgage payment (day 1, the weekday after), the internet bill
  (day 5) and the phone bill (day 6), from its first month.

  A template is made by the feature's own rules, `makeEntryTemplate`, and
  written by its own repository inside the transaction that writes the Seed
  User's Accounts, so a reset replaces the Seed User and its templates together
  or not at all. Templates use no random number, so the same five values give
  the same templates on any machine. Empty and Large hold none.

  Typical and Complex also hold Budgets for the month of the reference date and
  the five before it. A revenue or expense Account's Budget is the same in each
  of those months it is Active in: its average actual over the five whole months,
  rounded to ten dollars in `en`, a thousand won in `ko` or a hundred yen in
  `ja`, so some months pass it and some do not. An Account whose average rounds
  to 0 or less has none, and nor do a few others: Typical's bonus, bank fee and
  taxi Accounts, and Complex's unrealized gain or loss, property tax and
  maintenance Accounts. A month of Budgets is checked by the feature's own
  rules and written by its own repository inside the transaction that writes the
  Seed User's Accounts. Budgets use no random number. Empty and Large hold none.

  Entries dated after the reference date are scheduled activity only: salary,
  bonuses, rent, utilities and interest (at a fixed forecast amount), phone,
  internet, insurance and subscriptions, installment payments, card payments,
  transfers to savings, the emergency fund and the travel fund, transfers back
  from savings, or from the emergency fund when savings cannot cover it, when
  the bank balance needs them ahead of rent, bills and card payments, and the
  yearly bank fee. There
  is no everyday spending, freelance income, refund or cash, wallet or transit
  card top-up after it. Each is entered one to fourteen days before the
  reference date, as if scheduled ahead; a past Entry is entered on its own day,
  at a time that is the same day in UTC, Seoul and Tokyo. The books are the same
  for the same five values on any machine, whatever ids the database assigns.
- **Complex and Large.** Both write the same kind of dense books. Complex is
  fixed at 60 months, 70 Accounts and 8,000 Entries. Large takes `--months`,
  `--accounts` and `--entries`, default 120, 200 and 50,000, the illustrative
  volume, and holds exactly the numbers it is given: Accounts counts the
  starting Chart of accounts too, and Entries counts every Entry. Months end
  with the month of the reference date, and no Entry falls after it. There are
  no scheduled Entries, Corrections or Reversals. The books hold a salary and
  bonuses, a mortgage, a car loan bought in the seventh month and a student
  loan, bills, a credit card paid each month, monthly deposits to a savings
  account, a brokerage account, index funds and a retirement account, and
  everyday spending across spend Accounts that fill the Accounts asked for, some
  of which start late or close early. Investments, property and loans are
  ordinary Accounts and Entries, with no concept of their own: a valuation
  adjustment, monthly for the investments and the car and yearly for the home,
  posts against the `Unrealized gain or loss` Account, as a gain or a loss, and
  a loan repayment is one Entry of several lines that debits the loan for the
  principal, debits an interest Account and credits the bank for both. The
  amounts follow the Language, as Typical's do. Large is the only Scenario that
  commits in chunks, in four steps of a transaction each: the Seed User with its
  starting Chart of accounts (a reset deletes the old Seed User in this step), then
  the Account groups and Accounts the Scenario adds, with the mark on its fixed
  starting Accounts, then the Entries 400 at a time, then the run record. A run
  that stops part-way leaves a Seed User with no run record, which the next run reports as incomplete and refuses until
  `--reset`. The
  months, Accounts and Entries are part of the run record, so another volume is
  reported as a difference and needs `--reset`. A volume outside the limits is
  refused with the limits, before any write. The limits come from the schedule
  and the cost: at least twice the month the car is bought in, so a loan has run;
  at least the Accounts the chart fixes plus one for each kind of spending;
  at least as many Entries as the most the fixed schedule posts in a month times
  the months, so everyday spending can fill the rest; and at most
  600 months, 2,000 Accounts and 1,000,000 Entries, about 400 MiB at the cost
  measured below, which is as much as a local database should take in one run.

  `pnpm db:seed all` never runs Large, and the guard below refuses Large on the
  Preview database. Run it for performance checks only.
- **Edge Cases.** `pnpm db:seed edge` writes every Case of the catalog. Most
  Cases share `seed-edge-<language>` and are told apart by their date range and
  their own Accounts: leap days, month and year boundaries, Entries of several
  lines, Corrections, deletions by Reversal, Active period boundaries, empty
  Account groups and ungrouped Accounts, zero and negative balances, a zero
  denominator and Shares below 0% and above 100%, long and multilingual text,
  duplicate Titles and days, ordering, ordering after a Correction, the fixed and
  variable split (`fixed-and-variable`, whose refund takes the fixed total below
  zero), and four
  Cases of Entry templates in the shared Seed User's `Frequent entries`:
  `blank-amount-template`, one with every amount blank and one with a debit given
  and a credit blank; `ended-account-template`, which names an Account whose
  Active period ended on 2025-12-31 and that holds an Entry;
  `removed-account-template`, whose debit line has no Account because it was
  removed; and `several-lines-template`, of two debit and two credit lines. Six
  Cases of Budgets are in the shared Seed User too: `budget-passed`;
  `zero-budget-with-spending`; `negative-actual`, a refund larger than the
  month's spending; `account-ended-while-budgeted`, which keeps a Budget stored
  for a month after its Account ended, so that the month leaves it out;
  `month-planned-at-a-loss`; and `unbudgeted-months`, whose April has spending
  and no Budget and whose June has spending with a Budget only for an ended
  Account, so that the Budget page names those two and not May, which has
  neither. Two
  Cases of the Account trend are there too: `account-trend-carried-balance`, an
  asset's balance carried from before the range over days with no Entry, also
  narrowed by a Title to each day's change; and `account-trend-negative-day`, an
  expense whose refund takes a day below zero. Twelve
  Cases cannot share it. Six have a Seed User of their own each,
  `seed-edge-<case-id>-<language>`: `future-and-backdated`, whose days are
  counted from the reference date and so move with it; `large-amounts`, whose
  balance of 8 quadrillion minor units stays in every total after its day;
  `sparse-time-series`, whose trend sums every Account; `entry-template-limit`,
  which holds the 50 Entry templates the list allows and no Entry, so that
  adding another is refused; `scale-break`, whose one dominant asset, alone in
  an Account group, and two dominant liabilities give each section of Assets and
  liabilities a Scale break, whose place or scale another balance could change;
  and `income-statement-trend`, whose range cuts its first and last quarter
  around a month of negative expense, an empty month and a quarter of negative
  Net income, and whose trend sums every revenue and expense Account. Six Cases
  of Recurring entries share `seed-edge-recurring-entries-<language>`, so that
  they are seen in one `Recurring entries` list: `recurring-month-end`, the last
  day of the month beside day 30 and day 31; `recurring-leap-yearly`, February
  29 every year; `recurring-weekend-held-in-month`; `recurring-missed-month`;
  `recurring-entered-by-hand`, under the same Title; and
  `recurring-entered-ahead`, by an Entry dated after the reference date. The
  days of the last three are counted from the reference date. Each states the
  day every row shows and whether it is due as of the reference date. The command
  seeds the shared Seed User, the six of a Case each and the one of the Recurring
  entries, so one `edge` run touches eight Seed Users, and `--reset` resets all
  eight. The Case catalog is
  the list in `packages/seeder/src/edge-cases-*.ts`, built with the books, so it
  cannot drift from them. `pnpm db:seed list` prints it with every Scenario's
  version: each Case's id, purpose, Seed User, Accounts, Entries, days and
  expected results, worded in the `--locale` and counted from the `--date` it
  is given, with the Entry templates and Budgets a Case holds. The seed does not change a Case's Accounts or days, only the time of
  day of an Entry whose Entered at the Case leaves open. Each expected result is
  a read through the Income statement, the Budget page, Assets and liabilities,
  its trend, the Income statement trend, Entry search, the Account trend or the
  list of Entry templates, which for a Recurring
  entry is read with the rule of its Occurrences, and the integration tests assert every one of them, in `en`, `ko`
  and `ja`. No use case returns a Share, because the app derives it from a
  section's totals with `shareOfTotal`; the tests read the totals through the use
  case and apply that function. A feature
  that brings a new corner case adds a Case there and raises the Scenario's
  version.
- **Options.** `--seed` is an integer, default 1. `--date` is the reference date,
  `YYYY-MM-DD`, default today. `--locale` is `en`, `ko` or `ja`, default `en`, and
  sets the Seed User's Language Setting and the wording of its starting Accounts.
- **Output.** The run prints the Scenario with its version, the seed, the
  reference date and the Language it resolved, then its outcome. Put all five
  values in a bug report so someone else can reproduce the run.
- **Database.** `DATABASE_URL`, read from `.env` or the shell.
- **Rerunning.** The same parameters change nothing, say so, and keep every
  Entry added by hand. Different parameters are reported value by value, for
  example `seed: stored 1, requested 2`, and nothing is written. A Seed User
  with no readable run record is reported as incomplete and refused. Without
  `--date` a rerun takes the stored reference date, so rerunning tomorrow is not
  a mismatch; the first run takes today.
- **Reset.** `--reset` returns one Seed User to its seeded state, with the
  parameters given. It checks that the User is a Seed User, deletes it, lets the
  cascades remove what it owns, and seeds it again, all in one transaction: a
  failure leaves the old Seed User as it was. Only Seed Users can be reset, so a
  `test` User without the `seed-` prefix, a Google User and a User with no
  Identity keep all their data.
- **All.** `pnpm db:seed all` seeds every Scenario that exists, except Large, so
  Complex too, about 8,000 Entries for each of three Languages and 24,000 in
  all, in `en`, `ko` and `ja`, and prints each Seed User's outcome. It takes
  `--seed`, `--date` and `--reset`, and no `--locale` and no volume. A Seed User
  it refuses is reported and the rest are still seeded; the command then exits 1.
- **Migration upgrade.** The `Migration upgrade` job of every pull request, and
  `pnpm test:upgrade --base <commit>` locally, seed a throwaway Postgres with
  the base commit's own `pnpm db:seed all --seed 1 --date 2026-01-15`, then
  apply the head's pending migrations. To reproduce a failure by hand, migrate a
  local database with the base commit's migrations, run that seed command at the
  base commit against it, then migrate it with the head.

  The job then runs the base commit's repository integration tests on the head's
  schema: in a checkout of the base commit, `packages/db/drizzle/` is replaced
  by the head's, extra migrations included, and `pnpm exec vitest run --config
  vitest.integration.config.ts --project integration packages/core` runs there.
  The base commit stands in for the previous deployment. It runs whatever the
  comparison concluded, and a failure lists every failed test and its error. To
  reproduce it by hand, check out the base commit, remove its
  `packages/db/drizzle/` and copy the head's in its place, install, and run that
  command.

### Signing in

The Seed User of a Scenario and Language is `seed-<scenario>-<language>`, for
example `seed-empty-ko` or `seed-typical-en`; a Case of the Edge Cases that has
a Seed User of its own is `seed-edge-<case-id>-<language>`, for example
`seed-edge-large-amounts-en` or `seed-edge-entry-template-limit-ko`, and the Cases
of Recurring entries share `seed-edge-recurring-entries-<language>`. Start the app with
`AUTH_TEST_LOGIN=1`, as the local `.env` does, and type the identifier into the
Test sign-in on `/sign-in`. It opens the Seed User rather than creating a User,
and leaves the run record alone.

### Seeding Preview

The shared Preview database is seeded by a workflow, so nobody needs
`PREVIEW_DATABASE_URL` locally. Run **Actions -> Seed Preview database**
(`.github/workflows/seed-preview.yml`) from `main`:

```bash
gh workflow run seed-preview.yml --ref main -f scenario=typical -f locale=ko
gh workflow run seed-preview.yml --ref main -f scenario=typical -f locale=ko \
  -f seed=7 -f date=2026-02-28 -f reset=true
```

- **Inputs.** `scenario` (`empty`, `typical`, `edge`, `complex` or `all`), `seed`, `date`,
  `locale` and `reset`, with the meaning and defaults of the options above. An
  empty `seed` or `date` takes the seeder's default. `all` ignores `locale`.
- **Boundary.** The job runs in the environment `preview-database`, which accepts
  `main` only, and reads `PREVIEW_DATABASE_URL` from it. It runs on a manual
  dispatch and on nothing else: a deployment, a push and a schedule never seed.
  Runs queue one at a time, never cancelling one in progress.
  The target guard still decides: Large is refused on the Preview host.
- **Signing in.** Open a Preview, pass Deployment Protection, and type the Seed
  User's identifier into the Test sign-in, as in "Signing in". Preview sets
  `AUTH_TEST_LOGIN`.
- **Etiquette.** Preview is one database shared by everyone. Seed and reset only
  the Scenario and Language you need: a reset deletes that Seed User and what it
  owns, so someone else checking the same Seed User loses their edits. Do not
  run `all` with `reset` to tidy up. Other Users on Preview, Seed or not, are
  never touched by a run for a different Seed User. Put the Scenario, seed,
  date and Language in the issue or pull request you are checking.

### Safety boundary

Before it writes anything, the seeder reads the host of `DATABASE_URL` and
refuses unless it is `localhost`, `127.0.0.1` or `[::1]`, or the Preview Neon
endpoint hosts committed in `packages/seeder/src/target-guard.ts`: the direct and
the pooled endpoint of `credebi-preview`. The Production endpoint, every other
host and a connection string that names its host in its query are refused,
whatever `NODE_ENV` or any flag says. A refusal writes nothing. The Preview
hosts are refused too for the Large Scenario, before any write: the shared
Preview database stays small.

### The cost of a Large run

A local Large run at the illustrative volume (`pnpm db:seed large`, 120 months,
200 Accounts, 50,000 Entries, English, seed 1) on an empty Postgres 18 in
Docker, migrated and otherwise unused, took 4.3 seconds from the command to its
exit, as `time` reports it. The size is `pg_database_size` before and after the
run, and the tables' `pg_total_relation_size`, which counts their indexes. The database grew from 8.1 MiB to 28.0 MiB, 19.9 MiB for the books: the
`entries` table with its indexes holds 7.4 MiB and `entry_lines`, 100,309 lines,
12 MiB. Entries and size grow in proportion to the Entries asked for, so 1,000,000
Entries would be about 400 MiB. Measured on one laptop in 2026-12; the
time depends on the machine, the size does not.

A Seed User is a User with an Identity of provider `test` whose subject starts
`seed-`. The record of a run -- Scenario, version, seed, reference date and
Language -- is kept in its `name`, written last.

`pnpm db:summarize --date <YYYY-MM-DD>` reads the books of every Seed User in the
database named by `DATABASE_URL` and prints a JSON summary with a
`formatVersion`: per Entry, whether the domain finds it Balanced, with its debit
and credit totals; per Account, its Account balance; and the Net worth on the
given date and on the latest day any Entry falls on. It writes nothing.
`pnpm test:upgrade` runs it after the pending migrations and fails on an
Unbalanced Entry, and runs it before them too, in the base commit's worktree, and
fails when an Account balance or a Net worth differs and no pending migration's
Data change declaration sets `changesBalances`.

## Authentication

Google is the only way to sign in on Production. ADR-0021. Set up once:

1. In the Google Cloud console, create an OAuth client of type **Web
   application**, with the OAuth consent screen published for external users.
   Authorized redirect URIs: `https://<production domain>/auth/callback/google`,
   and `http://localhost:3000/auth/callback/google` for local development. No
   Preview URI: Google accepts no wildcard, and every Preview has its own URL.
2. In Vercel, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (Sensitive) for
   Production and for Preview. Preview cannot finish a Google sign-in, but
   `parseEnv` requires both, as it requires `DATABASE_URL`.
3. In Vercel, `AUTH_TEST_LOGIN=1` for Preview only. Never Production: a
   deployment with it set answers its first request with a 500.

### The Smoke User

The smoke runs read Production signed in as the Smoke User, a User with no
Identity whose one Session does not slide and ends after a year. Seed it, or
rotate its token, from a checkout:

```bash
node tools/seed-smoke-user.ts > smoke-user.sql   # the token is printed on stderr
# run smoke-user.sql on Production: Neon's SQL editor, or psql with the direct URL
gh secret set SMOKE_SESSION_TOKEN               # paste the token
gh variable set SMOKE_SESSION_EXPIRES_ON --body <the date printed on stderr>
rm smoke-user.sql
```

Run the SQL before setting the secret: from the moment it commits, the old token
signs nobody in. The User and its Entry are kept across runs; only the Session
is replaced. Rotate before the year is up, because every smoke run fails on the
day the Session ends, and with them `Production ready`. The `Smoke token expiry`
workflow (`.github/workflows/smoke-token-expiry.yml`) checks
`SMOKE_SESSION_EXPIRES_ON` every Monday and opens a `Rotate
SMOKE_SESSION_TOKEN` issue from 30 days before, or at once when the variable is
unset.

## AWS migration readiness

Three properties are maintained from day one, so a migration replaces `apps/`
and nothing else:

1. Domain logic is runtime-agnostic and pure; route handlers stay thin.
2. Postgres is used portably. No vendor-specific APIs.
3. Background work must not be built on serverless function timeouts. Queues,
   cron, and long-running jobs get a separate worker entry point from the start,
   so only the trigger mechanism changes.
