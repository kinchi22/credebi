# ADR-0037: Use what is Baseline newly available

**Status:** Accepted
**Date:** 2026-12-05

## Problem

No browser support policy existed, so whether a web platform feature could be
used was decided case by case. The Date presets popover is portalled to `body`
and placed by coordinates measured once on open, so it drifts from its trigger
when the window is resized, and it can overflow the viewport's right edge.
CSS anchor positioning solves both in the browser's layout with no script, and
it is Baseline newly available since January 2026 (Chrome and Edge 125,
Safari 26, Firefox 147; `position-try-fallbacks` from Chrome and Edge 128,
which named it `position-try-options` in 125-127), not yet widely available.

## Decision

**A web platform feature may be used once it is Baseline newly available**:
supported by the current stable release of Chrome, Edge, Firefox and Safari.
No fallback is written for browsers older than that. A feature that is not yet
Baseline needs an ADR of its own.

## Consequences

- A User on a browser older than the current stable releases may see a feature
  misbehave, here a popover placed wrongly, with nothing to fall back on.
- Anchor positioning is checked by specs in Chromium alone: mobile WebKit
  runs only the `@webkit` specs at a phone viewport (ADR-0029), where the
  popover does not exist. Support in Firefox and desktop Safari rests on
  Baseline's data, not on a spec.
- Partial implementations count as support when the parts used work; caniuse
  marks Safari 26 and Firefox 147-150 partial for anchor positioning.
- A script measures whether the day picker's popover fits on either side of its
  field, and stands it against the viewport's foot when it fits on neither. The
  browser's own fallbacks are not enough there: a browser keeps the last one
  that worked while that one still fits, and a fallback at the viewport's foot
  nearly always does, so the popover would stay there after a side fits again.

## Rejected alternatives

- **Baseline widely available** (30 months since newly available). Anchor
  positioning would wait until mid-2028, and the popover would keep a script
  re-measuring it on every resize and reflow.
- **Listing a minimum version per browser.** Needs updating by hand at every
  release and says no more than Baseline already does.
- **Keeping the measured position as an `@supports` fallback.** Two
  positioning paths for one popover, the older one carrying the defect being
  fixed.
