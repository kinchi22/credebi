# ADR-0041: Leave Resend out of the healthcheck

**Status:** Accepted
**Date:** 2026-12-13
**Amended:** 2026-12-30, PR #2114

## Problem

ADR-0020 makes `health.get` the deployment's healthcheck and says every external
component the app depends on reports through it as a named component, so the
smoke run fails when one is down. Credebi now depends on Resend to deliver a
Message to the owner.

## Decision

Resend is not a named component of `health.get`. This is an exception to
ADR-0020's rule, for two reasons:

- Checking it costs an API call to Resend on every healthcheck, and the
  healthcheck is public and unauthenticated.
- An outage of Resend breaks only the Message to the owner. Every other feature
  serves normally, so the deployment can serve and the smoke run must not fail
  on it.

A failed delivery is reported where it happens: the Resend adapter logs it
through the `Logger` port and the User is told sending failed.

The Assistant's model provider, Anthropic, is not a named component either, for
the same two reasons: a check is a paid call, and its outage breaks only the
Assistant.

## Consequences

- A missing or wrong Resend key is not caught by the smoke run. `parseEnv`
  refuses a Production start without the key and both addresses, which catches
  absence but not a revoked key.

## Rejected alternatives

- **Probe Resend as a component.** An API call per healthcheck, and a Resend
  outage turns the smoke run red though nothing about the commit is wrong.
