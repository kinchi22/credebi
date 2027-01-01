# ADR-0030: Draw charts with Recharts

**Status:** Accepted
**Date:** 2026-10-28
**Amended:** 2026-12-24, PR #1771, which says a bar inside a table's row is not a chart;
amended rather than superseded by the owner's choice
**Amended:** 2027-01-01, PR #2197, which lets a list or a summary stand as a chart's text
and a daily chart draw up to ten years; amended rather than superseded by the owner's choice
**Amended:** 2027-01-01, PR #2270, which has the app answer a chart's arrow keys in place of
Recharts' keyboard navigation; amended rather than superseded

## Problem

The Assets and liabilities trend (#551) is the app's first chart: three monthly
lines with a dot on every month, a zero line, a tooltip and a legend that hides
and shows each line. It is not the last. The reports already in the app invite
others: a stacked area of what makes up the assets over time, monthly revenue and
expense as bars, the share of each expense Account, and possibly a flow from
revenue into expense.

The app has no charting dependency, and drawing each of those by hand in SVG
would mean writing scales, axes, ticks, curves, hit-testing and keyboard
navigation again for each kind of chart. #551 also requires chart values to be
reachable without relying on sight alone, so a chart has to be navigable by
keyboard and show its values as text.

The candidates were checked on 2026-10-28:

- `recharts` 3.10.1, released 2026-10, React components that render SVG,
  covering lines, areas, bars, pies, treemaps and Sankey flows, with keyboard
  navigation of a chart's points (`accessibilityLayer`) on by default.
- `@nivo/line` 0.99.0, last released 2025-05, SVG or canvas, the most polished
  defaults of the four, with no keyboard navigation in its line chart.
- `echarts`, the most chart types, drawn on canvas.
- `chart.js`, small, drawn on canvas, with Sankey flows from a plugin.

The prototype on `prototype/assets-and-liabilities-trend` drew the trend with
Recharts in three layouts and settled the look in #551: monotone lines, a dot on
every month that grows and gains a white outline under the pointer, a
horizontal grid, a dashed zero line, a tooltip card, and a legend below the
chart that toggles its lines.

## Decision

**Every chart in the app is drawn with `recharts` 3, a dependency of
`apps/web`.** No other charting library is added, and no chart is drawn in
hand-written SVG. A bar inside a table's row, whose figures stand in the row as
text, is not a chart in the sense of this decision.

**A chart is a client component and receives its data already computed.** What
a point's value is, such as a month's total assets, is decided in `domain/` and
reaches the chart through the existing read path. The chart decides only how the
values are drawn.

**A chart's colours are Semantic tokens**, passed as `var(--color-...)`, never a
literal colour, so a chart follows `docs/DESIGN.md` as the rest of the page does.
Two series never differ by colour alone: they differ by a stroke pattern or a
label as well.

**The look every chart shares -- axes, grid, tooltip and dots -- is written once
in `apps/web/components/`, beside the first chart.** It moves into `packages/ui`
when a second chart reuses it, not before.

**A chart is navigable by keyboard and shows its values as text** in its
tooltip. It keeps Recharts' accessibility layer, which makes it focusable, but
the app answers its arrow keys and hands Recharts the point to show (see
Consequences), and its data is also readable as text on the same page, by a
screen reader too: in a table, a list or a summary. A chart of the Entries a
page lists, as the Account trend is, needs no table of its own: that list, with
a summary of what it does not state, such as a balance, is enough.

## Consequences

Recharts brings its own dependencies, `@reduxjs/toolkit`, `react-redux` and
`immer` among them, and `react-is` as a peer of the app. The JavaScript of every
page that draws a chart grows by them.

Its defaults look plain. The look settled in #551 is reached through its own
API -- curve types, custom dots, tooltip content and SVG gradients -- so a
chart's code is longer than its defaults would need.

Recharts draws SVG, which grows slow with thousands of points. A monthly trend
over the longest range #551 allows has 600 points per line, within what it
draws comfortably. A chart of daily values, as the Account trend is, draws every
day of at most ten years, 3,653 points, with no dot on each day, and a longer
range is refused, not reduced. It was measured on 2027-01-01 at 3,653 days, in
Chromium at 390 by 844 against a production build, and on a phone not at all.
The chart appeared 0.7 to 1.0 seconds after navigation, and with the CPU
throttled four times 1.6 to 1.9 seconds for the line and 2.7 to 2.9 for the
bars, which the owner accepted. Pointer and touch moved the tooltip in a median
under 30 milliseconds.

Recharts' keyboard moves its tooltip one point for each arrow key, from where
the keyboard last left it and not from where a pointer did. Catching it up by
repeating arrow keys took a median of about 0.5 seconds a press at that length,
and about 2 seconds throttled, which the owner did not accept. The app answers
the arrow keys itself instead and hands the chart the point to show through
Recharts' chart synchronisation, from a second chart that is never shown. A
press then took a median under 20 milliseconds at 30 days and at 3,653,
throttled or not. That chart holds its own state, since a render of the drawn
chart draws every point again.

## Rejected alternatives

**nivo.** Its defaults are the most polished, but it had gone 17 months without a
release, and its line chart has no keyboard navigation, which #551 requires.

**ECharts and Chart.js.** Both draw on canvas, so a chart's colours cannot be
Semantic tokens in CSS without reading them out in script, and a point is not an
element a keyboard or screen reader reaches.

**visx.** Low-level pieces that leave each chart's axes, tooltip and keyboard
navigation to be written, as hand-written SVG would.

**Hand-written SVG.** Enough for one line chart, but every further kind of
chart would add its own scales, hit-testing and keyboard navigation.
