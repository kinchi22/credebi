# ADR-0018: Log infrastructure failures through a port

**Status:** Accepted
**Date:** 2026-09-17
**Amended:** 2026-12-19, PR #1525
**Amended:** 2026-12-19, PR #1540
**Amended:** 2026-12-25, PR #1794
**Amended:** 2026-12-29, PR #2077
**Amended:** 2026-12-30, PR #2114

## Problem

Every Postgres adapter turns a database failure into a value: the health probe
into `false`, the entry repository into `DEPENDENCY_UNAVAILABLE`, with a generic
message because a message can reach an HTTP response. Nothing recorded what the
failure was.

That cost a diagnosis on the first merge of the entries milestone (#23). The
Production smoke run failed on `/entries` on all three attempts, and passed
unchanged when re-run on the same deployment. The page had errored, and nothing
recorded why: the health specs accept `unreachable`, and the repository's error
carries only its generic message.

Logging the thrown error as it is would leak. drizzle 0.45 wraps every query
failure in a `DrizzleQueryError` whose message quotes the query and its
parameters, a memo among them, and whose `params` field holds them again. A pg
error's `detail` can quote the row it refused. A generic serializer, pino's
included, copies all of it.

## Decision

- **A `Logger` port** in `packages/core/src/logging/ports`, with three methods,
  `error(fields, message)`, `warn(fields, message)`, added by #1488, and
  `info(fields, message)`, added by #2071. A `warn` or `info` line takes the
  same fields under the same rules as an `error` line, and is written at its own
  level. `fields` carries an `event`, a stable
  dotted name such as `entries.search_failed`. Adapters take a logger as an argument, as
  they take a connection string, and a use case that reports, as sign-in does,
  takes it in its dependencies.
- **The compiler keeps raw errors out.** A field holds a string, a number, a
  boolean or an `ErrorDescription`, and `ErrorDescription` is branded, so only
  `describeError` makes one. Unbranded, an `Error` would pass for a description,
  since it has a `name` and a `message` too. A caught `unknown` and any other
  object are refused as well.
- **`describeError`** in `packages/core/src/logging/domain` is how an error
  reaches a log line, with one exception: a failed call of the Assistant to its
  model logs names and codes alone, as below. It follows `cause`, and the first error of an
  `AggregateError`, to the innermost error, and keeps its name, a string `code`
  (a SQLSTATE, or a system code such as `ECONNREFUSED`) and its message. A
  query error with no cause keeps its name only. It is pure, so mutation testing
  measures it.
- **What is logged:** a failed read or write in the entry repository, a stored
  entry that breaks a rule, and a health probe that could not reach Postgres.
  Each is an `error`. An authentication refusal is a `warn`: a sign-in Google
  refused (`auth.google_sign_in_refused`), a presented Access token that is not
  live (`mcp.access_token_not_live`) and an `invalid_grant` answer from the token
  endpoint (`oauth.token_invalid_grant`). A User cancelling at Google is a `warn`
  with its own event, `auth.google_sign_in_cancelled`. Google refusing the
  credentials of the app is an `error`, `auth.google_client_rejected`, and only
  Google's own answer at the token endpoint produces it, never anything a
  callback URL carries. No
  refusal line carries a token, an IP address or a User id, and the responses
  to clients do not change. A Registration is an `info`
  (`auth.user_registered`), written by sign-in with no field but the event name,
  so it names nobody. Each call of the Assistant to its model is one line with
  the model, the duration and an outcome code, and the token counts where it
  was answered: a usable answer is an `info` (`assistant.model_called`), a
  refused key or spent credit an `error` (`assistant.key_refused`,
  `assistant.credit_spent`), and any other failure a `warn`
  (`assistant.model_failed`). A failed call is described by the name of the
  error caught, the code of its innermost cause, the HTTP status and the
  provider's error type, never by `describeError` whole, since the message can quote what was sent.
- **A request that fails on the server is logged too**, through Next's
  `onRequestError` hook in `apps/web/instrumentation.ts`, as `request.failed`:
  the method, `routePath`, `routeType`, `renderSource`, the digest Next prints,
  `alreadyLogged` when the error was already logged by an adapter or an entry
  point, and the error as `describeError` describes it. The headers, which carry
  cookies, and the path, which carries the query string, are left out.
  `apps/web/server/request-error.ts` builds the line, so it is unit tested and
  measured; `instrumentation.ts` only wires it. A failure `readSection` catches
  never reaches the hook, so `readSection` writes `request.failed` itself.
- **pino writes the lines**, in `apps/web` alone. The composition root builds
  one logger (`apps/web/server/logger.ts`) that writes one JSON object per line
  to stderr, synchronously: the level as a label, the time as ISO 8601, and no
  `pid` or `hostname`. Core never imports pino.
- `packages/core/src/logging` is the second shared module beside `money`, with a
  domain and a port and no adapter. Every adapter, use case and entry point
  reports the same way, and what may be logged is a rule worth measuring rather
  than repeating.

## Consequences

A failure now has an event name and a code to search for in the platform's
logs, and `health.probe_unreachable` says why the health panel is amber.

pino brings 13 package versions. None has an install script, and each bump is
a diff under `minimumReleaseAge`. Its transports run in worker threads, which do
not suit a serverless function, so none is used, and its error serializer is
bypassed rather than configured: an adapter logs a description, never an error.

A driver message can still name a host, a port or a user. That is acceptable in
a server log and is why the HTTP message stays generic. A message that quotes a
value from a column whose input syntax failed, such as a malformed date, can
still reach the log; the app parses those before they reach the driver.

Next prints a request error in its own format as well, and that cannot be
switched off. When the database does not answer a read of entries for the app's
pages, what is left therefore depends on where the failure is caught. The
adapter's line is always there, with the driver's code when the error has one.
A failure that reaches the hook adds the `request.failed` line with the route,
and Next's own error. One `readSection` catches adds `request.failed` alone. One
a Server Action catches and answers adds nothing. No identifier joins the
adapter's line to `request.failed`, until a request id exists.

`apps/web/instrumentation.ts` sits outside the folders
`eslint-plugin-boundaries` classifies, like `next.config.ts`. It imports two
files from `server/` and holds no logic, and the logic it wires is checked
where it lives. It takes its logger from `getReportingLogger` in the composition
root, which reads the environment on the first failure and never at import, so
the build needs no `DATABASE_URL`.

Synchronous writes to stderr cost a system call per line. Only failures,
authentication refusals, Registrations and the Assistant's model calls are
logged, so the cost lands on requests that are already failing or refused, once
on a User's first sign-in, and on a message whose model call costs far more.

The adapters' integration tests pass a recording logger and assert the event,
the code and, for a refused write, that the memo is absent. The pino logger has
a unit test of its own, and `@ts-expect-error` lines beside it fail the
typecheck if a raw error, a caught value or an object ever becomes a valid
field. Nothing tests that the platform keeps stderr.

A field cannot hold a nested object. When one is needed, the value type grows
by a named, branded shape, as `ErrorDescription` did.

Adding a logged event means naming it and choosing its fields where it is
written; the port does not grow a method until another level is needed.

## Rejected alternatives

**Wrapping each page and action in a try/catch that logs.** It repeats in
every route what the framework already reports once, and a route that forgot
it would fail silently.

**`console.error` in each adapter.** No dependency and the smallest change. It
cannot be tested without spying on `console`, and each adapter would decide for
itself what of an error to print.

**A console-backed implementation of the same port.** No dependency, the same
line. The owner preferred an established library for the format, levels and
child loggers as logging grows.

**pino inside core.** Next.js loads pino as an external package, so with pnpm's
strict layout the package that imports it must list it, and core would then
depend on a runtime library for what a port expresses in four lines.

**pino's own error serializer with a redaction list.** It copies every
enumerable field, so the list would have to name every field every driver might
add. Describing the error before logging it names the fields that are kept.

**The describer and the port in `packages/db`.** That package already knows
drizzle and pg, but mutation testing does not cover it, so the rule that keeps
parameters out of the log would be checked by integration tests alone.

**A describer and a port in each feature.** No shared module, and two copies of
the same rule to keep in step.
