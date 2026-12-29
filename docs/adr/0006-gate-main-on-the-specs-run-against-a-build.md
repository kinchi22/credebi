# ADR-0006: Gate main on the specs, run against a build

**Status:** Accepted
**Date:** 2026-09-14
**Amended:** 2026-09-22, PR #77
**Amended:** 2026-10-01, PR #165
**Amended:** 2026-10-25, PR #575
**Amended:** 2026-11-15, PR #716
**Amended:** 2026-12-01, PR #1030
**Amended:** 2026-12-06, PR #1194
**Amended:** 2026-12-06, PR #1196
**Amended:** 2026-12-06, PR #1197
**Amended:** 2026-12-06, PR #1203
**Amended:** 2026-12-07, PR #1206
**Amended:** 2026-12-07, PR #1221
**Amended:** 2026-12-28, PR #1999
**Amended:** 2026-12-29, PR #2023
**Amended:** 2026-12-29, PR #2040
**Amended:** 2026-12-29, PR #2047
**Amended:** 2026-12-29, PR #2059

## Problem

ADR-0002 decided that a milestone reaches `main` only with every spec green,
and that the E2E suite is a required check there. Nothing ran the suite on a
pull request. The only job that ran it, `E2E`, was driven by the
`deployment_status` event Vercel sends when a preview finishes building, Vercel
is not connected, and so the job was skipped on every run. "Green, required" in
`docs/ARCHITECTURE.md` was a decision with no check behind it, and the file said
so.

Waiting for Vercel would not have fixed that. A check that only appears once a
third party finishes a deployment is not red when the deployment fails to
happen. It is missing, and a required check that is missing leaves the pull
request waiting, with nothing to say why.

A suite that runs is not enough either, because a green suite never proves a
spec asserts anything. In the original measurement, before the action timeout
introduced in PR #165, Playwright 1.62 ran in this repository against a
server that answers an empty 200 at `/` and 404 everywhere else:

- The three specs in `e2e/health.spec.ts` all fail, in 36 seconds. The re-check
  spec waits out the 30-second test timeout for an element that is not there.
- A planted spec that only calls `page.goto('/')` passes against that empty
  page, as it would against the app.
- With no browser installed, all three specs fail as well, in 5 seconds. Two of
  them never reach a line of the spec: they fail in `browserType.launch`. So
  "every spec failed" alone passes a run in which nothing was asserted.

What separates the real failures from the broken run is where the error points.
In the report, a failure on the spec's own assertion carries an error located in
`e2e/`; the timeout carries one unlocated error and one on the spec line that was
waiting. A launch failure carries only unlocated errors.

Two facts from ADR-0005 bound the job. The app answers 500 without a
`DATABASE_URL`, so the job has to supply one, and `postgres://ci:ci@127.0.0.1:5433/ci`
is asserted by name in `apps/web/server/env.test.ts` for that purpose. And the
`Gates` job builds with no `DATABASE_URL` at all, which is the only thing that
enforces validating the environment at first use rather than at import.

## Decision

