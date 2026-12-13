# ADR-0041: Leave Resend out of the healthcheck

**Status:** Accepted
**Date:** 2026-12-13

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

## Consequences

- A missing or wrong Resend key is not caught by the smoke run. `parseEnv`
  refuses a Production start without the key and both addresses, which catches
  absence but not a revoked key.
- A later dependency judged the same way, one whose outage breaks one feature
  and whose check costs a call, is left out too and recorded here or in an ADR
  of its own.

## Rejected alternatives

- **Probe Resend as a component.** An API call per healthcheck, and a Resend
  outage turns the smoke run red though nothing about the commit is wrong.