**`E2E build` is the merge gate.** It is the run of
`.github/workflows/e2e-build.yml`, a workflow triggered by `pull_request` with
`branches: [main]` and by push to `main` and to `milestone/**`: install, install
Chromium and WebKit (ADR-0029), `pnpm build`, then `pnpm test:e2e`, split by
`--shard` across four legs. A second job waits for them, merges their reports
and carries the name `E2E build`, passing only when every shard passed: a
required check's name must resolve to one run, and the suite on one runner had
reached its time budget (#1019).
`playwright.config.ts` already starts `next start` when `E2E_BASE_URL` is unset,
so no server step is added.
The job depends on no deployment.

- `DATABASE_URL` is set to the dead URL above on the `test:e2e` step and nowhere
  wider. The build step has none, like `Gates`. A job- or workflow-level value
  would reach that build, and in `ci.yml`'s `env:` it would reach `Gates`.
- It does not run on a pull request into a milestone. A feature branch is red
  there by design until its behaviour lands, and ADR-0002 says the suite must not
  block it. The branch filter is on the workflow's trigger, not an `if:` on a job;
  the rejected alternatives say why.
- The push to `milestone/**` is not a gate. #71 decided that trigger after this
  ADR and PR #73 added it, so the milestone is judged by its own specs as each
  Task merges. It is in no ruleset and blocks no merge; the Consequences say
  what reading it is for.
- It is required by the `main` ruleset alone. That is a repository setting, not
  a file.

**`E2E` stays, as a smoke run of what was deployed.** It is not a merge gate. Once
Vercel is connected it is narrowed to production deployments. (Step 8 narrowed
it and moved it to its own workflow, `e2e-deployed.yml`, in ADR-0009.)

**E2E liveness runs in `Gate liveness`.** `pnpm verify:gates:e2e` runs the
Chromium suite in `vitest.e2e-liveness.config.ts`. The suite calls
`runAgainstEmptyPage` from `tools/verify-e2e-liveness.ts`, which starts a server
that answers an empty 200 at `/` and 404 elsewhere, and runs Playwright with
`--workers=4 --retries=0 --forbid-only --reporter=json`. The child process sets
`E2E_LIVENESS=1`, which limits action waits to one second in the shared
configuration. Ordinary local and external app runs do not set it.
`E2E_LIVENESS_WORKERS` replaces the four workers, and `E2E_LIVENESS_EXPECT_TIMEOUT`
(milliseconds) replaces the two-second assertion timeout, which applies under
`E2E_LIVENESS=1` only. A value that is not a positive
whole number is refused. It fails unless:

- Playwright reported no error outside a spec;
- at least one spec ran;
- every test failed, so none passed, passed on a retry, or was skipped;
- every attempt of every test carries an error located under the spec directory;
- the empty page answered at least one request.

The decision is `findLivenessProblems`, a function over the JSON report, tested
with deliberate breakages as inputs in `tools/gates/e2e-liveness-gate.test.ts`.

`Gate liveness` is required by both rulesets and runs on every pull request, so a
spec that asserts nothing is caught on the pull request that lands it on a
milestone, while the owner is reviewing it.

**`Gate liveness` is an aggregate over parallel jobs.** The required name stays
on one job, `liveness-union`, so the rulesets need no change. It needs every
other job of the gate, never skips (`if: always()`), downloads the evidence of
every leg, runs `pnpm verify:gates:e2e:union` on the same commit, and fails
unless the plan, the fixture job and every leg succeeded and the union returns
no problems. The other jobs are `liveness-plan`, which sets the shard count in
one place (`LIVENESS_SHARDS`, four, as measured in the Consequences) and
emits the matrix;
`liveness-fixtures`, which runs the fixture and shape gates, the server-only
build, mutation threshold, migration drift, migration upgrade and migration
constraints fixtures one after another because some probes edit source files in
place; and
`liveness-shard`, one matrix leg per shard, which runs the empty-page specs for
its shard and uploads its evidence whatever its outcome. A cancelled, failed,
timed-out or skipped job, or a missing evidence file, fails the aggregate. On a
pull request classified Markdown-only, with a fail-closed fallback, the shard
legs run no step, the fixtures job runs only its setup and `pnpm verify:gates`,
and the aggregate only requires every job to have succeeded. Like `E2E build`'s
required result, the aggregate needs every leg and fails unless all succeeded;
unlike it, it runs under `always()` rather than `!cancelled()`, and it also
needs the plan and the fixtures job.

**One shard at a time, and the union judged apart.** `E2E_LIVENESS_SHARD=i/N`
makes the command pass `--shard=i/N` to Playwright and apply every rule above to
its own share, including a request count above zero for that shard.
`E2E_LIVENESS_EVIDENCE=<file>` makes it write its evidence whatever the outcome:
the request count and the JSON report, or `null` when Playwright wrote none.
Without a shard the command runs the whole suite in one process.
`pnpm verify:gates:e2e:union --shards N --evidence <directory>` collects the
inventory with `playwright test --list` on the same checkout, reads every
`*.json` in the directory, and fails unless `findUnionProblems` returns nothing.
That function takes the inventory, the evidence files (each possibly unreadable)
and the expected number of shards. It returns a problem for a count of evidence
files other than N, an unreadable, truncated or misshapen file, a request count
that is not a whole number of at least zero, a shard that wrote no report, any
problem the per-shard rules find, and any difference between the inventory and
the union by `compareTests`: a test missing, an extra test, a test run by two
shards, or a parameterised case run fewer times than collected.

**Bound action and assertion waits instead of reducing the test budget.** Empty-page actions
wait for elements that will not arrive. Limiting those waits preserves the test
and navigation budgets. A slow spec can still spend its longer test budget on
hooks or other waits outside the action limit.

Web-first assertions wait for elements that will not arrive too, so liveness
also shortens the assertion timeout to two seconds. This cannot turn a spec that
asserts nothing into a failing one: such a spec calls no assertion, so no
timeout is consulted, and it still passes. An assertion that holds against the
empty page holds at once, however short the timeout, and the gate wants it to
pass. A shorter timeout only makes an assertion that cannot hold fail sooner,
which is the outcome the gate requires. Test and navigation timeouts keep their
normal budgets.

`expect.poll` with no timeout of its own inherits the two-second assertion
timeout under liveness. It is safe for the same reason: a poll that holds on the
empty page passes whatever its timeout, and one that cannot hold fails, only
sooner.

Four workers make the command's parallelism explicit on local machines and CI.
This is a bound for the empty-page workload, whose time is mostly waiting. It
says nothing about the app suite: `E2E build` runs on two workers in every CI
mode, chosen by the measurements under Consequences, and local app runs keep
Playwright's worker default.

`pnpm verify:gates:e2e` runs the Chromium regression suite in
`vitest.e2e-liveness.config.ts`. It exercises rejection of a passing spec and a
browser launch failure, and compares the full run's tests with Playwright's own
discovery by file, line, column, title path and project, counting multiplicity. Its
fixtures live in `fixtures/e2e-liveness/`. This suite is outside `pnpm gates`,
which remains runnable without a browser. The full app run has no Vitest test
timeout: each Playwright spec retains its budget, and the existing 40-minute
CI job limit bounds the aggregate run as the suite grows. The two rejection
fixtures retain the browser suite's five-minute test timeout. Configuration
tests check the liveness action limit, the assertion-timeout default and
ordinary local and external defaults without browser timing fixtures.

**A liveness script is in `pnpm gates` only when the check it proves is there.**
The same rule keeps `verify:gates:mutation` out of `pnpm gates:local`, which
does not run `test:mutation`. `pnpm gates` leaves out these:

| Script | Reason |
| --- | --- |
| `verify:gates:e2e` | Needs a browser; `test:e2e`, the check it proves, is outside too |
| `verify:gates:e2e:union` | Judges the evidence of CI's shards |
| `verify:gates:upgrade` | Takes 3 to 5 minutes in CI; `test:upgrade`, the check it proves, is outside too |
| `verify:gates:constraints` | `db:constraints`, the check it proves, is a step of `Integration` and outside too |

`test:e2e` needs a browser, and CI is already the stronger claim (ADR-0002).

## Consequences

`Gate liveness` was tuned on standard `ubuntu-latest` runners (#1193): each of
nine configurations, worker count 2, 3 and 4 crossed with an assertion timeout
of Playwright's default (5 s), 2 s and 1 s, ran five times, and none failed in
any run. Medians over five runs, in seconds:

| Workers | Assertion timeout | E2E liveness step | Whole job |
| ------- | ----------------- | ----------------- | --------- |
| 2 | 5 s (baseline) | 1019 | 1205 |
| 2 | 2 s | 887 | 1050 |
| 2 | 1 s | 942 | 1124 |
| 3 | 5 s | 665 | 826 |
| 3 | 2 s | 593 | 783 |
| 3 | 1 s | 622 | 786 |
| 4 | 5 s | 540 | 709 |
| 4 | 2 s | 515 | 688 |
| 4 | 1 s | 577 | 757 |

Runner preparation (checkout, install and browser download) took about a
minute and the other gate steps about two minutes in every configuration. Four
workers with a two-second assertion timeout was the fastest median, so they are
the defaults by the stated rule, not a clear win: the three four-worker
configurations lie within each other's noise. The liveness step spread within
one configuration is about 150 seconds (466 to 611 at 4 workers and 2 s), the
4-worker, 1 s runs split into two groups (457 and 464 against 577, 598 and 599),
and all 45 jobs ran together under queue contention. The job fell from about 20
to about 11.5 minutes. The five-minute target is not met; further reduction
needs sharding.

Sharded on standard `ubuntu-latest` runners (#1202): two and four shards, each
five times, as the full pipeline of fixtures job, shard legs and union job, run
one after another. Medians over five runs, in seconds:

| Shards | Slowest leg's liveness step | Wall clock | Runner minutes |
| ------ | --------------------------- | ---------- | -------------- |
| 2 | 322 | 433 (406 to 454) | 14.7 |
| 4 | 163 | 274 (252 to 293) | 16.9 |

Medians of the other parts, in seconds, two shards and four: queue 20 and 4,
runner preparation 67 and 73, fixtures job 143 and 146, union job 30 and 22,
and the union job's own wait for a runner 3 and 2 (17 to 19 in two of the ten
runs). The per-run data is in the comment on #1188.

Two shards missed five minutes in all five runs; four met it in all five, and
every job passed in every run. Four is therefore the shard count
(`LIVENESS_SHARDS`). Against the single tuned job (about 11.5 minutes and 11.5
runner minutes), `Gate liveness` takes about 4.6 minutes and uses about 5 more
runner minutes.

Measured peaks of concurrent jobs: 3 for one pipeline of two shards and 5 for
four; 6 and 10 for two such pipelines started together; 13 for one whole pull
request with four shards, counted from the jobs of the CI and `E2E build` runs
of #1206. Estimated, not observed: two whole pull requests at once would demand
26 jobs with four shards and 22 with two, above the account's limit of 20, so
some jobs would wait.

Amended 2026-12-28: `Mutation testing` runs as four shard legs and an aggregate
job (ADR-0004), which adds three concurrent jobs to a pull request. Measured on
#1999, counted from the job times of its CI and `E2E build` runs: 16 jobs of one
pull request ran at once. The 13 and the 26 above were counted before the split.
Estimated, not observed: two whole pull requests at once would now demand 32
jobs, above the account's limit of 20.

Amended 2026-12-29: **`E2E build` runs on two workers** in the strict shards, the
existing-specs shards and the Feature-specs leg (#1983). The rule was the fastest
of two, three and four workers with no failed and no flaky test in any of five
full strict runs of four shards, on the standard four-core runner that also
serves the app and Postgres. A sweep is those fifteen runs, one after another,
with the three counts interleaved. Wall clock is from the first shard's start to
the end of the report merge, the slowest step is the longest shard's test step,
and failed and flaky count tests over the five runs. It was measured in two
rounds, the second because the first found no count that met the rule.

The first round, on `main` at `cb07e0d1` with the gate's own traces (the first
retry), found no count that met the rule, two included:

| Workers | Wall clock, median (range), s | Slowest step, median, s | Failed | Flaky |
| ------- | ----------------------------- | ----------------------- | ------ | ----- |
| 2 | 945 (923 to 1024) | 803 | 0 | 8 |
| 3 | 850 (781 to 960) | 657 | 0 | 9 |
| 4 | 919 (683 to 1188) | 665 | 3 | 15 |

The owner kept the rule rather than accept a count no flakier than two. #2003
fixed the flaky specs it could, #2002 stays open for the rest, and the second
round measured `main` at `851a4151`. The count comes from this sweep:

| Workers | Wall clock, median (range), s | Slowest step, median, s | Failed | Flaky |
| ------- | ----------------------------- | ----------------------- | ------ | ----- |
| 2 | 990 (896 to 1120) | 834 | 0 | 0 |
| 3 | 839 (790 to 951) | 686 | 0 | 1 |
| 4 | 762 (667 to 833) | 618 | 0 | 1 |

Two is the only count that met the rule. It is what Playwright picked on that
runner already, so the decision buys no time; it states the count, so that a
larger runner or a new default does not change it unmeasured. Three and four
workers are 15% and 23% faster by median and each missed the rule by one flaky
test in one run: `landing.spec.ts`, the sample Entry staying open back at the
top, at three, and `unsaved-entry-input.spec.ts`, a session cookie restored
after Sign out (#2007), at four.

The sweep taken (run 52301636639) kept a trace of every failed attempt, flaky
ones included, the same for all three counts: actions and console, without DOM
snapshots or screenshots. Two earlier sweeps of the second round
recorded more and were discarded, because recording changes what is measured.
The first (52272344641) kept snapshots and screenshots, the second (52288576367)
snapshots alone:

| Workers | Snapshots and screenshots: clean runs, failed, flaky | Snapshots: clean runs, failed, flaky | Taken: clean runs, failed, flaky |
| ------- | ----------- | --------- | --------- |
| 2 | 5 of 5, 0, 0 | 4 of 5, 0, 1 | 5 of 5, 0, 0 |
| 3 | 2 of 5, 3, 3 | 4 of 5, 1, 0 | 4 of 5, 0, 1 |
| 4 | 0 of 5, 4, 4 | 0 of 5, 7, 6 | 4 of 5, 0, 1 |

The Entry search test of `long-log-expansion.spec.ts` ran past its 90-second
budget with snapshots and screenshots in three runs of five at three workers and
all five at four, and with snapshots alone in one and four; never at two. Other
tests failed or flaked there too, and whether recording played a part in those
is not known. Among them `select-entries.spec.ts:485` was flaky once at two
workers, with snapshots alone.

Both discarded sweeps were still running beside the one taken, so 13 of its 15
runs overlapped one of them. Each shard had a runner of its own.

The cost of recording, as test time of the shard that holds
`long-log-expansion.spec.ts` at three workers: 1542 seconds with no trace, 1882
(+22%) with snapshots and 2763 (+79%) with snapshots and screenshots, one run
each. For the trace that was kept, two runs with it averaged 1629 seconds (1895
and 1363) and two without it 1713 (1831 and 1595), so its cost does not show
above the spread between runs. That sweep left the gate's own trace setting as
it was, the first retry.

Amended 2026-12-29: **the strict shards record every attempt**, with actions and
console, and without DOM snapshots or screenshots, and keep the traces of failed
attempts and of retries (`retain-on-failure-and-retries`), the owner's decision
(#2031). A test that passed at once leaves none. It replaces the trace of the
first retry, which gave a flaky test a trace of the attempt that passed and none
of the attempt that failed, so several causes in #2002 could not be found. The
owner accepts that a retry no longer records DOM snapshots and that no trace
holds network, which Playwright 1.62.1 records only with snapshots. A spec file
that sets its own trace, as `unsaved-entry-input.spec.ts` does, keeps it.
Advisory runs, the liveness run, local runs and runs against a deployment, the
smoke runs among them, keep their traces as before.

Amended 2026-12-29: **four shards stay, and the target of #1978 is the running
time of `E2E build`** (#2041). The shard counts were measured against the target
then set, a median of 10 minutes and a maximum of 12 from the start of the
workflow to the end of `E2E build`, waiting for a runner included. Six and eight strict shards, on two workers, each ran five full
strict runs one after another on `main` at `1e2235e3`, all successful, with no
failed and no flaky test. Total is the time that target judged. Running only is
the classification, the longest shard job and the aggregate, without their
waits.

| Shards | Total, median (range) | Running only, median (range) |
| ------ | --------------------- | ---------------------------- |
| 6 | 16m17s (12m40s to 19m42s) | 10m49s (9m35s to 11m41s) |
| 8 | 9m28s (8m46s to 16m18s) | 8m47s (8m05s to 9m21s) |

| Run | 6 shards: total, running only | 8 shards: total, running only |
| --- | ----------------------------- | ----------------------------- |
| 1 | 18m40s, 11m41s | 16m18s, 9m21s |
| 2 | 19m42s, 10m49s | 9m28s, 8m05s |
| 3 | 16m17s, 10m57s | 8m46s, 8m26s |
| 4 | 12m40s, 9m35s | 9m24s, 8m47s |
| 5 | 14m24s, 10m21s | 9m39s, 9m09s |

The load was not the same for the two counts. All six-shard runs, and eight-shard
runs 1 and 2, reached the account's limit of 20 concurrent jobs. Eight-shard
runs 3 to 5 ran almost alone, with a peak of 10, 8 and 8 jobs of this
repository. Only run 1 of eight passed the maximum, and it waited for runners.

One pull request into `main` peaks at 16 jobs with four shards, observed on
#1999. Estimated, not observed: 18 with six and 20 with eight, the whole limit,
so overlapping pull requests would wait longer for each other.

The owner decided to keep four shards: six and eight missed the target then
set, and eight would, by estimate, take one pull request to the account's limit.

The owner then changed the target to the running time, waits excluded: a median
of at most 14 minutes and a maximum of at most 16. The waits come from the
account's limit of 20 concurrent jobs and are not judged. The 11 successful
strict runs on four shards since the cheaper specs merged (52436011926 to
52465850456), Markdown-only runs left out, meet it: 13m26s by median and 15m12s
at most. Their total was 20m47s by median and 31m50s at most, and in 8 of them a
shard waited more than three minutes for a runner.

Measured on the first CI run of the change that added `E2E build`: in `E2E build`, the chromium
install took 24 seconds, `pnpm build` 10 and `pnpm test:e2e` 4, three passed and
none retried; in `Gate liveness`, the chromium install took 22 seconds and the
liveness run 32. Locally the same build takes 70 seconds and the liveness run 36.
The build in `E2E build` had the same turbo hash as the one in `Gates`, which is
the evidence that no `DATABASE_URL` reached it. Chromium, and WebKit since
ADR-0029, are installed twice for a pull request into `main`, once per job,
uncached. Before PR #165, a missing element could consume a spec's full timeout.
The action limit now bounds those element waits, while test budgets still bound
hooks and other waits.

Measured for PR #165 on `main` at `4742d42`, the 11 brand specs took 60.0 seconds
with two workers and the ordinary action budget, then 26.6 seconds with the
one-second action limit and the same failure locations. The full 48-spec
liveness run took 73.9 seconds. These measurements cover the app suite alone;
the two rejection fixtures add their own browser setup and report processing.

The gate is a repository setting as much as a file. `E2E build` blocked nothing
until the owner added it to the `main` ruleset's required checks, which was done
by hand after that change merged, on 2026-09-14. At the same time every required
check in that ruleset was restricted to GitHub Actions as its source, as the
`milestone` ruleset's already were: with "any source", GitHub's documentation
says anyone with write access, or a GitHub App allowed to write checks or commit
statuses, can set a check's state without the job running.
No gate reads a ruleset, so either setting can be undone without a diff.

ADR-0002's "red specs as a progress bar" is read from the push run on the
milestone branch, which #71 decided and PR #73 carried into the workflow's
trigger list, its header and `docs/ARCHITECTURE.md` in one commit. That run is
advisory: it is in no ruleset, it blocks no merge, and it is read by the driver,
at a named step in `/implement-issue`'s loop, after each Task merges. It has to
be read rather than enforced, because no gate can tell a spec that is still
waiting for its Task from one that regressed. A pull request onto a milestone
runs nothing, so the suite before a merge is still read by running it locally.

`E2E build` keeps the config's two retries in CI, so a flaky spec can pass the
gate on its second attempt. Liveness runs with none, but it tests that a spec
can fail, not that it fails consistently.

Liveness proves each spec fails against an empty page. It does not prove a spec
asserts the right thing, and it would fail a correct spec whose requirement an
empty page happens to meet -- that an unknown path answers 404, for instance.
The same goes for specs that share state: when a `beforeAll` hook fails, or a
test in a serial describe block, Playwright marks the tests after it skipped, and
this script reports a skipped spec. There is no exemption for either; one would
be a change to this script, and a decision to take when such a spec exists.

The located-error rule separates "failed on its own line" from "never started".
It does not separate an assertion from a network error thrown by the spec's own
`page.goto`. The request count covers the case where nothing reached the empty
page at all, not a run where only some specs did.

The runner's server and Playwright process are now
exercised by the Chromium regression suite as well as by the full app suite.
`tools/**` remains outside the mutation threshold (ADR-0004). Before the script
first landed it was checked by hand: exit 0 against the real suite, exit 1
naming two specs with no browser, exit 1 naming a planted spec that only opens
the page. Thirteen hand-made mutants of `findLivenessProblems` were each killed
by its test file.

The runner lives in `tools/`, which no one owns (ADR-0002), so it can be weakened
in a pull request onto a milestone that needs no approval. The same exposure
applies to `vitest.e2e-liveness.config.ts`, the command in `package.json` and the
fixture Playwright configuration. The step that runs the command is in
`.github/`, which is owned. These supporting files remain outside the owned
paths under the existing review policy; a PR into `main` still requires approval.

## Rejected alternatives

**Make the `deployment_status` job the gate.** It has never run, and when it does
it depends on a third party deploying: a deployment that never happens leaves a
required check missing rather than failed.

**A step inside `Gates`.** `Gates` runs on pull requests into a milestone, where
the specs are red by design, and it builds with no `DATABASE_URL`. Running the
suite there blocks the feature branches ADR-0002 says it must not, and supplying
the variable there removes the only check that validation is lazy.

**Run `E2E build` on every pull request and require it only on `main`.** On a
milestone it is red on every feature pull request until the last one, and a
check allowed to be red is only worth having when someone's job is to read it.
There nobody's is: ADR-0002 gives a feature pull request no reviewer, and the
check would report on specs that branch was never meant to satisfy. The
advisory push run is allowed to be red too, and the reader is what separates
them -- it lands on the milestone as it now stands rather than on one branch's
proposal, and `/implement-issue`'s loop names the driver as the one who reads
it and tells a spec waiting for its Task from a regression (#71).

**A job in `ci.yml`, scoped by `if:` to pull requests into `main`.** It was the
first version of the gate, chosen because `Spec isolation` and
`Apply migrations` are scoped that way, and review found it fails open. GitHub
reports a job skipped by `if:` as successful, including to a required check. A
pull request opened into a milestone skips the job; retargeted to `main` later
-- which GitHub does by itself to open pull requests when their base branch is
merged and deleted -- it gets no new run, because a base change is an `edited`
event and `pull_request` does not listen for it by default. The skipped,
successful check would stand. A workflow filtered out by `branches:` reports no
check at all, so the same pull request waits for a run. Listening for `edited`
instead would rerun every job in `ci.yml` whenever a title or description
changed.

**Liveness inside `E2E build`.** It reuses that job's chromium, but it would run
only into `main`, so a spec that asserts nothing would sit on a milestone, with
feature work built against it, until the milestone was finished.

**"Every spec failed" as the whole liveness rule.** The run with no browser
passes it.

**E2E liveness in `pnpm gates`.** It needs a browser installed; its original
three-spec run took about 36 seconds. `test:e2e`, the suite it checks, is outside
`pnpm gates` already.
