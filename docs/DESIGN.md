---
version: alpha
name: Credebi
description: The brand palette, semantic tokens, type scale and logo rules of Credebi, light theme only.
omitted:
  - section: spacing
    reason: Spacing stays on Tailwind's default scale; no spacing token is decided.
colors:
  mint: "#2FD0A2"
  mint-pale: "#DBF3EB"
  mint-wash: "#E6F9F4"
  mint-wash-hover: "#E0F8F1"
  mint-deep: "#0B7A5E"
  mint-deeper: "#09644D"
  ink: "#0B2B2A"
  ink-raised: "#133F3C"
  ink-mid: "#103735"
  mist: "#F2F8F5"
  mist-pale: "#F6FAF8"
  frost: "#EAF7F2"
  white: "#FFFFFF"
  slate: "#4A6461"
  sage: "#9FC4BC"
  fog: "#E1ECE8"
  mint-fog: "#DCF0E9"
  steel: "#78948F"
  rust: "#B4400F"
  ochre: "#A15C00"
  cobalt: "#2B63B8"
  gold: "#7F6500"
  pewter: "#747775"
  azure: "#4285F4"
  leaf: "#34A853"
  amber: "#FBBC05"
  scarlet: "#EA4335"
  brown: "#8A5A44"
  brown-pale: "#ECE5E1"
  violet: "#6A4FC2"
  violet-pale: "#E7E3F5"
  teal: "#1D7894"
  teal-pale: "#DBE9EE"
  lime: "#5E8A12"
  lime-pale: "#E5ECD9"
  magenta: "#B03C78"
  magenta-pale: "#F2E0E9"
  magenta-deep: "#6E1746"
  lime-deep: "#557D10"
  lime-deeper: "#36520A"
  mint-deepest: "#053F30"
  lime-soft: "#B9CF8F"
  magenta-soft: "#E0A9C5"
  surface: "{colors.white}"
  ground: "{colors.mist}"
  text: "{colors.ink}"
  text-muted: "{colors.slate}"
  text-on-dark: "{colors.frost}"
  text-muted-on-dark: "{colors.sage}"
  ground-dark: "{colors.ink}"
  ground-dark-raised: "{colors.ink-raised}"
  ground-dark-hover: "{colors.ink-mid}"
  surface-hover: "{colors.mist-pale}"
  surface-chosen: "{colors.mint-pale}"
  surface-selected: "{colors.mint-wash}"
  surface-selected-hover: "{colors.mint-wash-hover}"
  accent: "{colors.mint}"
  accent-text: "{colors.mint-deep}"
  accent-text-hover: "{colors.mint-deeper}"
  border: "{colors.fog}"
  badge: "{colors.fog}"
  type-asset: "{colors.brown}"
  type-asset-tint: "{colors.brown-pale}"
  type-liability: "{colors.violet}"
  type-liability-tint: "{colors.violet-pale}"
  type-equity: "{colors.teal}"
  type-equity-tint: "{colors.teal-pale}"
  type-revenue: "{colors.lime}"
  type-revenue-tint: "{colors.lime-pale}"
  type-expense: "{colors.magenta}"
  type-expense-tint: "{colors.magenta-pale}"
  bar-mark: "{colors.ink}"
  bar-asset: "{colors.brown}"
  bar-liability: "{colors.violet}"
  bar-equity: "{colors.teal}"
  bar-expense: "{colors.magenta}"
  bar-expense-soft: "{colors.magenta-soft}"
  bar-expense-track: "{colors.magenta-pale}"
  bar-expense-over: "{colors.magenta-deep}"
  bar-revenue: "{colors.lime-deep}"
  bar-revenue-soft: "{colors.lime-soft}"
  bar-revenue-track: "{colors.lime-pale}"
  bar-revenue-over: "{colors.lime-deeper}"
  bar-net: "{colors.mint-deep}"
  bar-net-track: "{colors.mint-pale}"
  bar-net-over: "{colors.mint-deepest}"
  band-suggested: "{colors.mint-fog}"
  skeleton: "{colors.fog}"
  border-control: "{colors.steel}"
  danger: "{colors.rust}"
  warning: "{colors.ochre}"
  focus: "{colors.mint-deep}"
  focus-on-dark: "{colors.mint}"
  debit: "{colors.cobalt}"
  credit: "{colors.gold}"
  border-google: "{colors.pewter}"
  google-blue: "{colors.azure}"
  google-green: "{colors.leaf}"
  google-yellow: "{colors.amber}"
  google-red: "{colors.scarlet}"
typography:
  display:
    fontFamily: IBM Plex Sans
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.01em
  h1:
    fontFamily: IBM Plex Sans
    fontSize: 22px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.015em
  h2:
    fontFamily: IBM Plex Sans
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
  title:
    fontFamily: IBM Plex Sans
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.005em
  body:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  body-sm:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  body-dense:
    fontFamily: IBM Plex Sans
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
  label:
    fontFamily: IBM Plex Sans
    fontSize: 11.5px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.04em
  figure:
    fontFamily: IBM Plex Mono
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    fontFeature: '"tnum" 1'
  figure-sm:
    fontFamily: IBM Plex Mono
    fontSize: 12px
    fontWeight: 400
    lineHeight: 20px
    fontFeature: '"tnum" 1'
  date:
    fontFamily: IBM Plex Mono
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    fontFeature: '"tnum" 1'
rounded:
  control: 6px
  panel: 8px
  card: 12px
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: 36px
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: 36px
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    height: 36px
  button-danger-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    rounded: "{rounded.control}"
    height: 36px
  button-quiet-on-dark:
    textColor: "{colors.text-muted-on-dark}"
  button-quiet-on-dark-hover:
    backgroundColor: "{colors.ground-dark-hover}"
    textColor: "{colors.text-on-dark}"
  link:
    textColor: "{colors.accent-text}"
  link-hover:
    textColor: "{colors.accent-text-hover}"
  sidebar:
    backgroundColor: "{colors.ground-dark}"
    textColor: "{colors.text-on-dark}"
  sidebar-link:
    textColor: "{colors.text-muted-on-dark}"
    rounded: "{rounded.control}"
  sidebar-link-hover:
    backgroundColor: "{colors.ground-dark-hover}"
    textColor: "{colors.text-on-dark}"
  sidebar-item-active:
    backgroundColor: "{colors.ground-dark-raised}"
    textColor: "{colors.text-on-dark}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: 36px
  button-google:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    height: 40px
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
  sign-in-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
---

# Credebi design

This file governs how Credebi looks. The values above are the design; the file
that holds them for the code is `packages/ui/src/tokens.ts`. The global
stylesheet, `apps/web/app/globals.css`, declares the same values in Tailwind's
`@theme`, and a unit test fails when the two differ. So does one when a declared
colour pair falls below its contrast minimum. A value changes in the tokens
module, the stylesheet and here, in one pull request.

Motion is not among those values, and the tokens module holds none of it. Each
motion's timing lives in the code that runs it: the Top bar's, which the Budget
plan's summary shares, in Tailwind's duration and easing utilities, the trend charts' dot pop's in the stylesheet's
rule for it, the Loading indicator's delay, which Credi at work shares, in the stylesheet, the loops of Credi at work and Credi welcoming in their files, the Loading indicator's turn, the pending submit button's and the Section error's `Try again`'s in Tailwind's `animate-spin`, the sheet tabs' slide's in the shared sheet tabs component that
runs it. The Entry expansion and the Landing page's opening Entry share
one timing, which the stylesheet alone declares, as
`--entry-expansion-duration` and `--entry-expansion-easing` on `:root`, and a
unit test of the stylesheet holds; the view transitions of the Entries list
read it there, and the opening Entry reads it from the page's computed style.
This file names that timing rather than restating its values.

The stylesheet resets Tailwind's colours to `initial`, so the tokens are the
only colour utilities that exist, and the lint rule `repo/no-raw-color` rejects
a colour literal, or a class naming a colour that is not a semantic token,
anywhere in `apps/web` or `packages/ui` outside the tokens module and the tests
of the tokens and contrast modules. The rule reads the token names from the
tokens module. The colours inside an Illustration's file are its own and are not
tokens; a component that shows one still names only tokens.

Only the light theme exists. A dark theme is deferred to a Feature of its own,
and until then no token has a dark mapping.

## Overview

Credebi is a double-entry bookkeeping app for one person keeping their own
books. It should feel calm and exact: a cool, mint-tinted light ground, deep
ink for text, and mint used sparingly, for the mark, the primary action and
text that must stand out. Figures and dates are set in a monospaced face so
columns of amounts line up. Nothing is decorative at the cost of legibility:
every text colour meets WCAG AA against every ground it is read on.

## Colors

Colours come in two layers.

The **brand palette** is the set of named colours. Nothing in a component names
a palette colour.

| Palette       | Value     | What it is for                             |
| ------------- | --------- | ------------------------------------------ |
| `mint`        | `#2FD0A2` | the mark, the primary button fill           |
| `mint-pale`   | `#DBF3EB` | a chosen chip in the Account picker, a Net income bar's track |
| `mint-wash`   | `#E6F9F4` | a selected Entry                           |
| `mint-wash-hover` | `#E0F8F1` | a selected Entry under the pointer     |
| `mint-deep`   | `#0B7A5E` | mint as text on a light ground, focus ring, a Net income bar and its row's figures past a Budget, a Net worth bar on a report |
| `mint-deeper` | `#09644D` | link hover                                 |
| `ink`         | `#0B2B2A` | text, the Sidebar, the Budget mark on a bar |
| `ink-raised`  | `#133F3C` | a raised dark surface, the active Sidebar item |
| `ink-mid`     | `#103735` | a Sidebar item under the pointer           |
| `mist`        | `#F2F8F5` | the page ground                            |
| `mist-pale`   | `#F6FAF8` | an Entry, a row of the Accounts section, and a row of the frequent entries list, under the pointer |
| `frost`       | `#EAF7F2` | text on ink                                |
| `white`       | `#FFFFFF` | panels                                     |
| `slate`       | `#4A6461` | muted text                                 |
| `sage`        | `#9FC4BC` | muted text on ink                          |
| `fog`         | `#E1ECE8` | dividers, panel edges, the Skeleton's blocks, the repeat badge |
| `mint-fog`    | `#DCF0E9` | the Suggested Band, a touch mintier than `fog` |
| `steel`       | `#78948F` | control edges                              |
| `rust`        | `#B4400F` | danger                                     |
| `ochre`       | `#A15C00` | warning                                    |
| `cobalt`      | `#2B63B8` | Debit                                      |
| `gold`        | `#7F6500` | Credit                                     |
| `pewter`      | `#747775` | the Google sign-in button's edge           |
| `azure`       | `#4285F4` | the Google G, blue                         |
| `leaf`        | `#34A853` | the Google G, green                        |
| `amber`       | `#FBBC05` | the Google G, yellow                       |
| `scarlet`     | `#EA4335` | the Google G, red                          |
| `brown`       | `#8A5A44` | the asset icon, an asset bar on a report   |
| `brown-pale`  | `#ECE5E1` | the Assets Band                            |
| `violet`      | `#6A4FC2` | the liability icon, a liability bar on a report |
| `violet-pale` | `#E7E3F5` | the Liabilities Band                       |
| `teal`        | `#1D7894` | the equity icon, an equity bar on the Account trend |
| `teal-pale`   | `#DBE9EE` | the Equity Band                            |
| `lime`        | `#5E8A12` | the revenue icon                           |
| `lime-pale`   | `#E5ECD9` | the Revenue Band, a revenue bar's track    |
| `magenta`     | `#B03C78` | the expense icon, an expense bar and its row's figures past a Budget |
| `magenta-pale` | `#F2E0E9` | the Expenses Band, an expense bar's track |
| `magenta-deep` | `#6E1746` | the part of an expense bar past its Budget |
| `lime-deep`   | `#557D10` | a revenue bar and its row's figures past a Budget |
| `lime-deeper` | `#36520A` | the part of a revenue bar past its Budget  |
| `mint-deepest` | `#053F30` | the part of a Net income bar past its Budget |
| `lime-soft`   | `#B9CF8F` | a revenue bar on the Income statement trend's chart |
| `magenta-soft` | `#E0A9C5` | an expense bar on the Income statement trend's chart |

`mint-deep` was `#0E9A76`, which reads 3.6:1 on white and 3.3:1 on mist, below
AA for text. `#0B7A5E` reads 5.3:1 and 4.9:1.

`steel` was `#7E9994`, which reads 3.06:1 on white but 2.84:1 on mist. It is
darkened at the same hue and saturation to `#78948F`, which reads 3.27:1 on
white and 3.04:1 on mist, so a control edge clears 3:1 on both light grounds.

**Semantic tokens** name a role and map it onto the palette. Components use only
these, as Tailwind utilities such as `bg-surface`, `text-text-muted` or
`border-border-control`.

| Semantic token       | Palette     | Role                                  |
| -------------------- | ----------- | ------------------------------------- |
| `surface`            | `white`     | panels and each Entry's card          |
| `ground`             | `mist`      | the page background                   |
| `text`               | `ink`       | body text, headings                   |
| `text-muted`         | `slate`     | labels, hints, dates                  |
| `text-on-dark`       | `frost`     | text in the Sidebar, the Landing page's header and hero, and the Selection sheet |
| `text-muted-on-dark` | `sage`      | links in the Sidebar, muted text and the Language switch on the Landing page's header and hero, and the Selection sheet's buttons |
| `ground-dark`        | `ink`       | the Sidebar's ground, the Landing page's header and hero, and the Selection sheet |
| `ground-dark-raised` | `ink-raised` | the active Sidebar item              |
| `ground-dark-hover`  | `ink-mid`    | an idle Sidebar item, and a Selection sheet button, under the pointer |
| `surface-hover`      | `mist-pale`  | an Entry in the Entries list, a Title suggestion, and a row of the Accounts section, under the pointer or reached by the arrow keys or focus; a whole row of the frequent entries list under the pointer |
| `surface-chosen`     | `mint-pale`  | a chosen chip in the Account picker  |
| `surface-selected`   | `mint-wash`  | a selected Entry in the Entry log or Entry search |
| `surface-selected-hover` | `mint-wash-hover` | a selected Entry under the pointer |
| `accent`             | `mint`      | the primary button fill, the mark, a selected Entry's edge, the count of due Recurring entries |
| `accent-text`        | `mint-deep` | links, accent text on a light ground, a posted card's edge |
| `accent-text-hover`  | `mint-deeper` | a link under the pointer            |
| `border`             | `fog`       | dividers, panel edges and each Entry's card edge |
| `badge`              | `fog`       | the `Monthly` or `Yearly` badge of a Recurring entry's row |
| `type-asset`         | `brown`     | the asset icon's stroke on its Band and Tile, the total assets line and the Account trend's balance line |
| `type-asset-tint`    | `brown-pale` | the Assets Band's and its Tiles' fill |
| `type-liability`     | `violet`    | the liability icon's stroke on its Band and Tile, the total liabilities line and the Account trend's balance line |
| `type-liability-tint` | `violet-pale` | the Liabilities Band's and its Tiles' fill |
| `type-equity`        | `teal`      | the equity icon's stroke on its Band and Tile, and the Account trend's balance line |
| `type-equity-tint`   | `teal-pale` | the Equity Band's and its Tiles' fill |
| `type-revenue`       | `lime`      | the revenue icon's stroke on its Band and Tile |
| `type-revenue-tint`  | `lime-pale` | the Revenue Band's and its Tiles' fill |
| `type-expense`       | `magenta`   | the expense icon's stroke on its Band and Tile |
| `type-expense-tint`  | `magenta-pale` | the Expenses Band's and its Tiles' fill |
| `bar-mark`           | `ink`       | the Budget mark, at a Budget's end on a bar |
| `bar-asset`          | `brown`     | an asset bar on Assets and liabilities and the Account trend |
| `bar-liability`      | `violet`    | a liability bar on Assets and liabilities and the Account trend |
| `bar-equity`         | `teal`      | an equity bar on the Account trend |
| `bar-expense`        | `magenta`   | an expense bar on the Budget page, the Income statement and the Account trend, and past its Budget that row's difference and the fill behind its percentage |
| `bar-expense-soft`   | `magenta-soft` | an expense bar, its legend swatch and its tooltip swatch on the Income statement trend's chart |
| `bar-expense-track`  | `magenta-pale` | an expense bar's track |
| `bar-expense-over`   | `magenta-deep` | the part of an expense bar past its Budget |
| `bar-revenue`        | `lime-deep` | a revenue bar on the Budget page, the Income statement and the Account trend, and past its Budget that row's difference and the fill behind its percentage |
| `bar-revenue-soft`   | `lime-soft` | a revenue bar, its legend swatch and its tooltip swatch on the Income statement trend's chart |
| `bar-revenue-track`  | `lime-pale` | a revenue bar's track |
| `bar-revenue-over`   | `lime-deeper` | the part of a revenue bar past its Budget |
| `bar-net`            | `mint-deep` | a Net income bar and a Net worth bar, and past its Budget a Net income row's difference and the fill behind its percentage |
| `bar-net-track`      | `mint-pale` | a Net income bar's track |
| `bar-net-over`       | `mint-deepest` | the part of a Net income bar past its Budget |
| `band-suggested`     | `mint-fog`  | the Suggested Band in the Account picker and the Account sheet |
| `skeleton`           | `fog`       | every block of a Skeleton              |
| `border-control`     | `steel`     | inputs, secondary buttons, tree connectors, the `Clear amount` icon, and at 55% the Account picker's group rules |
| `danger`             | `rust`      | refusals, errors                      |
| `warning`            | `ochre`     | a Difference not 0, a line not active on the day, a Title needing Multi-line mode, a frequent entry line left out or without an Account, a due Recurring entry's day, the Budget page's Unbudgeted months |
| `focus`              | `mint-deep` | the 2px focus ring on a light ground  |
| `focus-on-dark`      | `mint`      | the 2px focus ring on a dark ground   |
| `debit`              | `cobalt`    | a Debit amount or label               |
| `credit`             | `gold`      | a Credit amount or label              |
| `border-google`      | `pewter`    | the Google sign-in button's edge      |
| `google-blue`        | `azure`     | the Google G's blue arc               |
| `google-green`       | `leaf`      | the Google G's green arc              |
| `google-yellow`      | `amber`     | the Google G's yellow arc             |
| `google-red`         | `scarlet`   | the Google G's red arc                |

`debit` and `credit` back up position, Debit on the left and Credit on the
right; they never carry a Side alone. Neither is green or red, so neither reads
as gain or loss. `credit` is a dark gold, not an amber, so it stays clearly
apart from `warning`'s ochre (ΔE76 21.5) and `danger`'s rust (ΔE76 43): a
Credit amount never reads as a warning. As text, `debit` reads 5.87:1 on
`surface` and 5.45:1 on `ground`; `credit` reads 5.58:1 on `surface` and 5.19:1
on `ground`.

Each Account type has a colour of its own, which means only "which Account
type": the asset `brown`, the liability `violet`, the equity `teal`, the
revenue `lime`, a yellow-green, and the expense `magenta`. Each tint is its
colour mixed 16% into `white`. A type colour is an icon's stroke, and also a
chart line's stroke and its swatch, and a tint is a fill; a type colour is text
in one place alone. That place is a Budget row past its Budget, whose
difference is written in its bar's colour, `magenta`, `lime-deep` or
`mint-deep`, and whose percentage stands in `surface` on a fill of it; there
the colour still says which bar the figure belongs to. A Budget bar takes a
fill too: an expense bar `magenta`, a revenue bar `lime-deep`, since white
figures on `lime` reach only 4.1:1. A report's bar takes a fill as well:
`brown`, `violet`, `teal`, the Budget page's expense and revenue fills, and the
Income statement trend's `lime-soft` and `magenta-soft`. No type
colour is green or red, so no type reads as gain or loss. Each stays at least
ΔE76 20 from every text colour -- `ink`, `slate`, `mint-deep`, `mint-deeper`,
`rust`, `ochre`, `cobalt` and `gold` -- and from each other, so a type never
reads as a Side, a warning or a danger. The past-Budget figures are the one
exception: there `magenta`, the expense's own colour, and `lime-deep`, ΔE76 6.5
from the revenue's `lime`, are text, each still at least ΔE76 20 from every
other type colour. The closest are `teal` to `slate` (22.7) and `violet` to
`cobalt` (28.0). Orange for the expense was rejected: no orange is both ΔE76 20
from `rust` and `ochre` and 3:1 on its tint. Blue for the asset was rejected as
too close to `debit`.

`pewter`, `azure`, `leaf`, `amber` and `scarlet` are Google's, not Credebi's:
Google's sign-in branding fixes the button's edge and the four colours of its
G, so they are kept exactly and used nowhere else. The G's colours are a mark's
fills, not text or edges, and carry no contrast pair.

The tokens module declares the pairs that must meet a contrast minimum, and a
unit test checks every one:

- **Text, 4.5:1.** `ink`, `slate`, `mint-deep`, `mint-deeper`, `rust`,
  `ochre`, `cobalt` and `gold` on `white` and on `mist`; `frost` and `sage` on
  `ink`, on `ink-raised` and on `ink-mid`, which is `text-on-dark` and
  `text-muted-on-dark` on `ground-dark`, `ground-dark-raised` and
  `ground-dark-hover` (11.78:1 and 6.85:1 on `ink-mid`); `ink` on `mint`;
  `ink`, `slate` and `mint-deeper` on each type tint, which is `text`,
  `text-muted` and `accent-text-hover` on a Band (at least 11.93:1, 5.06:1 and
  5.65:1, each on `magenta-pale`); `ink` on `mint-fog`, which is
  `text` on a `band-suggested` (12.69:1); `slate` on `fog`, which is
  `text-muted` on a `badge` (5.28:1); `ink`, `slate`, `cobalt` and `gold`
  on `mist-pale`, which is `text`, `text-muted`, `debit` and `credit` on
  `surface-hover` (14.32:1, 6.07:1, 5.57:1 and 5.30:1); `ochre` on
  `mist-pale`, a due Recurring entry's day on a row under the pointer (4.93:1);
  `ink` on `mint-pale`,
  which is `text` on `surface-chosen` (12.94:1); `ink`, `slate`, `cobalt` and
  `gold` on `mint-wash` and on `mint-wash-hover`, which is `text`,
  `text-muted`, `debit` and `credit` on `surface-selected` (13.80:1, 5.85:1,
  5.37:1 and 5.11:1) and on `surface-selected-hover` (13.54:1, 5.74:1, 5.27:1
  and 5.01:1); `white` on `magenta`, `magenta-deep`, `lime-deep`,
  `lime-deeper`, `mint-deep` and `mint-deepest`, a figure on a Budget bar, and
  on `magenta`, `lime-deep` and `mint-deep` also a percentage past a Budget;
  `magenta` and `lime-deep` on `white` and on `mist` (5.58:1 and 5.19:1, 4.85:1
  and 4.51:1), with `mint-deep` above, a difference past a Budget. A figure on
  a bar's track is `ink` on `magenta-pale`, `lime-pale` or `mint-pale`, each
  declared above.
- **Control edges, 3:1.** `steel` and `mint-deep` on `white` and on `mist`;
  `mint`, the `focus-on-dark` ring, on `ink`, on `ink-raised` and on `ink-mid`
  (7.66:1 on `ink`), which is also the active Sidebar link's `accent` icon on
  `ground-dark-raised` (5.91:1); `pewter`, the Google sign-in button's edge, on `white` (4.53:1); `rust`, the danger outline button's edge, on `white` (5.71:1);
  `mint-deep` on `mist-pale`, the `focus` ring on an Entry, a row of the Accounts section, or a row of the
  frequent entries list, its grip and menu included, under the pointer
  (5.04:1), and on `mint-pale`, a chosen chip's `accent-text` edge on its fill
  (4.55:1), and on `mint-wash` and `mint-wash-hover`, the `focus` ring on a
  selected Entry and on one under the pointer (4.85:1 and 4.76:1).
- **Icons, 3:1.** Each type colour on its own tint and on `mist-pale`, its
  icon on its Band and on a row under the pointer: `brown` 4.65:1 and 5.50:1,
  `violet` 4.76:1 and 5.68:1, `teal` 4.06:1 and 4.79:1, `lime` 3.39:1 and
  3.90:1, `magenta` 4.41:1 and 5.30:1; and `white`, the Danger icon button on dark's
  icon, on `rust` (5.71:1).
- **Graphics, 3:1.** Each type colour on `white`, its line in a Line chart on
  the chart's panel: `brown` 5.79:1, `violet` 5.98:1, `teal` 5.04:1, `lime`
  4.10:1 and `magenta` 5.58:1.

`ink-mid` is `ink-raised` mixed 60% into `ink`, so a Sidebar item under the
pointer reads between the idle ground and the active item. `mist-pale` is
`mist` mixed 70% into `white`, so an Entry or a row of the Accounts section under the pointer reads between a
panel and the page ground; `mint-pale` is `mint` mixed 12% into `mist`, the
ground a chip sits on in the Account picker; `mint-wash` and
`mint-wash-hover` are `mint` mixed 12% and 15% into `white`, the ground of a
selected Entry.

The tokens module also holds every type colour ΔE76 20 from every text colour
and from each other, and every tint as its colour mixed 16% into `white`; a unit
test checks both. A past-Budget figure's `magenta` and `lime-deep` are left out
of those text colours, and the test holds each ΔE76 20 from every type colour
but its own.

A new text colour or ground is added to these pairs in the same change.

## Typography

Text is set in **IBM Plex Sans**: SemiBold for headings, panel titles and
labels, Regular for reading, and Medium, weight 500 (`font-medium`), for the
active Sidebar link, the entry form's Date, Description and Memo labels, an Account
group's caption and a chosen chip in the Account picker alone. Only figures and
dates are set in a monospaced face, **IBM Plex Mono** Regular, so every column
of amounts lines up; a label, a panel title or a Side's name is never
monospaced. A figure that must stand out, such as an Entry's total, a
Difference that is not zero or an Account group's subtotal on the reports, the
Budget page and the Budget plan, is IBM Plex Mono Medium, weight 500
(`font-medium`), never bold. The difference and percentage of a Budget row past
its Budget alone are semibold, `font-semibold`; the mono face is served at 400
and 500 only, so the browser synthesizes that weight. Nothing is set below
11.5px.

| Step         | Face                   | Size / line height | Letter spacing | Also             |
| ------------ | ---------------------- | ------------------ | -------------- | ---------------- |
| `display`    | IBM Plex Sans SemiBold | 32 / 40            | -0.01em        |                  |
| `h1`         | IBM Plex Sans SemiBold | 22 / 30            | -0.015em       |                  |
| `h2`         | IBM Plex Sans SemiBold | 20 / 28            |                |                  |
| `title`      | IBM Plex Sans SemiBold | 15 / 22            | -0.005em       |                  |
| `body`       | IBM Plex Sans Regular  | 14 / 20            |                |                  |
| `body-sm`    | IBM Plex Sans Regular  | 14 / 20            |                |                  |
| `body-dense` | IBM Plex Sans Regular  | 13 / 20            |                |                  |
| `label`      | IBM Plex Sans SemiBold | 11.5 / 16          | 0.04em         | capitals         |
| `figure`     | IBM Plex Mono Regular  | 14 / 20            |                | tabular numerals |
| `figure-sm`  | IBM Plex Mono Regular  | 12 / 20            |                | tabular numerals |
| `date`       | IBM Plex Mono Regular  | 13 / 20            |                | tabular numerals |

Each step is a Tailwind `text-<step>` utility, which sets its size, line height,
weight and letter spacing. The face, the capitals and the tabular numerals are
applied beside it: `font-sans` is IBM Plex Sans and the page's default,
`font-mono` is IBM Plex Mono, `uppercase` sets the capitals and `tabular-nums`
the numerals. `typeClasses` in `packages/ui/src/type-classes.ts` holds each
step's full set, and a component takes a step from it: a date, shown or typed,
is `typeClasses.date`, an amount `typeClasses.figure`, a section label or a
Side's name `typeClasses.label`, and a panel's visible title
`typeClasses.title`. From `wide` up, `body-dense` is the entry form's step, so
the form stays short. The fonts are served from the repository, never fetched
from a font service at build or run time. The font files and their OFL licences
are in `apps/web/app/fonts/`: the pages load IBM Plex Sans 400, 500 and 600 and
IBM Plex Mono 400 and 500 as Latin woff2 files through `next/font/local`, and
the share image reads IBM Plex Sans Regular as TTF, as "Metadata files" in
`docs/ARCHITECTURE.md` states.

IBM Plex sets Latin text alone. Hangul and kana fall back to system faces named
after IBM Plex in both stacks, `font-sans` and `font-mono`: Apple SD Gothic Neo
and Malgun Gothic for Korean, Hiragino Sans and Yu Gothic for Japanese. No font
file is added for them. Korean's faces come first, and on a page whose Language
is Japanese the stylesheet puts Japanese's first, so a character both scripts
share, such as a kanji, takes the Japanese form. `fontDeclarations` in the
tokens module holds both orders.

On a page whose Language is Korean, copy wraps only between words, at a space,
as Korean typography expects: the stylesheet sets `word-break: keep-all` on the
root, so a line never breaks between two syllables of a word. A word too long
for a line of its own still breaks, as `overflow-wrap: break-word` lets it, so
nothing overflows, and an element that already breaks anywhere, such as a URL,
a host or a client name set `break-all` or `wrap-anywhere`, keeps doing so.
English and Japanese keep the browser's own line breaking, Japanese breaking
between characters by convention.

Text a User typed, such as a Title, a memo, an Account name, an Account group
name or a description, wraps: it breaks inside a word only when the word cannot
fit on a line of its own, as `wrap-anywhere` does, and it never overflows its
box or is cut. A closed select, which only the Group of Add account and Edit
account still is, is the one exception: it is no wider than its field and shows
one line, cutting a long name at its edge, while its open list is the browser's
own.

## Layout

The design has two breakpoints: `wide`, at 720px, and `split`, at 1280px. The
stylesheet declares them as `--breakpoint-wide: 45rem` and
`--breakpoint-split: 80rem`, which are 720px and 1280px at the root's 16px and
are in rem like Tailwind's own breakpoints, so they sort together.
`breakpoints` in the tokens module holds them, and the utilities take them as
the `wide:` and `split:` variants: a style written bare is the narrow layout,
`wide:` sets the layout from 720px up and `split:` from 1280px up. `split` is
where the wide Account picker puts Debit and Credit side by side, the entry
form takes a fixed column and the Income statement and the Budget plan set
their sections side by side. The
stylesheet resets `--breakpoint-*` to `initial`, as it does the colours, so
Tailwind's default breakpoints do not exist and these two are the only ones.
The Entries list is laid out by its own width rather than the window's, and
so is a row of the Income statement and Assets and liabilities tables, which
take one line only in a table at least 320px wide ("Income statement
tables").
`containerWidths` in the tokens module holds the Entries list's width, `list`
at 640px, and the stylesheet declares it as `--container-list: 40rem`, which
the utilities take as the `@list:` variant on a descendant of the list, the
`@container`. `--container-*` is not reset: Tailwind's own container widths
still back the `max-w-*` utilities.

The signed-in page's `main` fills the width at every size: below `wide` the
whole screen, and from `wide` up all of it beside the Sidebar, with no maximum
width. Below `wide` the page gutter is 16px and a panel sits directly in it,
with no box nested inside the panel; from `wide` up the gutter is 40px above and
below and 56px at the sides.

Each signed-in page is named by its one level-1 heading, `PAGE_HEADING` in
`apps/web/components/text-classes.ts`: an `h1` in the `h1` step and `text`,
first in `main` above the page's content, so it sits below the Top bar under
`wide` and beside the Sidebar from `wide` up. Its text matches the Sidebar link
to the page. The Assistant page puts
its one action beside it ("Assistant page"). The page's content starts
20px below it under `wide` and 24px below it from `wide` up, while the panels
under it stay 16px apart. No other heading on a signed-in page is an `h1`: the
Entries list keeps its visually hidden `Entries` heading, which names its
region.

A panel, as `PANEL` in `packages/ui` draws it, is padded 8px below `wide` and
16px from `wide` up. A panel's own title, `PANEL_TITLE` beside it, is in `title`
and `text`: a panel's visible title, `New entry` and `Search entries`. A heading
inside a panel that names a part of it, such as the `Test sign-in` form, stays in
`label` and `text-muted`, and so does Entry search's `Results` heading, which
stands on the `ground` above its results.

## Elevation & Depth

Hierarchy comes mainly from tonal layers: `surface` panels with a `border` edge
sit on the `ground`, and the Sidebar and the Landing page's header and hero are
the dark layers. Beside the layers,
two shadows tinted from `ink`, `shadows` in the tokens module and
`--shadow-lift` and `--shadow-lift-card` in the stylesheet:

| Shadow      | Layers                                                  | On |
| ----------- | ------------------------------------------------------- | -- |
| `lift`      | `0 1px 2px` at 5% and `0 1px 3px` at 4%                 | every panel `PANEL` draws, each Entry's card in the Entries list, the Account picker, the Segmented control's strip, a Help tip's panel, a trend chart's tooltip card and the Selection sheet |
| `lift-card` | `0 1px 2px` at 5% and `0 12px 32px` at 8%               | the Sign in card |

Nothing else casts a shadow: not a dialog, a menu, a chip or any other control.
The Selection sheet floats at `z-10`, the popovers' layer, so the Top bar at
`z-20` passes over it. A Help tip's panel lifts off the form it opens over, as the Account picker
lifts off the page, and a trend chart's tooltip card lifts off the chart. The stylesheet resets `--shadow-*` to `initial`, so these two are the only shadow
utilities, `shadow-lift` and `shadow-lift-card`. The lint rule
`repo/no-raw-shape` rejects a bare `shadow`, Tailwind's own shadows and an
arbitrary one, and `repo/no-raw-color`, which reads the shadow names from the
tokens module, rejects any other.

Two layers stack over the page: a popover, such as a Help tip's panel or a
menu, or the Budget plan's summary while it is stuck, at `z-10`, and the Top bar at `z-20`, so a popover passes under the bar.
A modal dialog, and the row menu of the list of Frequent entries, sit in the browser's top layer, above both. On a touch device
the page behind an open modal dialog stays still, so a swipe over the scrim
moves nothing; with a mouse it keeps scrolling, since hiding a scrollbar that
takes space would shift the page and the dialog sideways. Scrolling inside a
dialog stops at its ends on every device rather than passing to the page.

## Shapes

Three radii, `radii` in the tokens module and `rounded` above, and no other is
used:

| Radius    | Size | Utility           | On |
| --------- | ---- | ----------------- | -- |
| `control` | 6px  | `rounded-control` | inputs, buttons, chips, segments, menus, Sidebar links, Bands, the drag copy and drop marks, and a tree connector's corner |
| `panel`   | 8px  | `rounded-panel`   | panels, each Entry's card in the Entries list, the Account picker, dialogs and the Segmented control's strip |
| `card`    | 12px | `rounded-card`    | the Sign in card and a trend chart's tooltip card |

A surface fixed to a screen edge rounds only its free corners: the Account sheet
its top ones with `rounded-t-panel`, the Sidebar drawer its right ones with
`rounded-r-panel`. The stylesheet resets `--radius-*` to `initial`, so a
bare `rounded` or a radius named after one of Tailwind's own sizes reads no
variable and does not draw the corner the three radii do. The lint rule
`repo/no-raw-shape` rejects any other radius utility, `rounded-none` and
`rounded-full` included, anywhere in `apps/web` or `packages/ui`, because this
section allows no other; it reads the radius names from the tokens module.

Every input, select, secondary, primary, danger and danger outline button and Icon button on a
light ground is 36px tall, `controlHeight` in the tokens module and
`h-control` from `--height-control` in the stylesheet, at every width. The
exceptions are the Landing page's Get started, a primary button 48px tall
wherever it stands, on the hero's `ground-dark` as on the `ground`, and the
message fields of the Contact page and the Assistant page, textareas with no
fixed height, which the 8 rows of one and what is typed in the other set. Below
`wide`, a typed control's text is 16px, `controlFontSize` in the tokens module
and `text-control` from `--text-control` in the stylesheet, so a phone does not
zoom in on focus; a date or an amount keeps IBM Plex Mono and its tabular
numerals.

## Components

### Primary button

`accent` fill with `text`. White on mint reads 2.0:1 and is never used. It is
kept for the main action of a page, section, card, dialog or sheet: the entry
form's submit, its `Save` in a dialog included, Entry search's submit, `Show`
on the Income statement, the Income statement trend, Assets and liabilities,
the Assets and liabilities trend and the Budget page, its `Plan budget` and
the plan's `Save`, the Contact page's `Send`, the Assistant page's `Send`, a
Proposed entry's `Post`, the Account dialog's `Save`, the `Save` of the dialog
that edits selected Entries, `Add again` in the repeated Entry's dialog,
`Done` in the Account sheet of a multiple choice, the button that starts a
first Connection, `Approve` on the consent page and the Landing page's Get
started. Every other button on a light ground is secondary, except these: the
Google sign-in button, the danger button and the danger outline button; the
bare icon buttons named below and any button drawn with no edge or fill, such
as `New conversation` and `Learn more` on the Assistant page, the Language
switch, `+ Account`
and `+ Group` on an Account type's Band, `Add debit account` and
`Add credit account` in the entry form and the buttons of a chart's legend;
and a button that is one part of a larger control, drawn as that control's
section says, such as a tab, a date or month to choose, a date preset, a row
of a menu, of the frequent entries list or of the dialog that edits selected
Entries, and the full-width row that opens the Account sheet for a Side. A
primary button is 36px tall, as an Input is, so it stands as tall as the Input
it sits beside: Entry search's submit beside the memo field, and the entry
form's submit beside the amount field in Two-line mode. A transparent edge as
wide as an Input's border keeps its text where a secondary button's sits. The
one exception to its height is the Landing page's Get started, 48px tall in
`body` with 24px at its sides.

### Pending submit button

A form's submit while what it asked for is on the way, from the press until the
new page shows its Skeleton or its new results, and the `Try again` of "Section
error" while it reads. A submit is disabled and takes no further press; that
`Try again` is `aria-disabled` instead, so it ignores presses and keeps focus,
and it keeps the secondary button's colours. The pending button's label stays in the layout, invisible, so the box keeps its
width, height and position, and one 24px icon, the open ring of "Loading
indicator" in `text`, turns over its centre. It shows at once, with no delay,
turns once a second, linearly, and under `prefers-reduced-motion: reduce` stays
still and visible. It is drawn at full opacity, the exception to the 50% of a
disabled or `aria-disabled` control, since the icon is the only visible signal
and at 50% its contrast would be about 2.2:1. For assistive technology the
button's name, and one visually hidden `role="status"` message in the form or
the Section error, say what it is doing. The submit of Entry search, of the
three reports and of the Budget period has this state, and so does the Section
error's `Try again`.

### Secondary button

`surface` fill, `text`, a `border-control` edge, 36px
tall.

### Danger button

`danger` fill, `surface` text, semibold, 36px tall, with
a transparent edge as wide as a secondary button's, so the two stand the same
height side by side. It is kept for the action a confirmation dialog asks
about when that action takes something away: `Delete` in `Delete entry`,
`Delete account` and `Delete group`, `Delete` in `Delete <n> entries?`,
`Revoke` in `Revoke connection`, and `Discard` in `Discard unsaved changes?`.

### Danger outline button

`surface` fill, `danger` text and a `danger` edge as wide as a secondary
button's, semibold, 36px tall. It is kept for a settings row that opens a
destructive Confirmation dialog, so that the row does not stand out as the
page's main action while it still reads as serious: the Deletion section's
`Delete data`. The dialog's own button stays the Danger button. `danger` on
`surface` meets the text and the control edge minimums of "Colors".

### Google sign-in button

"Sign in with Google" follows Google's sign-in
branding rather than the primary button: a `surface` fill, `text`, a
`border-google` edge, 40px tall and as wide as the Sign in card, with Google's
four-colour G, 18px, before its text, and the `control` radius. It keeps
Google's 40px rather than the 36px of the app's own controls. The G is hidden from assistive
technology, so the button's name is its text alone.

### Sign in card

The sign-in page's one panel, centred on the `ground` both
ways. It is the panel's `surface` fill and `border` edge, as `SIGN_IN_CARD`
in `packages/ui` draws it, with the `card` radius, the `lift-card` shadow and
roomier padding: 400px wide and 40px of padding from `wide` up; below `wide`
as wide as the page gutter allows, with 28px above and below and 20px at the
sides. Inside, 24px apart: the stacked Lockup, the `Sign in` heading (an `h1`
element set in the `h2` step, centred), the failure line when sign-in failed,
centred, the Google sign-in button, and, where test sign-in is offered, the
`Test sign-in` form below a dashed `border` rule with 20px above it.

### Legal links

A row of the legal pages' links, the Privacy policy then the Terms of service,
named `Legal` in the page's Language as a navigation landmark: each a Link in
`body-sm`, 16px apart and wrapping onto a new line 4px below, aligned to the
start of its line. The Landing page footer shows it at the right of the GitHub
mark, and `/settings` ends the page with it, 16px below the last section.
`/sign-in` has no such row: it carries the Agreement notice instead.

### Agreement notice

On `/sign-in`, a centred paragraph in `body-sm` and `text-muted`, at most 400px
wide, 16px below the Sign in card and 16px above the Language switch. It says
that signing in means agreeing to the Terms of service and the Privacy policy,
each named by a Link, in the page's Language.

### Legal page

What `/terms` and `/privacy` show, to a signed-out visitor and a signed-in
User alike, on `ground`, padded 16px on every side below `wide` and 32px from
`wide` up. One column at most 768px wide, `max-w-3xl`, centred, holds, 24px
apart, a header and the sections. The header is the page's one `h1`, set as
every page heading is (`PAGE_HEADING`), and below it, 8px apart below `wide` and 12px from `wide` up (the
heading's own margin and the header's 4px gap), the effective
date in `body-sm` and `text-muted`, a `time` element in the page's Language,
written long. Below the header, an introduction in `body`, then the sections. Each section, 8px apart inside, is an `h2` in the `h2` step, then
its paragraphs in `body`, then, when it has them, a bulleted list in `body`
indented 24px, then, when it has them, closing paragraphs in `body`. The Language switch, centred below the column, shows only when
signed out. There is no Sidebar, signed in or not.

### Action menu

The one menu, the Action menu, that the Language switch, the Entry row actions and the rows of
the list of Frequent entries share: a bare
button that opens a panel of items, a `surface` fill, a `border` edge and the
`control` radius, at least 160px wide, with no shadow, at the popovers' `z-10`
layer, except in the list of Frequent entries, where it is in the top layer, above the sheet. Each item is a row 36px tall in `body-sm`, tinted `surface-hover` under
the pointer or focus, and a chosen item is semibold behind a 16px check in
`accent-text`, the other radio items keeping the check's space empty so the
names line up, and items that cannot be chosen showing none. Assistive technology
reads the panel as a menu of menu items, or of radio items when they show a
check. ArrowDown or ArrowUp on the button opens it, the click toggles it, and
opening focuses its starting item. Up, Down, Home and End move between the
items, wrapping, Enter or Space or a click chooses one and returns focus to the
button, and Escape returns focus to the button without choosing. A press
outside, or Tab, closes it.

A press on the menu's own padding, between or around the items, keeps the focus where it is in
the menu, so Escape still closes it.

### Language switch

On `/sign-in`, centred below the Agreement notice, which
follows the Sign in card, on the Legal page when signed out, centred below its column, and
in its dark variant in the Landing page's header. It is a bare button 36px tall in `body-sm` and `text-muted`, `text` under the
pointer: a 16px globe icon, never a flag, 6px before `Language` in the
page's Language, which is its accessible name. It opens an Action menu above it,
except in the dark variant, whose menu opens below it. The menu lists each Language in itself -- English, 한국어,
日本語 -- in that order whatever the page's Language, each a radio item, the current one
chosen, and opening it focuses the current Language. Choosing writes
the browser's Language and renders the page again in it. Its dark variant
keeps the same button and menu, its text in `text-muted-on-dark`, and under
the pointer `text-on-dark` on a `ground-dark-hover` fill, with the
`focus-on-dark` ring, as the Quiet button on dark is. Its menu sits 4px
below the button, aligned to its right edge, since the header has no room
above it.

### Quiet button on dark

No fill and no border: `text-muted-on-dark` text,
and under the pointer `text-on-dark` on a `ground-dark-hover` fill, with the
`control` radius and the `focus-on-dark` ring. It is Sign out in the Sidebar:
an 18px exit icon in `currentColor` 10px before its text, padded 8px by 10px
as a Sidebar link is, and as wide as the Sidebar's links.

### Icon button on dark

No fill and no border: a 40px square holding a
stroke icon in `text-on-dark`, with the `focus-on-dark` ring and an accessible
name in place of text. It is `Menu`, a hamburger icon, in the Top bar, where it
opens the Sidebar drawer. `Edit <n> selected entries`, a pencil in the Selection
sheet's Actions group, is the smaller one, to stand beside the Danger icon button
on dark: a 36px square with the `control` radius, drawn in the colours of a Quiet
button on dark.

### Danger icon button on dark

A `danger` fill with a `surface` stroke icon, a 36px square
with the `control` radius, the `focus-on-dark` ring and an accessible name in
place of text, for an action on a dark ground that takes something away,
kept off the confirmation it opens. It is `Delete <n> selected entries`, a
trash icon, in the Selection sheet's Actions group. Its icon on `danger` is
declared in the tokens module as an icon pair.

### Segmented control

A radiogroup drawn as one `surface` strip framed as
a panel is, `PANEL_FRAME` in `packages/ui`: a `border` edge, the `panel`
radius and the `lift` shadow, without a panel's padding. Each choice is a
segment with the `control` radius. Only the chosen segment is
marked: an `accent` tint at 15%, a 1.5px inset `accent-text` edge beside it,
and the semibold weight. It is the Entry form mode in
Settings, where each segment fills an equal share of the strip. From `wide`
up the strip sits right of its legend and grows to fill the space beside it,
up to 42rem. The segments are equal height and share three rows: a
decorative drawing of the mode at the top, its name, and a one-line
description in `body-dense`, so the names of the two modes line up on one row
and their descriptions side by side below them. The drawing is
4px bars with round ends, 72px wide at most: Two-line is two equal bars, one `debit`
over one `credit`; Multi-line is four of varying length, two `debit` then two
`credit`.
It is also the unit control of the Income statement trend (see `Income statement
trend chart and table`).
It is also the Language in Settings, in the row below the Entry form mode:
three equal segments, each the Language's name in itself -- English, 한국어,
日本語 -- centred, in that order whatever the page's Language, with no
drawing and no description. Choosing a Language renders the page in it at
once.
It is also each repeat field of the frequent entry dialog (see `Frequent entries`), without the
drawing and description, its segments wrapping to a further row when they do not fit one.
Choosing a mode or a Language saves it silently, as the Accounts section
saves: no confirmation shows. A refused save puts the earlier choice back and
shows the refusal in `danger` below the strip.

### Settings row

Settings' rows sit on the page ground, not in a panel:
each setting is a row between
`border` hairlines, padded 20px above and below, its name on the left and its
control on the right, and stacked below `wide`.

### Accounts section

The Chart of accounts in Settings, under its
`Accounts` heading, semibold in `body-sm`, with `Show ended accounts`, a
checkbox in `body-sm`, at the heading's right. Below them the Account types
and their rows sit in one list drawn as a panel: a `surface` fill, a `border`
edge, the `panel` radius and the `lift` shadow, padded as `PANEL` pads. The
rows are in `body-sm`.
From `split` up the panel is a grid of two equal columns with the 16px
between Account types as every gap, and each Account type moves as one unit:
Assets on the left and Liabilities then Equity on the right in an upper
section, then Expenses on the left and Revenue on the right in a lower section
that starts below the taller upper column, with no divider, caption or section
title. Placement is fixed, whatever the number of Accounts, and the reading
and focus order stays Assets, Liabilities, Equity, Revenue, Expenses. Below
`split` the types are one column in that order.
Each Account type is a Band, padded 8px 12px, with no account count: its
icon and name, then at the Band's right `+ Account` and `+ Group`, text
buttons in `accent-text-hover`, since `accent-text` on a type tint falls
short of 4.5:1, underlined under the pointer, named `Add account` and
`Add group`. Every row starts with its grip and ends with `Edit` and then
`Delete`, each a Row icon button, at the row's right edge. From
`wide` up, where the primary input can hover and is a fine pointer, a row
shows `Edit` and `Delete` and is tinted `surface-hover` only while the pointer
is on it or keyboard focus (`:focus-visible`) is in it, and otherwise they are
drawn at zero opacity: they keep their place, tab order and accessible names, and
revealing or hiding moves and resizes nothing. A row is an Account's row, or a
group's heading without the Accounts under it, so pointing at one reveals
neither the other's buttons. The tint has the `control` radius, runs from the
grip to `Delete` and reaches 4px past the content at each side without moving
it; an Account's tree connector is outside it and outside the area that
reveals. A focused row and a different row under the pointer are both
revealed. There is no transition. Below `wide`, and where the primary input
is touch or cannot hover, `Edit` and `Delete` of every row are always shown and
no row is tinted. The grip, a group's add button and an ended Account's
archive-box button are always shown. An Account group's row has, right beside its name and centred on it, a bare icon
button drawn as `Edit` is, always shown, holding the plus icon and named
`Add account to <group>` in the Language shown, which opens `Add account` for
the group's Account type with that group chosen, and is disabled while a move
saves. It is 32px square below `wide` and 28px from `wide` up, and does not
make the row taller. A long name wraps in full and takes the room left, so the
button stands next to `Edit`; the DOM and focus order are add, `Edit`,
`Delete`. An optional description sits below the name and the button, in
`body-dense` and `text-muted`. An Account group's row holds the
folder icon, 16px in `text-muted`, between its grip and its name, semibold.
The Accounts in a group hang from it by tree connectors, a 20px column
before each Account's grip: `├` before each Account shown but the last, and
`└` before the last shown, its corner rounded by the `control` radius. The connectors' vertical
runs under the folder icon's centre and starts below it, never over it. An
Account outside a group has none, and an empty group draws none. The
connectors follow the rows shown: with `Show ended accounts` off an ended
Account is not shown, and the Account above it draws the `└`. An Account
whose start day is still to come shows `Starts` and that day in `date` and
`text-muted` after its name. Until the browser knows today, an Account with
any end day counts as ended, which governs hiding alone: until then
nothing is marked.
An ended Account, one whose end day is before the browser's day and that is
shown by `Show ended accounts`, has its name in `text-muted` and, right after
the name, an archive-box icon button drawn as a Help tip's button is: 24px
square, no border or fill, `text-muted`, and `text` under the pointer. It sits
1px above the middle of the name's x-height, so it looks centred beside Hangul
and capitals. It opens
and closes as a Help tip does, in the same panel but as wide as its content,
on one line rather than 256px, with the same padding, edge, radius, shadow,
position and screen gutter. It holds the Active period alone as
`<start day> ~ <end day>`, both in `YYYY-MM-DD`, each in `date` as the `Starts`
day is, with no label. Its
accessible name is `Ended, <Account>` in the Language shown, it is disabled
while a move saves, and only the name changes colour, with no strikethrough
and no reduced opacity. The copy that follows the pointer in a drag has no
icon. An Account group is never marked.
A fixed Account has, right after its name and before the archive-box button of
an ended one, the anchor icon, 14px in `text-muted`, 4px after the name and
outside any link. It is not a control and has no tooltip, and visually hidden
text after it says `Fixed` in the Language shown. A variable Account has
neither.

### Accounts section drag

A grip moves an Account or an Account group.
While it is dragged, a copy of its row, its grip, name and description on a
`surface` fill with an `accent` edge, follows the pointer, and the row itself stays in
place at half opacity; nothing else in the list shifts. A 2px `accent` line
marks where it will land: across the top of the row it will go before, or
across the foot of the list it will end. While it would land in an Account
group, by its heading or in its list, the group is tinted `accent` at 15%
with a 1px inset `accent` edge. An Account dropped on a group's heading goes
last in that group, and on the heading's top quarter, at the top level just
before the group. A 24px drop zone after each Account type's list, not a
row, takes an Account last at the top level. While the pointer is over no
row, heading or drop zone of the dragged row's own Account type, nothing
marks a landing place, nothing is announced as one, and a drop does nothing.
A drop does not animate. While a row is dragged, the pointer reveals and
tints no row; keyboard focus still does.
Screen readers hear where it would land each time that changes: into a
group, before a row, or last in an Account type. From the drop until the
move is saved or refused, the section holds still: its rows, bands and
`Show ended accounts` are at 60% opacity, every button, grip and the toggle
is disabled, nothing can be dragged, and the section is `aria-busy`. Pointing
at a row still reveals it then, its buttons disabled and drawn at that 60%.

### Connections section

The User's Connections in Settings, below the
Language, under its `Connections` heading, semibold in `body-sm`. With
Connections, a secondary `+ Add connection`, named `Add connection`, sits at
the heading's right, and the Connections are a list of panel cards in
`body-sm`, 12px apart, one column below `wide` and two from `wide` up, most
recently created first. A card holds, 12px apart: the MCP client's name,
semibold and wrapping anywhere, over the host of the redirect the User
approved, in `text-muted` and breaking anywhere, with a Danger icon button
named `Revoke <client name>` at their right; its scopes as chips in the
consent page's words, each a `control`-radius box in `body-dense` with an
edge of its own colour, `Change your books` in `accent-text` and
`Read your books` in `text-muted` on a `border` edge; and `Created` and
`Last used` in `text-muted`, each with its day in `date`, in the browser's
time zone. With no Connection the
section holds an empty-state panel instead, its text centred in `body-sm`: a
semibold line, one short sentence in `text-muted` saying that the User
can view and manage their books from an AI application, and a primary
`Start connecting`.

### Deletion section

The last section of Settings, below the Connections, under its `Delete your
data` heading, semibold in `body-sm`. It is a settings row: below `wide` the
text over the button, from `wide` up the text at the left and the button at the
right. The text is one sentence in `text-muted`, saying that it deletes the
User and everything that is theirs, at once and for good. The button is a
Danger outline button, `Delete data`, and it opens the `Delete all your data`
Confirmation dialog. It loads in a section of its own, with a skeleton of a
line and a button.

### Contact page

`/contact`, reached from the Contact link in the Sidebar. The `Contact` heading
is the page heading, and under it one line in `text-muted` says the reply comes
to the User's email. The form sits in a panel card, at most 672px wide: a
`Message` label over a textarea showing 8 lines, which the User resizes
vertically, and below it, at the right, the character count as `n / 5000` in
`body-sm` and `tabular-nums`, `text-muted` and turning `warning` past 5000. The
count is outside the label, so the field's name stays `Message`, and the field
names it as its description. Below the
field the primary `Send` button sits at the right, and the confirmation in
`text-muted` or the refusal in `danger` sits at its left, taking the row's
remaining width. Below `wide` the field, its count, the button and then the
message stack inside the card, the button before the message.

### Assistant page

`/assistant`, reached from the Assistant link in the Sidebar, directly below
`Entries`. The page is as tall as the dynamic viewport and does not scroll: a
title row, a region that scrolls and a foot, with the Top bar or the Sidebar
where they are. The title row holds the `Assistant` heading, the page heading,
and at its right, once anything is in the conversation, `New conversation`: a
button with no edge or fill, in `body-sm` and `text-muted`, `text` under the
pointer, 36px tall, its label after a compose icon. Showing it moves nothing.
Under the row is one column at most 672px wide, filling the height the row
leaves. A User with access sees, from the top: the region that scrolls, the
strip when there is one,
and at the foot of the page the composer, over its notice. A viewport too
short to leave the region 64px scrolls the page instead. There is no second pane at any width. Before a conversation starts,
the region holds an Illustration of Credi welcoming, a line in `text-muted`
saying that the User describes a transaction and the Assistant suggests an
entry, and three example sentences as chips, centred under each other and
together centred vertically in the region. The chips stand side by side and
wrap, each a box with a `border-control` edge, the control radius and `surface`
fill, at least 36px tall. The Illustration is 240×228px at most, from two files
of twice those pixels: a loop of 9 seconds, and a still picture that stands
there instead under `prefers-reduced-motion: reduce`, where the animation is not
fetched. It is hidden from assistive technology. While its file is late its
space stays empty, and when the file cannot be fetched it is gone. When the
region is too short it shrinks, keeping its shape, down to nothing, before the
line or the chips give any room, and the composer never moves; a region still too
short then scrolls. Pressing an example puts its sentence in the
field and focuses it, sending nothing. Once a message is sent all three are
gone, and the region holds the conversation in order: what the User said, on a
panel card at the right, at most 85% of the width; the Assistant's words, in
`text` on the `ground`; a card for each Proposed entry; and the generated screen of
an answer, after its cards. A new message or
answer scrolls the region to its end, and a region at its end stays there when
its height changes. The conversation is a log, so a screen reader hears what is
added to it.

The composer is one control: a `surface` box with a `border-control` edge and
the control radius, holding the message field, which has no edge of its own,
and at its right, at the foot, `Send`, a 36px square primary button with an up
arrow icon. The field is named `Message` and the button `Send`, neither label
shown, and the field shows a placeholder saying to describe a transaction. The
box takes the focus outline and halo while the field has keyboard focus. The
field is one line tall when empty, grows with what is typed to 160px, then
scrolls inside, and shrinks once the message is sent. Enter sends, Shift+Enter
adds a line, and Enter while composing sends nothing. While the field is empty
or holds only whitespace, and while an answer is awaited, `Send` is
`aria-disabled` and at 50% opacity, so it keeps focus and ignores presses.
While an answer is awaited, an Illustration of Credi at work stands
under the conversation, at its left edge, until the answer or a problem
arrives. It is 172×120px, typing on a laptop beside a ledger and a growing bar
chart, in a loop with no visible seam. Its space is there from the moment the
message is sent and the picture appears in it 300ms later, so a quick answer
shows nothing and nothing in the conversation moves. Under
`prefers-reduced-motion: reduce` a still picture stands there instead and the
animation is not fetched. The picture is fetched when the message field takes
focus; while its file is late or cannot be fetched the space stays empty. It is
hidden from assistive technology and one visually hidden `role="status"`
message, `Loading…`, announces the wait. A message that could not be answered
stays in the conversation and leaves a line in `danger` there over the secondary
`Try again`, which sends it again; sending the same words again holds them once.
One refused because the session ended says to sign in again, one too large for
the Assistant says to ask for less, to record it in Entries or to start a new
conversation, and one refused for access leaves what a User without access reads,
with the link to Contact. A message over 2,000 characters, one past 30 in a
conversation and one past 50 in 24 hours are refused, sent again or not: each
leaves the conversation, returns to the field and leaves a line in `danger`
naming the limit or saying to start a new conversation. At the daily limit the line says that it
was reached, that the message was not sent, and the time of day, on a 24-hour
clock, at which it can be, named as tomorrow's when it is, and once that time
has passed, that it can be sent now. When the field holds something else by
then, the message stays in the conversation over `Try again` instead. A message
the page does not send stays in the field, and leaves the `Try again` of a
failed one. While an answer is awaited `New conversation` is `aria-disabled`.
With a proposal neither posted nor replaced it first asks `Discard unsaved changes?`, and so does
leaving the page; once cleared, the field takes focus.
Under the composer, always shown, a line in `text-muted` says that the
conversation and bookkeeping information are sent to Anthropic, and the field
names it as its description. `Learn more` follows it, drawn as a link: a button
that opens and closes, under that line and also in `text-muted`, the whole
disclosure with its link to the Privacy policy, and says whether it is open. It
starts closed. The field is held until the page is hydrated, under the Loading
indicator. The Skeleton is a line over a block: it cannot know whether the
conversation or a card will arrive, so it draws neither. A User without access,
and every User while the Assistant is unavailable, sees a panel card in the
place of all of that: a sentence saying that the Assistant is currently
available to selected users only, over a link to Contact, or one saying that it is not available.
Neither has a field.

### Generated screen

What the Assistant arranges from four components of the app. It sits in the
conversation like the Assistant's words, on the `ground` with no edge or fill,
so it cannot be taken for a Proposed entry card.

- A stack puts what it holds in one column, at the left, 8px apart.
- A text is drawn as the Assistant's words are. Markup in it is shown as typed.
- A screen holds at most one Account choice, so a second thing that is unclear
  is asked about in the next answer.
- An Account choice is a group named by its label, in `body-sm`, medium,
  `text-muted`, over one secondary button for each Account, side by side and
  wrapping. A button says the Account's name alone. It is at least as tall as
  other buttons, and a name too long for one line wraps inside it, growing it.
  The group's label wraps too, a long unbroken one included.
  Pressing one sends that name as a message.
- A page link is a Link, named as the Sidebar names the page.
- An Account choice pressed where the message would not be sent, in a full
  conversation, leaves the line saying to start a new conversation. The buttons stay
  usable and nothing goes in the field.

A screen is answered once anything is sent after it, by a press or in words.
The buttons of an answered screen stay, `aria-disabled`, so the one pressed
keeps focus. A page link stays usable.

### Proposed entry card

What the Assistant offers to post, drawn so it cannot be taken for an Entry in
the books: a `border-control` dashed edge, the panel radius and no fill, so the
`ground` shows through. From the top: `Not yet posted` in
`body-sm`, semibold, `text-muted`; the day, the Title in semibold and the memo;
between two `border` hairlines, one row for each line with its Side in the
Side's colour, its Account's name and its amount; and at the foot, at the
right, the secondary `Edit` and the primary `Post`. The card is named by its Title, or by its label when it has
none. Its focus ring is `text`, 2px wide and 2px outside the edge.

`Edit` opens the entry form in the dialog of `Edit entry`, titled and saved as
there and asking the same question before it drops a change. The form follows
the entry form mode, and takes the multi-line one for more than one line on a
Side. Saving changes the card and posts nothing, and the line about a post that
did not go through goes away. `Edit` reads the chart, the Titles and the entry
form mode when it is pressed, so the form offers what the books hold then. While
it does, `Send`, `Try again`, `New conversation`, every Account choice and every
`Edit` and `Post` are `aria-disabled`. When they cannot be read, a line in
`danger` on the card says to try again, or to sign in again; the line
goes once the card is posted or replaced. `Edit` is also `aria-disabled` while an
answer is awaited, as `Send` is, and while a post with its card's Request key is,
its own or that of a card it replaced, so a form is never open on a card that
stops being open.

A card a new proposal took the place of shrinks to one line with no edge and no
fill, in `body-sm`, `text-muted`: its Title and amount struck through, then
`Replaced by a new entry proposal`. It has no `Edit` and no `Post`, and the strip does
not count it. A posted card is never replaced: a new proposal for a card posted
while its answer was awaited arrives as already posted, since it has the Request
key that card was posted with.

`Post` puts what the card shows into the books, and is `aria-disabled` while
its answer is awaited, so it keeps focus and ignores presses. A posted card
has a solid `accent-text` edge and the `surface` fill; its label is a check and
`Posted`, in `accent-text`; and in place of `Edit` and `Post` it
has a link to Entries, `View in Entries`. Focus stays on the card, and the
conversation's log announces the change. Posting does not scroll the
conversation: only a new message or answer does. A card whose Entry turns out to have
been posted already, with other content or as an Entry since deleted or
corrected, keeps the dashed edge and no fill,
since what it shows is not what the books hold; its label says the entry was
already posted, over the same link. A post that does not go through leaves a
line in `danger` above the foot, with the card's values kept and `Post` still
there: that whether it was posted could not be confirmed, and posting again
creates no duplicate; that the books refused it, that
the session ended, or that the Assistant is unavailable. One refused for
access leaves what a User without access reads, with the link to Contact.

### Strip of proposals off screen

A panel card between the conversation and the field, saying how many Proposed
entries have a `Post` button that is not fully visible, with a secondary `Show`
button that scrolls to the first of them and focuses its card. With none there
is no strip.

### Connection dialog

`Connect an AI application`, opened by
`Start connecting` or `+ Add connection`. Below `wide` it is a sheet on the
`surface` rising from the foot of the screen over a `ground-dark` scrim at
60%, its top corners rounded, as tall as its content and at most the viewport
less 64px; from `wide` up it is centred over the same scrim, a `surface`
panel with a `border` edge, 560px wide at most. A `surface` bar holds its
title and a close icon named `Close`, and below it three numbered steps in
`body-sm` scroll, each with a semibold title: `Copy the MCP URL`,
`Add it to your application` and `Sign in and approve`. The second step holds
a tab strip, `Claude` and `ChatGPT`, drawn as the segment strip of the
Settings choices: the shown tab semibold in the chosen segment's tint and
ring, the other in `text-muted`. It opens on `Claude` every time, the left
and right arrow keys move between the tabs, a touch swipe across the panel
moves between them as the Account sheet's does, both panels moving together
as the Account sheet's do and following the finger, while a mouse drag,
selecting a command included, never does, and the panel below the strip holds the shown client's
guidance in short groups 16px apart, each ending in a link to that vendor's
own help, opening in a new tab. `Claude` has two: add the MCP URL as a custom
connector in claude.ai or the desktop app; and in Claude Code, run `claude mcp
add --transport http credebi <MCP URL>`, then authenticate from `/mcp`, the
command in a `control`-radius box on the `ground` with a `border` edge, in the
sans face, wrapping anywhere. `ChatGPT` has one: turn on developer mode under
Apps in its settings, create an app with the MCP URL and choose OAuth. The
guidance names as few of the vendor's menus as it can, and no other client.
The last step says in `text-muted` that the application opens a Credebi page
to sign in, review and approve, after which the Connection appears in the
list. `Close`, Escape or a click on the scrim closes it, and focus returns to
the button that opened it. It remembers nothing between openings.

### MCP URL field

The first step's read-only field, drawn as a control in
the sans face, not `figure` or `date`, wrapping anywhere and as tall as its
text, so a long MCP URL shows whole at any width. A secondary `Copy` sits at
its right. Pressed, it puts the MCP URL on the clipboard and reads `Copied`
for two seconds, counted afresh on each press, and a polite status line
below the field, in `body-sm` and `text-muted`, says the MCP URL was copied.
When the browser refuses the clipboard, the field's text is selected and the
status line asks the User to copy it themselves, said again on each refused
press.

### Entry search form

After From and To come Account, Description and Memo, in that order,
then the submit. From and To are each optional here: an empty end is no
bound on that end, and both empty is every day. Account is as wide as a
closed select of its choices would be, sized by the widest of `Any
account` and the Account names, and never wider than the row. From
`wide` up Description, Memo and the submit are one group, at least 320px
wide, that wraps below the other fields as a whole, so the submit stays
on Description's row and an open Title list does not cover it. Description and Memo share the group's spare width. Description
is the search form's field size, `body-sm` with a plain label, as its
neighbours are, and offers the same Title suggestions as the entry form.

With a query, the Entry search results are never shown before the search form,
so its arrival cannot move them: until then both Skeletons stay. The form does
not wait for them, and where its read fails they show under its Section
error.

### Match count

Entry search shows the Match count beside its `Results` heading, on the
heading's row, 8px after it and aligned to its baseline, in `body-sm` and
`text-muted`. It is plain text outside the heading, so the region is still named
`Results`, and it is not a live region. A refused search, the Skeleton and the
Section error show none. It reads `1,234 entries` and `1 entry` in English,
`1,234건` in Korean and `1,234件` in Japanese, the Language grouping the digits.

### Date presets

One secondary button, holding a bolt icon, not a calendar,
so that the only calendar on a range form is each field's own, and the name
of the Applied preset, or the text `Choose a period` when none applies, sits beside From and To on every width, on Entry
search, the Income statement's `Statement period` form, the `Trend range` form
of the Income statement trend and of the Assets and liabilities trend and the Budget page's `Budget period`
form. A long name is truncated on the
button, and its whole name is the button's accessible name. Below `wide` the
button is narrow, 40px wide, and shows the bolt icon alone, its visible label
truncated away, so From and To keep their width; the whole name stays its
accessible name. It
opens the picker by click, tap, Enter or Space, never by hover. From `wide`
up the picker is a popover 6px under the button, a `surface` panel with a
`border` edge and no shadow; below `wide` it is a compact sheet rising from
the foot of the page on the `ground`, a `surface` bar holding `Choose a
period` and a close icon, so the page above it stays in view and does not scroll while the sheet is
open. Four tabs run
the picker's full width, `Year`, `Quarter`, `Month` and `Relative`, the shown
one underlined in `accent` and set in `accent-text`, semibold. The picker
opens on the Applied preset's tab, on the year page or year that holds it;
with no Applied preset it opens on the tab of the last preset chosen on that
screen, which the browser's local storage keeps under one key per screen
holding only the category, written when a preset is chosen and never on
browsing or dismissal; with nothing remembered, an unknown value or storage
unavailable it opens on `Month` without an error. A touch drag across the choices follows the finger and moves one tab, as
in the Account sheet, both panels moving together as the Account sheet's do, and never wraps from `Relative` to `Year` or back. Nothing
scrolls. `Year` shows twelve years in rows of four, between a `Previous` and
a `Next` chevron, paging by twelve years from 0001 to 9999. `Quarter` and
`Month` follow the Month input's grid: one year between a `Previous year` and
a `Next year` chevron, then the four quarters or the twelve months in rows of
four, each named in full as `Q2 2026` or `Jun 2026` and showing `Q2` or
`Jun`. `Relative` is a matrix: three columns, `Last`, `Around` and `Next` in that
order, under column headers set in `text-muted`, and a row for each length,
each row headed by its length for assistive technology, with no empty cell.
Each cell is a whole preset named in full, such as `Last 6 months` or
`±6 months`. The picker marks the Applied preset, and only it, on
`surface-chosen` and as pressed to assistive technology. The year, quarter and month that hold today, the
Current period, each carry a small dot in `accent` at the top right of the
choice, in place of any underline, and a hidden label that names them as the
current year, quarter or month; a Relative choice never does. A Current
period that is also the Applied preset shows both the dot and
`surface-chosen`. Arrows move across the tabs and across
the choices of `Year`, `Quarter`, `Month` and `Relative`, the matrix moving a
row with Up and Down. In the popover and in the sheet Tab
and Shift+Tab stay within it, while the page behind the sheet stays tappable
to dismiss it. Choosing a choice fills From and To, submits the form and closes
the picker; moving between tabs, years and pages changes nothing. Escape, a
click or tap outside, or the close icon closes it without choosing, and focus
returns to the button. On both trends and the Budget page a choice fills From
month and To month with the calendar months it covers, and Relative has rows of
3, 6, 12, 24 and 36 months, each counting the current month. Entry search and the Income statement have rows of
1, 3, 6, 12, 24 and 36 months.

### Period step buttons

`Previous period` and `Next period` stand directly after the title of the
range form on Entry search, the Income statement, the Income statement trend,
the Assets and liabilities trend and the Budget page, on every width: a chevron to the left and one to the
right, each a bare icon button, 32px square to press, `text-muted` and `text`
under the pointer, with no border or fill, 8px after the title and without
making its row taller. A button with
nowhere to step, while either end of the range is empty, incomplete or not a
real day or month, the first end is later than the second or the step would
leave the years 0001 to 9999, is shown at half opacity and does nothing, and keeps the focus it has. After a
press the focus stays on the button pressed
once the form is shown again.

### Entry form reset

An Icon button named `Reset`, holding a 20px counter-clockwise arrow, in the `New entry`
heading's row on the entry form, directly before the frequent entries button at every
width, and absent from `Edit entry` and the frequent entry dialogs. Where the row is too
narrow for the heading and both buttons, the two buttons go together to a line below the
heading, still at the right. One press, with no question, returns the form to how it is
when first opened in the User's Entry form mode: every input, line, mark, notice and
refusal gone, the totals and the Difference at 0, and the Date today, whatever day was
there, the one kept after `Add entry` included. Focus then goes to the Description, with
its list of Titles closed. It is available exactly when a press would change something:
any input, any message, or a Date that is not today. The Account picker's search text
does not count. It is unavailable while the form saves. A reset form holds no unsaved
input.

### Frequent entries

One secondary button named `Frequent & recurring`, at the right of the `New entry`
heading's row on the entry form, always shown, whether or not the User has a
template, and absent from `Edit entry`. When Recurring entries are due (below), the button
shows their number after its name, in `figure-sm` on an `accent` fill with the control radius,
and its accessible name is `Frequent & recurring, <n> due` in the Language shown; with none due
it shows no number. It opens by click, tap, Enter or Space,
never by hover. From `wide` up the list is a popover 6px under the button, 320px
wide, a `surface` panel with a `border` edge and no shadow, named `Frequent &
recurring`; below `wide` it is a compact sheet rising from the foot of the page on the
`ground`, the surface the Date presets use, a `surface` bar holding `Frequent &
recurring` and a close icon, with the page above it in view. Escape, a click or tap
outside, or the close icon closes it, and focus returns to the button. Tab and
Shift+Tab stay inside it. Focus starts on the selected tab.

At its top are two tabs, `Frequent entries` and `Recurring entries`, drawn as the sheet tabs
are, in the popover and in the sheet. Below `wide` the two panels move together on a change of tab
and follow a finger's drag as the Account sheet's do (see `Account sheet`), except that a drag that
starts on a grip moves its row alone; the popover neither slides nor follows a drag.
`Frequent entries` holds the templates that do not repeat,
`Recurring entries` those that do. The list opens on `Recurring entries` when any is due and on
`Frequent entries` when none is, decided from today at the press, and remembers no tab. The Left and Right arrows move between the tabs and open each as they reach it, and Tab
leaves the tabs for the open one's rows. After a save the list shows the tab the saved template
is in, and when the row the dialog was opened from is no longer shown, focus goes to `Add`.

Each row of `Frequent entries` is a grip (below), a button holding the Title and amount, and the row's `⋯` menu. The Title is in
`body-dense`, `text`, and at the end of the same line its amount in `figure`, formatted as the
app's other amounts are, with no Account or warning, in the User's order, a long Title wrapping
beside an amount that never leaves the row. The amount stays on the Title's first line, beside a
Title of any length, whatever its width: every amount up to 999,999,999 does, in the 320px popover
with a 15px scrollbar and in the sheet at 390px and at 320px. Only when the room beside the amount
would leave the Title under 3rem (48px) does the amount drop to a line of its own, right-aligned,
so a large amount never crushes the Title. The amount is the total of one Side when every line
gives one; for a template of one debit and one credit line, the amount either line gives, the one
Two-line mode fills. Any other template with a blank amount, and one with no amount at all, shows
`—`, the em dash a share with no value shows, in every Language. The list scrolls past 320px, or
past 45% of the viewport's height in the sheet. With no template the list says, in `body-sm` and
`text-muted`, `Manage the entries you post often.` in the Language shown.

A row of either tab is tinted `surface-hover` across its whole width, with the `control` radius,
while the pointer is on any part of it, its grip and `⋯` menu included, and not while a move is
being saved.

A row of `Recurring entries` is the same button and menu with no grip. Right after the Title, on
its last line or, only for want of room, on the next, a badge says `Monthly` or `Yearly`, both
alike: `label` without its capitals, `text-muted` on a `badge` fill with the `control` radius,
smaller than the Title. The fill is opaque, so a tinted row does not show through it. A screen
reader hears the Title, the repeat, the amount and the day apart. Under the Title and amount, on a
line of its own in `body-sm` and `text-muted`, the row says only the day of the Occurrence shown in the User's Language, month and day, with the year only when it is
not the current one. That is the first Occurrence in a month, or year, after that of the
latest-dated Entry under its Description (ADR-0043), or the first of all when no Entry is under it
or none reaches the first Occurrence's month, or year. A day that is today or past is due: it takes
`warning` and the semibold weight, so colour is not the only sign, and says `Today` or `Overdue` in
text hidden from the screen and read by a screen reader. No word shows for it. Today is the
browser's: until it is known no row is due and the button shows no number. The rows are in order
of the day shown, earliest first. A Recurring entry with no Occurrence left before the year 10000
shows its badge and no day, is listed last, and is never due; choosing it keeps the form's Date as any
template does. With none, the tab says
`Manage the entries you post regularly.` as the other tab says its own.

Pressing a row's button fills; pressing its grip or its menu never does. Choosing a Title closes the list, as Escape does, and fills the
entry form: the Description, the memo and every line are replaced, and nothing is posted. The
form's Date is kept, except that a Recurring entry fills it with the day its row shows, today,
past or to come; after `Add entry` the form keeps that day as it keeps any day posted. The form
shows no mark of which kind filled it. Focus goes to the first blank amount in the form's
order, otherwise to `Add entry`. Two-line mode takes a template of one debit and one
credit line, both lines taking the amount that either gives, or none; any other
template leaves the form as it is and shows the `Needs Multi-line mode` mark under the
Description, whose explanation is worded for a template and links to `Settings`, and
typing a Description or choosing one clears it. Multi-line mode takes any template. An Account not
active on the form's Date, after that filling, is filled and marked as the form marks any such line. A template line
whose Account was removed has none: in Two-line mode its Side is left to choose and the amount is
still filled; in Multi-line mode the line is left out, and under the Description field a notice in
`body-dense` and `warning` says so: `A line was left out because its account was removed. Choose
an account to add it back.`, or for several lines `<n> lines were left out because their
accounts were removed. Choose an account for each to add them back.` The same text is also set
in a visually hidden `status` region, rendered beside the form and not inside it and always
mounted, so a screen reader announces the notice. At every fill the region is emptied and then
set, so a second fill with the same text is announced too. Typing in the Description field,
choosing a Title or choosing another template clears both. While
`Add entry` is pending, choosing a template closes the list and fills nothing.

Input of the User's own, other than the Date, is asked about first, in `Discard
unsaved changes?` with a message of its own saying that filling in a frequent
entry replaces what was typed. The list is closed already; `Keep editing` keeps
everything and returns focus to the button, and `Discard` fills. No question is
asked when the form is empty or emptied again by hand, holds only a changed Date (an
Account that stops being active on it included), or holds exactly what a template
filled. What a template filled counts as unsaved input in the entry form
when leaving the page.

When the render after a change could not read the form's section again, the list stays as last
read and says so at its top: `This list could not be updated just now, so it may
be out of date.` in `body-sm` and `danger`, announced as an alert, with a secondary `Try again`
button under it. `Try again` renders the page again and is unavailable while that runs, through
`aria-disabled`, so it keeps focus when the render fails again. A render that fails again keeps
the notice and announces it again; one that succeeds removes the notice, and after `Try again`
focus goes to `Add`, unless the User has moved focus elsewhere since
pressing it. Templates can still be chosen, edited, deleted and moved, and one already gone is
refused as it otherwise is. An empty list shows the notice and `Try again` in place of the text
for an empty list, which could be false.

A rule in `border` sets the foot apart, and `Add` stands at its left as a secondary button,
always shown, on either tab.

Each row ends with the `⋯` Row icon button an Entry's row has, named `Entry actions` in the
Language shown and described to assistive technology by the row's Title. It opens the Action menu
(see `Entry row actions`), listing `Edit` and `Delete`, right-aligned under the button and above
the popover or the sheet, so the list's scrolling does not cut it off and a press in it does not
dismiss the list. Escape closes an open menu first and returns focus to its button; Tab closes it
and moves on from that button.

`Edit` opens the template dialog titled `Edit
frequent entry`, drawn as `Add` draws it and over the list, filled with the template: its
Title, memo and lines, an amount left blank still blank. It opens in the User's Entry form
mode, and in Multi-line mode when the template has more than one line on a Side, whatever
the User's mode. An Account the template holds that is not active today stays in the
dialog and in the template, and does not stop the template being saved; the Accounts
offered to choose from are those active today and the ones the template names. A line whose
Account was removed has none. Two-line mode leaves its Side to choose, and the save is refused
until it has an Account. Multi-line mode leaves the line out, and under the Description field a
notice in `body-dense` and `warning` says that saving leaves it out: `A line of this frequent
entry has no account because it was removed. Saving leaves that line out.`, or for several lines
`<n> lines of this frequent entry have no account because they were removed. Saving leaves
those lines out.` The notice stays while the dialog is open, and the save is allowed. The dialog
has no live region: its accessible description is the notice, so it is read when the dialog
opens. Saving follows the rules for `Add`, with the same
refusals; a template that does not repeat keeps its place in the User's order and one that
repeats is placed by its day, and it may keep its own Description or change only its case. A template that is gone answers `This frequent entry is no longer
here. Reload the page.` in place, the input kept and the dialog open. Closing the dialog
with changes opens `Discard unsaved changes?` with the message for changes to a frequent
entry; unchanged, it closes at once. Either way focus returns to the row's `Entry actions`.

`Delete` opens the Confirmation dialog titled `Delete frequent entry`, naming the
template in semibold, with `Cancel` focused and `Delete` as a danger button reading
`Deleting...` while it runs. A refusal shows in the dialog as the Accounts' do, a
template that is gone included, and the template stays listed. A deleted template leaves
the list, and focus goes to `Add` when the row it
came from has gone. Editing or deleting a template changes no Entry.

A grip is always shown, named `Move <Title>` in the Language shown. A grip moves a template as it moves an Account in the
Accounts section drag (see `Accounts section drag`): a copy of the row, its grip and
Title on a `surface` fill with an `accent` edge, follows the pointer; the row itself
stays in place at half opacity and nothing else shifts; a 2px `accent` line marks where
it will land, across the top of the row it will go before or across the foot of the last
row, and a drop does not animate. A template dropped on a row above it goes before that
row, on a row below it goes after that row, and on itself or on no row it stays. A list
longer than its panel scrolls while a grip is dragged near its edge. Each drop saves; from
the drop until the move is saved or refused the list of either tab is at 60% opacity, `aria-busy`, with
every grip, row menu and row button unavailable through `aria-disabled`, so a row cannot fill
the form and close the list before a refusal is seen, and a press on one keeps the focus in the
list, where Escape still closes it. A refused or failed move puts the row back
and says so in an alert under the tabs, whichever tab is open by then, in the Language shown.

From the keyboard, with focus on a grip, Space or Enter picks the row up, each Up or Down arrow
moves it past one row, Space or Enter drops it, and Escape puts it back, with focus on the
grip throughout, unless the User has moved focus elsewhere since the drop. Keys pressed at once after
the pick-up count, however fast they come. Escape while a row is picked up does not close
the list; once nothing is picked up and no menu is open it does. Closing the list while a row is
picked up puts it back, saves nothing and leaves no key held, as does focus or a press
leaving the grip, a dialog opened from the list included, and switching to another browser tab.
A key held down does not repeat Space or Enter. A drop by pointer outside what the list shows,
however long the list, moves nothing. The grip is described to assistive technology by the
instructions for Space or Enter, the arrows and Escape, in the Language shown, heard when it takes focus. Screen readers hear the row picked up,
each place it would land (`before <Title>` or `last in the list`, or that it stays), and
the drop or the return, in each Language. The order is the same
after a reload, and a new template that does not repeat goes last.

`Add` opens the template dialog, drawn as `Edit entry` (see `Edit entry dialog`) over the
list, which stays open behind it: a press inside the dialog does not dismiss the list.
It is titled `Add frequent entry`, holds the entry form in the User's Entry form mode
with no Date, an Account choice among the Accounts active today, and amounts that may
be blank, and its submit is a primary button reading `Save`, `Saving...` while it
runs. Under the Memo it holds the repeat fields, in this dialog however it is opened, each a
radio group drawn as the Segmented control: `Repeat`, with `Does not repeat`, `Every month` and
`Every year`; and, while it repeats, `First day`, a day field as `Date` is, `Month end`, with
`Same day number` and `Last day of the month`, `On a weekend`, with `Keep the day`, `Weekday
before` and `Weekday after`, and in `body-dense` and `text-muted` the line `An entry with the
same description counts as that month's.`, or `that year's.` `Month end` shows only when its two
choices would ever differ: a first day that is the last of a month shorter than 31 days for a
monthly repeat, or February 28 of a common year for a yearly one. `Add` starts with `Does not
repeat` on `Frequent entries` and with `Every month` and today on `Recurring entries`; `Save as
frequent entry` starts with `Does not repeat`, and its first day is the Entry's. A first day that
is blank or not a day holds the save and says so on the field. A refusal shows in place as the entry form's does, naming the reason: a missing
Description, a Description already used, the limit of 50, an amount that is not a whole
number above zero, a template that is not balanced when every amount is given, or a
missing debit or credit. The input is kept
and the dialog stays open. `Close`, Escape or a click on the scrim closes it at once
when the form holds what it opened with; with changes it opens `Discard unsaved
changes?` with the message for an unsaved frequent entry. A saved template closes the
dialog, returns focus to `Add`, and appears last in `Frequent entries` or, when it repeats, in
its place by day in `Recurring entries`.

### Account picker

From `wide` up the Accounts to choose from sit right of
the entry form in a `ground` panel with a `border` edge, the `panel` radius
and the `lift` shadow. At its top a
`surface` strip holds a `Find an account` search field with a search icon
inside its start, on the `ground` with a transparent edge rather than an
Input's, narrowing both Sides as the Account sheet's does, with the
same `No account matches` line. From `wide` to below `split` one Side is
shown at a time under `Debit` and `Credit` tabs, drawn as the Account sheet's
but with the shown tab underlined and set in its Side's colour. In Two-line
mode, choosing an Account on one Side while the other has none shows the
other Side's tab, as the Account sheet does; a choice that leaves both Sides
with an Account keeps the tab, and in Multi-line mode ticking an Account keeps
it too. A touch drag across the Accounts follows the finger and switches the tab as
the Account sheet's does, and every change of shown tab moves both panels
together as the Account sheet's do, while from `split` up, where the tab strip
is not shown, a drag changes nothing and nothing slides. When a submit
finds a Side missing its required Account, the first such Side's tab is
shown, so the browser's message is visible. From `split`
up there are no tabs and the two Sides sit side by side, Credit's column
behind a `border` hairline. Each Side is headed by its name in `label` and the
Side's colour over a 2px rule in that colour. Each Side lists Assets,
Liabilities and Equity first, in that order, then Revenue and Expenses, the
one usually posted on that Side first: Debit lists Assets, Liabilities,
Equity, Expenses, Revenue, and Credit lists Assets, Liabilities, Equity,
Revenue, Expenses. Only the types move: within
each, the Accounts and Account groups keep the User's order, a search narrows
them without reordering, and a type with no Account on the Entry's day stays
hidden wherever it falls. Everywhere else, the Chart of accounts in Settings
and Entry search among them, the types keep their usual order. Each Account
type is a Band inset in the Side's column, padded 6px 8px, carrying at its
right edge the type's Balance direction for that Side, and its Accounts sit after it as
chips that wrap, so many Accounts list across rather than down: a chip has no
fill and a `border` edge, `border-control` under the pointer, and a chosen
one a `surface-chosen` fill, `accent` at 12%, an `accent-text` edge and
medium text. Under each Band the Accounts sit in two
columns, an 84px caption column with 10px after it, and the chips. An Account
group's name sits in the caption column, medium and in `text-muted`, level
with the first row of its chips, which wrap beside it; it is a heading over
its Accounts, not a control. The group is padded 8px above and below and
bounded by 1px dashed rules across the Side's column, above and below, in
`border-control` at 55%; two groups that meet share one rule, and a group
draws none where it meets the edge of its Account type: none above when no
Account shows between it and the Band, none below when no Account shows
after it in the type. A search that hides Accounts moves those edges with it. The rules are
decoration and carry no contrast pair. Ungrouped Accounts, wherever they fall
in the User's order, are padded 6px above and below, carry no rule and leave
the caption column empty. An Account type none of whose Account groups
holds an Account on the Entry's day has no caption column at all: its chips start at the
Band's edge, padded 6px above and below. A search does not count, so the
layout holds still while the User types. The picker draws no folder icon and
no tree connector.

### Suggested accounts

While the form's Title matches one of the User's,
each Side of the Account picker, and each tab of the Account sheet, opens
with up to three Suggested accounts under a Band of their own above the
Account types' Bands: the Suggested Band, drawn as an Account type's is,
with the same padding and radius, `Suggested` in `body-sm`, semibold, in
`text`, led by a 16px sparkle icon in `text`, and tinted `band-suggested`,
a touch mintier than `fog`, so it reads as no Account type's. The Accounts under it are drawn as those below -- chips
that wrap in the picker, padded 6px above and below, rows in the sheet --
with the same radio or checkbox, and a chosen one is shown chosen in both
places. The section is gone while `Find an account` holds text, and absent
when the Title is empty or matches none. The Suggested Band carries no
Balance direction, since it mixes Account types.

### Account sheet

Below `wide` the Accounts leave the form
and open `Choose accounts` as a modal dialog rising from the foot of the page
to 64px below its top, on the `ground` over a `ground-dark` scrim at 60%. In
Multi-line mode each Side opens it with `Add debit account` or
`Add credit account`, a text button in the Side's colour after a `+`. In
Two-line mode each Side's row is itself one full-width button, named
`Choose debit account` or `Choose credit account`: the Side in `label` and the
Side's colour, then `Choose an account`, semibold and in the Side's colour,
while it has none, or the Account's name, semibold, led by its Tile and
followed by its Balance direction as an Entry line's, and a chevron icon at
the row's end once it has one. From `wide` up the row is not a button and
shows the chosen Account the same way. A `surface` bar holds the sheet's title and, in
Multi-line mode, `Done`, a primary button, or in Two-line mode the close
icon, as the Date presets sheet's bar is; below it Debit and Credit are tabs drawn as
the Date presets sheet's, then a `Find an account` search field, then the
shown Side's Accounts grouped by Account type in that Side's order, as the
Account picker's, narrowed to those whose name
holds the text typed, or `No account matches` and the text when none does.
Each Account type is a Band, padded 6px 8px, carrying the type's Balance
direction for the shown Side at its right edge as the Account picker's does,
and each Account is a row 32px tall; a chosen one is tinted `accent` at 15% and semibold. An
Account group's name, semibold, follows the folder icon, 14px in
`text-muted`, and its Accounts hang from it by tree connectors as in the
Accounts section: `├` before each but the last shown, `└` before the last
shown, so Accounts that `Find an account` or the Entry's day leave out draw
none.
The tab names the Side, so no Side heading is shown above the Accounts, though
each column from `wide` up keeps one. In Two-line mode, choosing an Account
on one Side while the other has none shows the other Side's tab, and a choice
that leaves both Sides with an Account closes the sheet; in Multi-line mode
ticking an Account keeps the tab. A touch drag across the Accounts moves the
shown panel with the finger and its neighbour beside it, the next tab's to the
right and the previous one's to the left, the selected tab unchanged until the
finger lifts. A gesture is judged once, when it has moved 10px: it locks as
horizontal when it has moved at least 1.5 times as far across as down, and
otherwise is ignored to its end, and a locked one stays locked however it moves
afterwards. It must start more than 24px from either edge of the screen, and
start off the tab strip, the bar and any field that takes text, `Find an
account` included. The panels move 1:1 with the finger counted from where the
gesture locked, so they do not jump as it locks, and the panel area keeps the
shown panel's height while the neighbour fills the area's. On release the neighbouring tab is shown when the finger
has moved at least a third of the panel area's width from where it began, or on
a flick: at least 24px in all, at 0.3px/ms or faster towards that tab, the distance moved over the last 100ms
divided by 100ms, or by the gesture's whole duration when that is shorter. A flick of that speed the other way returns, whatever the distance,
and so does anything else. Past the first or last tab the panel moves a quarter
as far as the finger and returns on release, and tabs never wrap. A cancelled
gesture or a second finger anywhere on the screen returns, a mouse press during
a touch drag changes nothing, a change of tab by key or by the form's own rules
during a drag leaves two panels moving at most, and closing the sheet during a drag
switches nothing and leaves the panels at rest. A drag that locks on an Account never
chooses it, whether it switches or returns, and the click that follows any
locked gesture, and only that touch's own, is dropped, so a keyboard or
programmatic click still works; nothing drags where the tab strip is hidden.
Every change of shown tab while the panels are showing, by drag, tap, arrow key
or the form's own rules, moves both panels together over 200ms, ease-out,
clipped to the panel area: the outgoing panel leaves as the incoming one enters
from the side its tab lies on, the left for an earlier tab and the right for a
later one, and after a drag they settle from where the finger left them,
whether they switch or return. Between tabs that are not
neighbours only those two panels move. Where the two differ in height, the
panel area eases to the new height with the same timing. The outgoing panel is
inert while it is still visible and hidden once the switch settles, another
switch or a new touch in the panel area during a settle finishes it at once and
starts from rest, a swipe that begins with that touch is still taken, and the
click that follows that same touch is dropped wherever it lands, the tab strip
and the bar included, unless it is on the control that was under the finger
when the touch began, so that a tap never acts on a control the finish has moved
under it; a touch on the tab strip, the bar or `Find an account` leaves the
settle running. Under `prefers-reduced-motion: reduce` nothing follows the
finger, the same rules decide on release and a switch is immediate, height
included. Opening the sheet on a Side other than the one it
was left on shows that tab with no slide. Debit and Credit each scroll on their
own and keep their own position while the sheet is open, each starting
at its top, so returning to a Side, by any means of switching tabs, shows it
where it was left; during a settle the outgoing panel keeps the height and
scroll position it had and the incoming one shows at its own saved position
from the first frame, and closing the sheet forgets both. `Done` or the close
icon, Escape or a click on the scrim closes it, and
focus returns to the button that opened it.

### Entry form grid

From `wide` up the entry form and the Account picker
sit side by side, 24px apart: as two equal columns below `split`, and from
`split` up the entry form in a fixed 400px column with the picker taking the
rest. Wherever the form names a Side, the name is in `label` and the Side's
colour.

While the entry form saves, and its submit reads `Adding...`, its input is
locked: Date, Description, Memo, the Account choices, amounts, each amount's
`Clear amount`, and in Multi-line mode `Remove` and `Fill the difference`, each
disabled at 50% opacity and showing the value it held when `Add` was pressed; the day cells of
an open calendar are dimmed and do nothing, so focus stays inside it. What only
looks, such as the Debit and Credit tabs, the Account picker's search, a Help
tip, links, `Sign out` and the rest of the page, keeps working. The locked
input still counts as unsaved until the save succeeds. A control that becomes
disabled while focused loses focus; when the save is refused every control is
enabled again with its value kept, and focus returns to the control that held
it when `Add` was pressed, unless it is already on another element. A save that
fails on the network is treated as a refusal, each time it fails: the form says
the save failed, keeps the input and returns focus the same way. A
successful `Add` leaves a fresh form, enabled.

### Date, Description and Memo

From `wide` up Date and Description share one row: Date
in a 148px column, Description filling the rest. Below `wide` they wrap, Date at its
own width and Description growing beside it. Memo takes the next row at full width.
Their labels are medium, in `text-muted`.

### Title suggestions

Title is a combobox, in the entry form, Edit entry
and Entry search's Title criterion alike: clicked, typed in or opened with
the arrow keys, it lists the User's Titles containing the typed text, in
`body-dense`, just below the field and exactly as wide. The list is a
`surface` panel with a `border` edge, the `control` radius and no shadow,
scrolling past 240px. An option under the pointer, and the one the arrow keys
reach, is tinted `surface-hover`. Choosing one, by click or Enter, fills the
field and closes the list; Escape closes it alone. Nothing is listed when no
Title matches. Enter and Escape pressed while an input method is composing
finish the text and nothing else, in Edit entry too, whose dialog they never
close.

### Account combobox

Entry search's Account criterion is a combobox that
takes an Account and nothing else, sharing the Title combobox's keys and its
list's look, at every width. Clicked, typed in or opened with the arrow keys,
it lists the Accounts whose names hold the typed text by Typed match, every
one while the field is empty, flat in the Chart of accounts' order with ended
Accounts last. Each option leads with its Account type's Tile, and is named
its Account name then its Account type's name.
When nothing matches, the list says `No account matches` in `text-muted`.
Choosing fills the field with the name and submits the Account's id. The
field showing a chosen Account leads with its Tile, inset 8px, and while an
Account is chosen a bare Icon button holding the close icon, named `Clear
account`, sits at its right end and returns it to empty. Empty, the field
reads `Any account`. Opening it with an Account shown selects the name.
Escape closes the list keeping the text, and with the list closed puts back
the last chosen Account's name, or empties the field. Typed text settles when
the field loses focus and when the form is submitted: empty or only spaces,
it is Any account; an Account's exact name, ignoring case, is that Account
even when other names contain it; otherwise text Typed match finds in exactly
one name is that Account. A settled Account fills the field with its full
name. Any other text stays as typed, and the browser refuses the search,
focusing the field and showing `Choose an account from the list, or clear the
field to search every account.`, with no inline error.

### Entry form dividers

In both Entry form modes a 2px rule in the Side's
colour sits above each Side: above its row, padded 12px above and below, in
Two-line mode, above its block
in Multi-line mode. In Multi-line mode the lines of one Side have no rule
between them, and a dashed `border` hairline sits above the Side's total,
below its `+ Add … account`; from `wide` up, where that button is not shown,
a Side with no line draws no dashed rule above its total. A 3px double rule
in `text` sits above the Difference row.

### Amount field

In both Entry form modes no visible label and no
placeholder: its accessible name is `Amount`.

The field takes an Amount expression where it takes a plain number, and keeps
the numeric keypad; nothing visible mentions it. The expression stays as typed
while it is edited. Leaving the field replaces a valid one with its amount in
digits, ungrouped, and leaves an invalid one, or one that comes to 0 or less,
as typed with no message. Enter on a valid expression does the same without
submitting, keeps focus, and announces the amount through a visually hidden
status; Enter on anything else submits, and a held Enter acts once. A submit
calculates every valid expression before the form is checked. A space inside a
number or between two numbers makes an expression invalid. In the entry form
and Edit entry, text that is then neither blank nor plain digits an amount can
hold is refused with the browser's validation message `Enter a whole number
above 0.`, a blank required amount keeping the browser's own. A plain `0` is
not refused in the field: it is sent, and the form's refusal answers it. The
frequent entry dialog refuses an amount it does not take in its own words.

In the entry form, Edit entry and the frequent entry dialog, while the field's
text is not the empty string, focused or not, a bare close icon named `Clear
amount` sits inside the field at its right end, as tall as the field, 32px wide
below `wide` and 24px from `wide` up, in `border-control` and `text` under the
pointer. The field reserves that width while the button is not shown, so the
digits never move. Pressing it empties that amount alone and focuses the field,
without first calculating an Amount expression, and empties the announced
amount; what follows from the text follows as when it is deleted by hand. It is
out of the Tab order, and while the form saves it is disabled at 50% opacity.
The Budget plan has no such button.

### Multi-line line

Each Side's block is headed once by the Side, in
`label` and the Side's colour, and its lines name no Side. Two columns at all
widths, about 6:4, the Account's the wider: the left holds the Account name,
semibold, led by its Tile and followed by the line's Balance direction as an
Entry line's and then the Remove button; the right holds the amount field alone.
In either Entry form mode a chosen Account is named by its Side and the
message an Entry line is named by, as `Debit Mortgage, Liabilities, Decrease`,
so the direction changes with the Side.

### Line not active on the day

In either Entry form mode an Account not
active on the Entry's day stays in the form, and below its Account name
`Not active on this day` in `body-dense` and `warning`, with a Help tip whose
`Settings` links there. In Multi-line mode the line keeps its amount and
counts in neither Side's total nor the Difference; in Two-line mode the
Account keeps its slot, the mark aligned with its name. Choosing a day on
which the Account is active clears the mark. While one is shown, the submit
posts or saves nothing: the refusal below the submit, in place of any earlier
one, names the first such Account, debits first, and every input is kept.
Each refusal opens with `The entry was not added.` in the entry form, or
`The entry was not saved.` in Edit entry. The two modes differ only in the
way out they name, since Two-line mode has no line to remove:

| Mode            | Help tip | Refusal, after its opening |
| --------------- | -------- | -------------------------- |
| Multi-line mode | `<Account> can be used only within its active period. Change the day, remove the line, or change the period in Settings.` | `<Side> <Account> is not active on this day. Remove that line, or choose a day on which its account is active.` |
| Two-line mode   | `<Account> can be used only within its active period. Change the day, choose another account, or change the period in Settings.` | `<Account> is not active on this day. Choose another account, or choose a day on which it is active.` |

Removing that line, choosing another Account or any change of day clears the
refusal, and only a submit shows it again. The mark is the form's one message
about it, in an edited Entry too.

### Needs Multi-line mode

In Two-line mode, choosing a Title whose last
Entry has more than one line on a Side while the lines are empty fills
nothing, and under the Description field `Needs Multi-line mode` in `body-dense`
and `warning`, with a Help tip: `The last entry with the description <Title> has more than
one line on a side, so nothing was filled in. Choose a debit and a credit
account to write this entry yourself, or change the Entry form mode in
Settings to fill every line.`, its `Settings` linking there. Typing in the
Description field or choosing another Title clears it.

Choosing a frequent entry that has more than one line on a Side shows the same mark, with
`The frequent entry <Title> has more than one line on a side, so nothing was filled in.
Change the Entry form mode in Settings to fill every line.` Typing in the Description
field or choosing any Title clears it, so two marks never show together.

### Multi-line totals

At every width each Side ends with its own total,
`Debit total` or `Credit total` in `body-dense` and `text-muted`, its amount
in `figure` on the line grid, right-aligned with the lines' amounts, reserving
the width of their `Clear amount`. The totals, the Difference and
`Fill difference` count a valid Amount expression at its calculated amount
while it is typed, and leave an incomplete or invalid one out. Below both Sides the Difference row
holds `Difference`, in `label` and `text-muted`, its amount in `figure` and
right after it the secondary button `Fill difference`, on the left, and
`Add entry` on the right, with a refusal below them. `Fill difference` is
shown at every width and unavailable, through `aria-disabled`, unless there is
a Difference fill, so it keeps focus after a fill, and a fill moves focus
nowhere. Submitting the entry form or Edit entry fills first and posts the
filled amount in one action, after any Amount expression is calculated. It fills nothing when a line's Account is not
active on the day or another field fails the browser's checks, which the
amount a fill would complete never does; the Entry template dialog never
fills on submit. The amount is in `warning` and medium while it is not 0, and in
`text`, plain and with no word beside it, at 0. When the amounts add up to more
than an amount can hold, the `danger` message takes the Difference's place,
`Fill difference` after it, and neither Side shows a total.

### Remove button

A Row icon button holding the trash icon, named `Remove`, on each Multi-line
line, right after the Account name and its Balance direction, not aligned to a
column. A long name wraps and leaves it whole. It removes the line at once, with
no confirmation. It is out of the Tab order, except on a line whose Account is
not active on the Entry's day, where the not-active mark sits below the whole of
it. While the form saves it is disabled at 50% opacity.

### Help tip

A bare question-mark icon, 24px square, in `text-muted` and
`text` under the pointer, right after its message. Its panel opens just
below the message's row, aligned with its start, 256px wide. When the button
ends past the panel's end, the panel ends where the button does instead, so it
always reaches under the button. Only the button opens it by hovering, and one
opened that way stays open while the pointer is over the message's row or the
panel, with no gap between the two, so the pointer can reach what the panel
holds by any straight path. It keeps a
24px gutter from each edge of the screen, scrollbar excluded: never wider
than the screen less 48px, and a panel that would run past the right gutter
shifts left by as much, never past the left one. It is a `surface` panel with a `border` edge, the
`control` radius and the `lift` shadow, its text `body-dense` in `text`.
Opening it announces its explanation alone. A list that follows the
explanation, such as the Unbudgeted months, sits in the same panel and is not
announced, however short; nothing announces that it follows. It is the next
Tab stop, named by the message.
Escape closes every open Help tip wherever focus is, never the dialog
around it, and returns focus to the button only when focus was inside the
tip. A Help tip under a dialog that another dialog has opened over it, such as
`Discard unsaved changes?`, is left as it is by Escape, by a press and by the pointer
moving inside that upper dialog, so that answering the question finds the tip
as it was.

### Icon button

A secondary button holding a stroke icon in place of text,
with an accessible name: square and 36px, as tall as the Input beside it, as
`Choose a period` is. It is at 50% opacity while unavailable.

### Row icon button

A bare icon button for an action on the row it sits in: a stroke icon in
`text-muted`, `text` under the pointer, with no fill and no border, with an
accessible name in place of text. It is 32px square below `wide` and 28px from
`wide` up, and it does not make the row taller than its text.

### Danger icon button

A bare icon button for an action that takes
something away, kept off the confirmation it opens: a stroke icon in
`danger`, no border, and no fill but a `danger` tint at 10% under the
pointer, with an accessible name in place of text. It is sized as a Row icon
button is, 32px square below `wide` and 28px from `wide` up. It is a
Connection's `Revoke <client name>`, an unlink icon, in the Connections
section.

### Entries list

The same in Entries and in Entry
search, selecting included, and in the Landing page's Entries preview. No panel
encloses the Entries, and the list shows no `Entries` heading, which is visually
hidden, not removed, so the region is still named `Entries`. Each Entry is a
compact card on the `ground`, as `PANEL_SHELL` draws it: a `surface` fill, a
`border` edge, the `panel` radius and the `lift` shadow, 6px from the next card.
The edge is 1px wide, from one `--entry-edge` that the list's width is also
measured by.
A card is padded 12px above, the first's included, and 16px below, but 24px
below when it can expand and the list is under 40rem, and 8px at the sides,
16px from `wide` up, so the content keeps the width a panel's padding gave it.
Under the pointer a card is tinted `surface-hover`, and a selected one keeps its
`surface-selected` tint and its 4px `accent` edge, which follows the card's
`panel` radius at its two left corners. The card does not hide its overflow, so no focus ring is
cut, and the chevron ends at the card's bottom edge, its border included. The
empty message keeps a panel of its own. The list lays itself out by its own width, not the window's, measured inside a card's border and side padding:
the `list` container width, 40rem of the list, decides how an Entry's top and
its lines are laid out, and no viewport breakpoint does. Above
its lines an Entry shows the date in `date` and `text-muted`, the Title, when
it has one, semibold in `text`, the memo Regular in `text-muted`, the Entry's
total in `figure`, medium, and the row actions. From 40rem these are one row:
the date, then the Title and memo filling the space and wrapping together,
then the total, then the actions; the date, the total and the actions keep
their place on the first line while the text grows downward between them.
Below 40rem they take three rows: the date with the actions at the right; the
Title with the total at the right, or the total alone at the right when there
is no Title; and the memo across the full width, a row that is absent when
there is no memo. Below them an Entry's lines are laid out detailed or
compact. From 40rem every Entry is detailed and the two Sides are two equal
columns, Debit and Credit, Credit's behind a `border` hairline, each over a
1.5px rule in the Side's colour with its lines directly under it, and the Side
names are visually hidden and take no height, since position and colour tell
the Sides apart. Below 40rem a detailed Entry, one expanded, stacks the Sides,
full width, Credit 8px below Debit with no hairline, so an Account name never
shares a narrow column with an amount, and there each Side is headed by the
Side in `label` and the Side's colour over its 1.5px rule, because stacked
Sides have no left or right to tell them apart.
Below 40rem every Entry starts compact: Debit and Credit side by side in two
equal columns, Debit left, each over its Side's 1.5px rule, Credit's behind a
`border` hairline and 8px in from it, and each line shows its Tile, name and
arrow but neither its amount nor the Side's name, both kept for assistive
technology only. An Entry with more than one line on a Side expands to the
detailed layout and collapses back, by its chevron alone: a click or tap anywhere else
on the Entry, outside its links and buttons, selects it (see Selection mode
below), and the Entry shows the pointer cursor. The chevron, a button holding a 16px chevron in
`text-muted`, `text` under the pointer, is 24px tall and 44px wide, centred in
the Entry's bottom padding, which below 40rem is 24px for an Entry that
expands, so it adds no height beyond that and overlaps no link; an Entry that
does not expand keeps 16px. It points down while collapsed and up while
expanded; it carries `aria-expanded` and is named for the action and the
Entry, by its date and its Title, or its memo when it has none, as
`Expand 2026-09-25 Payroll`, and it is the one keyboard stop. An Entry of one
line per Side has no chevron and does not expand, and from 40rem nothing is
compact and there is no chevron.
Several Entries may be expanded at once. The state lives in the page for its
lifetime alone: a width change keeps it, and a reload, a revisit or a new
Entry search starts every Entry compact. The change moves, as a view
transition over the Entry expansion's timing, both ways: each line glides
to its new place, the Side names and the line amounts fade in or out, and
the Entries below slide rather than jump, every snapshot anchored at its top
left and never stretched. Elements are named for the transition only
while it runs, and only those on screen: the Entry, its lines and the
Entries on screen below it, so the cost of the change depends on the
screen and not on the length of the list, and nothing in the list is named
at rest. Under `prefers-reduced-motion: reduce`, or where the browser has
no view transitions, or when a transition has not started within 300ms, the
change is instant. Lines are set in
`body-dense`. A detailed line is one row, the Account name on the left and its amount on the right in `figure` and the
Side's colour, never wrapped or shrunk. The name is led by its
Account type's Tile and followed by the line's Balance direction, the 14px
arrow, up for `Increase` and down for `Decrease`, in `text-muted`, 6px apart,
with no word, no Side colour and no red or green; tile and arrow sit level
with the name's first line when it wraps. The arrow is hidden from assistive
technology, and the line is named by one message joining the Account's name,
its type's name and the direction, as `Mortgage, Liabilities, Decrease`.
On the Entry log and in Entry search each line's Tile, name and arrow are one
link to the Entry search for that Account, set as the report tables' Account
links are and named by that same message; the landing previews show plain names.
The link drops the Title and memo of a search that had them. In Entry search its
range is the one the results were answered for, an absent end left absent, so a
search with neither end gives a link with no range; in the Entry log it is the
Default search range. Until the browser's day is known, the Entry log shows the
names as plain text that looks the same. Tab
reaches the Entry's Select checkbox, `Entry actions`, the Debit links, the Credit
links, then the chevron; while selecting, the checkbox, and below 40rem the chevron of an Entry that
expands, alone.
There is no shared header row: the first Entry's Side names are
the table's `Debit` and `Credit` column headers, visually hidden from 40rem and
while it is compact, and every later Entry's are hidden from assistive technology.

#### Selection mode

On the Entry log and in Entry search a click or tap on an Entry outside its links and buttons
starts selecting, with that Entry selected, and it shows the pointer cursor.
Each Entry holds a Select checkbox named `Select 2026-09-25 Payroll`, by its
date and its Title, or its memo when it has none. It is visually hidden at rest
and drawn at the Entry's left, 16px square, while it has focus, so a keyboard
User starts and keeps selecting with Space. While anything is selected, a click,
a tap or Space toggles an Entry; a selected Entry is tinted `surface-selected`,
`surface-selected-hover` under the pointer, with a 4px `accent` edge at its left, and its checkbox
tells assistive technology it is checked. An Entry that expands still expands by
its chevron. `Entry actions` and the Account links are not offered, and the Account
names show as plain text.

Holding Shift while clicking an Entry outside its links and buttons, or while
pressing Space on its Select checkbox, takes every loaded Entry from the range's
start to that one, both included, above or below, in the order shown. After a
plain click or Space the start is the Entry it last selected or deselected, and
the range does as that click or Space did: after one that selected an Entry it
selects the range, adding to the selection, and after one that deselected an
Entry it deselects the range, an Entry within it that was not selected staying
so. Entries outside the range keep their state. The next range starts at the
Entry activated with Shift and does the same, until a plain click or Space
decides anew. A range that leaves nothing selected ends selection mode.
Select all leaves the start and what the range does alone.

Shift selects the activated Entry alone, and the next range starts there and
selects, when the start is dropped:

- nothing is selected, after Clear, Escape, a delete, or a click or range that
  emptied the selection;
- a start that selected leaves the selection or the list;
- a start that deselected leaves the list.

Shift+click leaves no text highlighted.

The sheet, named `Selection`, floats at the foot of the page, 12px in from the
edges below `wide` and 24px from the right and the foot, 22rem wide, from
`wide`. It is a `ground-dark` panel with the `panel` radius and the `lift`
shadow, over a clearance measured from the sheet's top to the foot of the
viewport, so it follows the sheet when the Accounts list opens and the last
Entry is never covered. It shows `<n> selected` at the left and the Selection total at the right in `body-sm`, then an
`<n> accounts` disclosure that lists each Account a selected Entry line names, in Chart of accounts order, as its
Account type's Tile, its name and its net, then `Select all <n>` and
`Clear` as Quiet buttons on dark, with the `focus-on-dark` ring, and at the
right of that row a group named `Actions` behind a 1px `ground-dark-raised`
divider, holding `Edit <n> selected entries`, a pencil as a 36px Icon button on
dark, then, 4px to its right, `Delete <n> selected entries` as a Danger icon
button on dark. The pencil opens the `Edit entries dialog`, for one selected
Entry as for many, and after a save that changed Entries the selection is
cleared, a status region announces `<n> entries changed.` and focus moves as
after a delete. `Delete <n> selected entries`
opens the confirmation dialog `Delete <n> entries?`, whose thing is the
Selection total. After a delete, a status region announces the outcome, and
the sheet shows the same text when the delete was refused or failed. Focus
moves to the page's `h1`, `Entries` or `Entry search`, each of which takes `tabIndex` -1 only while focus is moved to it, when the sheet goes
with a successful delete or one that refused every selected Entry; the status
region announces and does not take focus. When the total cannot be computed, the sheet shows
`Selection total cannot be shown` in its place and without the disclosure, giving no reason. A status region
announces the count and the Selection total as they change, or the count and that the total cannot be shown. Clear, Escape and deselecting the last Entry clear the selection,
and the sheet goes with it. The selection is the loaded Entries' ids: loading
another page keeps it, an Entry that is gone after a reread leaves it, and
leaving or reloading the page clears it.

### Entry log control

Below the last Entry of the Entries list, a secondary
button reading `Show more`, on the `ground` 16px under the last card. It loads the next Log page by
itself when it scrolls into view, and by touch, pointer or keyboard when
activated. While loading it is disabled and reads `Loading more entries...`.
After a failure it reads `Try again` and loads the same Log page again, and the
failure is said below it in the Section error's way: `body-sm` in `danger`. A
`role="status"` line, visually hidden except for the failure, announces
loading, loaded and failed politely. At the end of the log the button is
removed and nothing replaces it. At the Log limit the button is replaced by a
message in `body-sm`, on the `ground` 16px under the last card, that names the limit and carries a
link to Entry search in the `link` style; the status line announces that the
limit is reached. After a post, edit or delete the list keeps every Log page
it has loaded and rereads them in place. While it does, the button, where more
Entries remain, is disabled and reads `Loading more entries...`; on a list at
its end or its limit it is absent, also once `Try again` is pressed there. The
status line announces the reread either way. A reread that brings the list to
the Log limit announces that the limit is reached; one of a list already at it
announces only the reread. When every Entry shown is gone, loading the first
Log page of those remaining is announced as loaded. No Log page loads during a
reread, unless every Entry it has loaded is gone and more remain: it then
loads the first Log page of those remaining, and shows it in one update, the
deleted Entries staying until then. When the reread, or that load, fails, the
Entries already shown stay, the failure is said below the button as after a
failed load, the button reads `Try again` and repeats the reread, and the
status line announces the failure. When the server cannot render the list
again, the list rereads in the same way, and shows nothing of the failure when
the reread succeeds; the Section error takes its place only when it was showing
no Entry.

### Income statement tables

Below the `Statement period` form: `Expenses`,
`Revenue` and `Totals`, each table a panel of its own, the panels 16px
apart. At every width the reading and focus order is that order. Below `split`
they stack in one column in it. From `split` up
they sit in two equal columns, `Expenses` on the left and `Revenue` on the
right, their tops level, and `Totals` sits directly below whichever of the
two has fewer rows, in its column, or below `Revenue` when the counts are
equal. A section's rows are counted, not measured: each Account row, Account
group row and grouped Account row, and its total. The server decides from
those counts, so nothing moves after the page loads; the grid has rows
`auto 1fr`, the longer section spans both and the shorter one and `Totals`
take one each. `Revenue` and `Expenses` open with their type's Band, drawn
as the Accounts section's and carrying no Balance direction, 8px above the
rows, and each table is named by its type; `Totals` mixes types, so its
caption is the panel's title, `PANEL_TITLE`, on the left above the rows. In `body-sm`, each row holds
a name on the left, Regular in `text`, and one amount on the right in
`figure`, never wrapped; a long name wraps anywhere, so the row stays within
the screen at 390px. A `border` hairline parts each row from the one above. A
total row -- `Total revenue`, `Total expenses`, and `Net income` in `Totals` --
is semibold above a 2px `border` rule. A negative amount keeps its minus sign
and its colour.
Each Account row, Account group row and grouped Account row of `Revenue`,
`Expenses`, `Assets` and `Liabilities` carries a second figure after the
amount, its Share: right-aligned in a cell only as wide as its table's widest
Share, 8px after the amount, in `figure-sm` and `text-muted`, never wrapped,
at every width; tables side by side may differ in Share width.
It reads with one decimal and a percent sign, and an em dash while its type's
total is 0. A total row and the `Totals` panel carry none. Each section table
also has a visually hidden header row naming the name, the amount and the
Share of that type's total, for assistive technology alone.
Below the total row of `Expenses` and of `Revenue` stand two rows, always
shown, the fixed total and then the variable total: `Fixed expenses` and
`Variable expenses`, `Fixed revenue` and `Variable revenue`. Their names are
indented 16px and Regular, each has its amount and its Share of the total above
it, set as an Account row's are, and a hairline parts it from the row above.
They have no bar and no part in the section's bar scale. The fixed row has the
anchor icon after its name, as a fixed Account's row has ("Accounts
section"), without the hidden text, since its name says it. A fixed Account's
row carries the icon and the text, outside its link. `Assets` and `Liabilities`
have neither the rows nor the icon.
Each Account row, Account group row, grouped Account row and `Totals` row has a
bar for its amount: a plain fill with no track, mark, figure or motion, and
hidden from assistive technology with its cell and column. An expense bar is
`bar-expense`, a revenue bar `bar-revenue`, an asset bar `bar-asset`, a
liability bar `bar-liability`, and the bar of `Net income` or `Net worth`
`bar-net`; a row of `Totals` takes its type's. A bar's length is its amount
over its section's scale, the largest amount among the section's Account rows
and Account group rows, the Accounts of a collapsed group included and the
section's total left out; `Totals` has a scale of its own, the largest of its
three amounts. An amount of 0 or less has no bar, and no bar has a minimum
length. A section's total row has none. From `wide` up, in a table at least
320px wide, a row is one line: the name, at most 166px or 40% of the table,
wider than the Budget page's so that the names of the initial Accounts stand on
one line in a 1280px window, a 24px bar filling what is left, the amount and
the Share. Otherwise the name, amount and Share are one line over an 8px bar as
wide as the row. A row without a bar is as tall as one with a bar, and the
columns are sized with the collapsed rows counted, so collapsing a group
changes no bar's length. The Skeleton has no bars.
An Account's name is a link to its Entry search, set as the name is, Regular
in `text`, with no underline or accent at rest or under the pointer, only the
pointing-hand cursor under it, and the `focus` ring on keyboard focus.
An Account group's row holds its name in semibold and its subtotal in
medium, weight 500 (`font-medium`), whether expanded or collapsed, and its
Accounts follow it, their names indented 16px; their hairlines and amounts
are an Account row's. The group's name is one button as wide as its cell,
named by the name alone, followed by a 16px chevron in `text-muted`, hidden
from assistive technology, pointing down while the group is expanded and
right while it is collapsed, with no motion. Pressing it hides or shows the
group's Accounts; the group's row and subtotal stay. An Account outside any
group has no button.

### Income statement trend chart and table

The `Trend range` form also holds the unit control, a Segmented control
labelled `Unit` with `Month`, `Quarter` and `Year` in equal segments, no drawing
and no description, after the date fields and before `Show`, on a row of its own
below `wide`. Choosing a unit submits the form at once, keeping the Applied
preset; with nothing typed in either month field it shows the default months in
that unit, and a month typed in part is refused as on `Show`.
Where choosing a unit shows the form again, the focus stays on the chosen unit.
Below the form stand two panels, each spanning the page, at every width: the
chart with its legend in the first, and a visible table in the second, 16px
below it, so the two read apart. The chart is a Line chart's frame,
grid, zero line, axes and tooltip with grouped bars: in every period a
`bar-revenue-soft` bar on the left and a `bar-expense-soft` bar on the right,
touching, with no rounding, and over them Net income as an `accent-text` 3px line with a
dot on every period. Negative revenue, expense or Net income goes below the
zero line, which is always drawn; a period with nothing recorded keeps its
place with no bars and Net income at 0. The bars are soft so that the line stands out: it
reads 3.13:1 on a revenue bar and 2.69:1 on an expense bar. The bars themselves
read 1.70:1 and 1.97:1 on `white`. Bars below 3:1 on `white`,
and the line at 2.69:1 on an expense bar, are accepted here, and here alone:
the owner chose these bars for the line's sake, and the table holds every
value. The legend names `Total revenue`,
`Total expenses` and `Net income`, each beside its swatch, a 10px square for a
bar and a stroke for the line, as each row of the tooltip does. Its buttons
are the Line chart's legend: each toggles its series, which the y axis then
refits to, and with none shown the axis keeps the last fit. The choice is kept
in the chart's own Chart view, all three shown by default, and the table keeps
every amount whatever is hidden. The table is the chart's text alternative,
named by the page's title to assistive technology. Its first column is named by the unit, then
`Total revenue`, `Total expenses` and `Net income`: the column names in
semibold `body-sm`, the amounts' names and the amounts right-aligned. The
first row is the range's `Total`, semibold above a 2px `border` rule and with
no link, then one row per period, oldest first, parted by `border` hairlines. A
period's name is a Link to the Income statement from the first day of its first
counted month to the last day of its last. An
amount is `figure-sm` below `wide` and `figure` from `wide` up, and wraps only
when the screen is too narrow for it, so the table stays within 390px. A
negative amount keeps its minus sign and is `danger`. A range with no revenue
or expense shows a `text-muted` message in place of the panels. The Skeleton is
the same two panels: a block of the chart's height and the legend in the first,
and in the second the table's header and three rows. The legend and the header
each take their height from their own text with blocks drawn over them, so
nothing moves when the report arrives.

A quarter or year the range cuts is named with the months it counted, such as
`Q1 2026 (Feb to Mar)` or `Q3 2026 (Jul)`, in the table and the tooltip. The axis
shortens every period to digits, such as `26.Q1 (02–03)` or `2026 (02–03)`.
When the axis thins its marks it keeps the first and the last period's. A period
in progress has no mark.

### Assets and liabilities tables

Use the Income statement tables' styling,
bars and placement rule for `Totals`; `Assets` and `Liabilities` open with their
types' Bands as `Revenue` and `Expenses` do. Below `split`, stack `Assets`, `Liabilities`
and `Totals` in that order. From `split` up, put `Assets` on the left and
`Liabilities` on the right; equal row counts place `Totals` below `Liabilities`.

`Assets` and `Liabilities`, unlike the Income statement, each scale their bars
to the smaller balances when a few are far larger. Over the amounts above 0 of
the section's Account rows and Account group rows, the Accounts of a collapsed
group included and the total left out, taken from the largest, a gap is where
an amount is at least 5 times the next. A gap counts when fewer Accounts with an
amount above 0 stand above it than below it; Account groups are not counted.
The amount below the highest such gap is the section's scale, so that as few
bars as possible are broken, and with no such gap the scale is the largest
amount and the bars are drawn as above. An amount
above the scale has a Scale break. In a section with one, 24px at the end of
the bar's column is reserved at every width: an unbroken bar is its amount over
the scale of the column less those 24px, and a broken bar fills the column, with
one gap between two parallel wavy edges inside the 24px, then a short tail with
a straight end. The panel shows through the gap, on the 24px and the 8px bar
alike. Under the total row of such a section a line in `body-sm` and
`text-muted`, hidden from assistive technology as the bars are, says that bars
with a wave are cut short and not to scale, whether or not a collapsed group
hides the broken bar. `Totals` has no Scale break.

### Budget page

Below the heading, a `Budget period` panel holds `From month`, `To month`, the
Date presets button and `Show`, as the Assets and liabilities trend's range
form does, with the Period step buttons `Previous period` and `Next period`
after its title. The period is one of whole calendar months, at most 600, and a
visit that names none shows the month of the browser's day. The Budget plan has
neither the form nor the buttons. Under the panel, while the period shown is a
single month and only then, `Plan budget`, a primary button at the right, opens
that month's plan; over several months there is no such button. When the
period shown includes an Unbudgeted month, one line under the panel names those
months, consecutive ones joined into a range: `Months without a budget:
Jan–Mar 2026, May 2026`. English names the year in every range; Korean and Japanese name a
year only where it differs from the year named last. Past three ranges the line
holds the first three and the number of months, not ranges, left out: `Months
without a budget: Jan 2026, Mar 2026, May 2026 and 4 more months`. The line is in
`body-dense` and `warning` with a Help tip saying that for months without a budget
actuals are included in the totals and the budget is treated as zero, with no box,
no icon of its own, no live region and no link.
When the line is shortened, the Help tip lists every range after the
explanation, one to a row and written as in the line, in a list at most 160px
tall that scrolls, takes keyboard focus and is named by the line.
Over a single month it stands at the left of the row holding `Plan budget`,
above the button where the two do not fit side by side. With no Unbudgeted
month nothing is drawn and no space is kept. Then come
three panels in one column, 16px apart: `Summary` (`Total revenue`,
`Total expenses`, `Net income`), `Expenses` and `Revenue`, the last two opening
with their type's Band. Below `Total revenue` in `Summary` stand `Fixed revenue`
and `Variable revenue`, and below `Total expenses` stand `Fixed expenses` and
`Variable expenses`, always shown, their names indented 16px and Regular. Each
has its Budget, actual, bar, difference and percentage as the other rows do, its
bar in its type's colours and on the `Summary`'s one scale. `Net income` is not
split. The fixed row has the anchor icon after its name, without the hidden text,
since its name says it. A fixed Account's row in `Expenses` and `Revenue`
carries the icon and the text, outside its link. No section has a total row. Each row holds a name, a
Budget, a bar with the actual, a difference and a percentage, the figures in
`figure-sm`, the percentage in `figure`, never wrapped. The column headings `Budget`, `Actual`,
`Difference` and `Percentage` are visually hidden, for assistive technology.
The difference has no sign, and the percentage is whole, an em dash while the
Budget is 0 or less, or when the percentage is too large to be held exactly. An
Account's name is a link to its Entry search for the period's days, and an Account
group's name is the Income statement's collapsing button.

From `wide` up a row is one line: the name, the Budget, the bar filling what is
left, and the difference in small figures, in `text-muted`, above the percentage.
The three panels share these columns, so every bar's column starts and ends at
one position and every Budget ends at one right edge. The Budget, the
difference and the percentage are each at least as wide as the longest of its
own figures over every row of the three panels, collapsed rows included, the
difference and the percentage measured in semibold whether or not a row is past
its Budget. So neither a past row nor collapsing a group moves a column; the
widths follow the period shown. Where room runs short the names narrow by the
same amount in each. These widths, and the bar column's below, are reserved
from `wide` up only. Below `wide` a row is two lines: the name, difference and
percentage, over a bar as wide as the row, so it stays within the screen at
390px.

A sum's bar, an Account group's or a `Summary` row's, is 24px tall, and an
Account's bar 16px, in an Account group or not, at every width: a thick bar is a
sum, a thin one an Account. From `wide` up a row keeps its height and an
Account's bar stands in its vertical middle; below `wide` an Account's row is
8px shorter. A bar is a track as long as the Budget and the actual over it, in
`bar-expense`, `bar-revenue` or `bar-net`, the part past the Budget in the
matching `-over` shade. The track is a tint of the bar's kind,
`bar-expense-track`, `bar-revenue-track` or `bar-net-track`. A row is past its
Budget when the actual is greater than it, for revenue and Net income as for
expense, and then its difference takes the bar's colour and its percentage, or
its em dash, stands in `surface` on a rounded box filled with that colour, both
semibold. The box reaches 4px past the figure on each side and moves nothing:
every percentage of a table keeps one right edge and a row keeps its height. An
actual of 0 or less draws no actual bar. A Net income planned at 0 or less draws
no bar and no track.

An Account group's row holds its figures in medium, weight 500 (`font-medium`),
those past its Budget semibold as on any row.

From `wide` up every bar of a section, group subtotals included, is drawn to
one scale, the largest Budget or actual in it, so the longest fills the column;
the `Summary` bars have a scale of their own. A 2px `bar-mark`, the Budget
mark, stands at the Budget's end and reaches 2px past the bar above and below,
so it is 28px tall on a sum's bar and 20px on an Account's. The actual is written inside
its bar's end, or beside the bar when it does not fit, and the Budget mark never
crosses it: when it would, the figure moves past the mark or before it, to the
column's start, or gives up its gap, and never leaves the column. It reads in
`text` over the track and `surface` over the filled part, so it may stand across
the bar's end. The bar's column is never narrower than the widest actual of the three panels, collapsed rows
included; only
a column too narrow to hold a figure clear of the mark lets the two meet. Until the column is measured, and without JavaScript, the
figure stands where that holds at whatever width the column turns out to have.

Below `wide` each row has a scale of its own, the larger of its Budget and
actual, so the bar fills the row, and no mark is drawn. The actual stands at
the bar's left and the Budget at its right, each in `text` over the track and
`surface` over the filled part, changing where the edge passes under it.

The plan, at an address of its own, has `Fill from last month`, `Cancel` and
`Save` at the right above
its `Summary`, which stays at the top of the viewport while the page scrolls,
below the Top bar while that is shown, and slides with the bar as it hides and
shows. `Expenses` and `Revenue` follow, stacked
below `split` and from `split` up in two equal columns, `Expenses` on the left
and `Revenue` on the right, their tops level. Every
Account group is open, each row a name, an Account's last month actual in
`figure-sm` and `text-muted`, and an amount field, right-aligned in
`figure`, empty for 0 with 0 as its placeholder. The field takes an Amount
expression, calculated on leaving the field, on Enter and on `Save` as
`Amount field` says, except that one that comes to 0 is accepted, and saved as
no Budget. An invalid one stays as typed and `Save` refuses it as it does other
text that is not an amount. The column headings `Last month`
and `Budget` are Regular in `text-muted`. An Account group's row holds its
subtotal, each section has a total row, and below it two rows, always shown,
the fixed total and then the variable total, named, indented and marked with
the anchor icon as the Income statement's are, each with its amount alone. The
subtotals, totals, fixed and variable totals and summary follow what is typed,
and the summary has no fixed or variable row. A fixed Account's row carries
the anchor icon and its hidden text after its name. Group rows, total rows and
the fixed and variable rows show no last month figure, since none has a
Budget: their cell in that column is empty. `Fill
from last month` is a secondary button that replaces every amount with last
month's Budget, saving nothing. In the first month the calendar allows there is
neither the button, the column of last month nor any visible column heading.
A fixed or variable total larger than an amount can be reads an em dash, as a
total does. A total larger than an amount can be reads an em dash,
and `danger` text beside the buttons says why and nothing is saved until the
amounts are lowered. `Save` reads `Saving...` and takes no press while it runs,
and the amounts are locked as the entry form's input is (see `Entry form grid`):
disabled at 50% opacity with their values shown, `Fill from last month` disabled
with them, and enabled again on a refusal, focus returning to what held it. A
refused or failed save says so in the same place and keeps what was typed. A
save refused for an Account that can no longer be planned says to clear its
amount and save again, and a signed-out User is told to sign in again.

### Line chart

Drawn with Recharts (ADR-0030) in a panel spanning the page,
at a fixed height: 320px below `wide`, 384px from `wide` up.
Monotone lines, each with a 3px dot on every point in its own colour; under
the pointer or keyboard the dot grows to 6.5px with a 3px `surface` outline,
popping in over 220ms, ease-out, and instantly under
`prefers-reduced-motion: reduce`. A horizontal `border` grid only, a dashed
`text-muted` zero line, and axes with no line or tick marks: the y axis in
compact amounts, `1.5K`, `10M`, fitted to the values and zero in even steps,
each the smallest of 1, 2, 2.5 or 5 times a power of ten that covers a
quarter of the span, zero always a tick, and never a single point; the x axis's month labels `YY.MM`, thinned to the width.
Both in `text-muted`, in the `label` step's size and weight in IBM Plex
Sans, without its capitals. The tooltip is a `surface` card with a `border` edge, `card` radius and
`shadow-lift`: the point's name in `date`, then one row per line with a
swatch of its stroke, its label in `body-dense` and its value in `figure`, a
negative one in `danger`. While the tooltip shows, a vertical
`border-control` line marks its point. Below the chart, centred and wrapping,
a legend holds one plain button per line, with no border or fill: a swatch
of its stroke and its label in `body-dense` and `text`. The button toggles
its line and states it with `aria-pressed`; a hidden line's button is
`text-muted` at 50% opacity, its swatch in `border-control`. The y axis fits
the lines shown, and with none shown it keeps the last fit. Lines never differ by colour alone. A line standing
for one Account type takes that type's colour, and a line mixing types takes
a colour that is no type's. In the Assets and liabilities trend, Net worth is
`accent-text` 3px, total assets `type-asset` and total liabilities
`type-liability` dashed, both 2px.

### Account trend

On Entry search, a search that names an Account draws the Account trend: a
panel of its own spanning the page, between the search form and the results at
every width. Its heading, in `label` and `text-muted`, says what it draws:
`Daily balance` for an asset, liability or equity Account with neither a
Description nor a memo term, `Daily change` for one narrowed by either, and
`Daily revenue` or `Daily expenses` for a revenue or expense Account. The
chart's accessible name is the heading. Its chart is 200px high below
`wide` and 240px from `wide` up, with a Line chart's grid, zero line, axes and
tooltip.

A balance is a 2px step line in the Account type's colour, `type-asset`,
`type-liability` or `type-equity`, holding each day's value until the next,
with no dot on each day; the pointer or keyboard shows a Line chart's grown
dot, and a range of one day draws one 3px dot. A change or an amount is a bar
for each day of the range, `bar-asset`, `bar-liability`, `bar-equity`,
`bar-revenue` or `bar-expense` by the Account's type, with no rounding; a
negative day's bar goes below the zero line, and a day with nothing recorded
keeps its place at 0. There is one series, so no legend. The x axis labels days
as `YY.MM.DD`, thinned to the width, always keeping the first and the last. The
tooltip names the day and its exact `Balance`, `Change`, `Revenue` or
`Expenses`, a negative one in `danger`.

Below the chart, centred, stands the summary line. For a revenue or expense
Account it reads `Total revenue` or `Total expenses`, in `body-sm` and
`text-muted`, then the signed total of the range in `figure`, with no arrow and
no `Increase` or `Decrease`; a negative one keeps its minus sign and, as the
last balance does, its colour. For an asset, liability or equity Account it
reads `Net change`, in `body-sm` and `text-muted`, then a 14px arrow in `text-muted`, up for `Increase` and down for
`Decrease`, then the net change over the range in `figure`, with no sign. A
change of 0 has no arrow. Neither direction takes a colour of good or bad. The
arrow is hidden from assistive technology, which reads `Increase` or `Decrease`
in its place.
For a balance, `Balance` and the balance at the end of the last day follow, in
the same two steps; a negative one keeps its minus sign and its colour. The
net change of a balance is the last balance less the balance before the range.
The line wraps when the screen is too narrow for it.

The chart covers every day of the searched range, an empty From standing for
the first matching Entry's day and an empty To for the last. A range longer
than ten years, measured after that, has under the same heading a `danger`
message asking for a narrower one, in place of the chart and the summary line.

The heading is a button, its words followed by a 16px chevron in
`text-muted`, pointing right while collapsed and down while expanded, with no
motion, as an Account group's is. It states which of the two to assistive
technology. Pressing it hides or shows the chart and the summary line at once,
and the choice is kept in the chart's own Chart view, shared by every Account,
expanded by default. A collapsed panel holds its heading alone. Its figures are
not read; expanding it reads them, behind the Skeleton's chart and summary line
below the heading. Figures the page has already loaded for the search show at
once, with no Skeleton and no read, until an Entry changes. A failed read is
not kept: expanding the panel again reads again. Until the choice is read the
Skeleton is the heading alone, and it stays so for a collapsed panel, so what
stands below does not move as the section arrives. For an expanded one it then
takes the chart and summary line, which moves what stands below if that is
already shown.

A search with no matching Entry shows no panel, collapsed or not, even for a
balance carried from before the range. The panel loads on its own,
behind that Skeleton, and fails on its own
with a Section error named `Account trend`, also when the read after an Entry
changes fails, so no old figure stays beside the updated results. Where the amounts add up to more
than an amount can hold, a `danger` message stands in place of the chart and
the summary line, under the same heading, with no `Try again`.

### Entry row actions

At the end of each Entry's first row, after its
total, one `⋯` icon button, named `Entry actions` in the Language shown, holds
the Entry's actions. It is a Row icon button holding a stroke icon of three
dots. It sits there at every width, in
Entries and in Entry search, and is not offered on an Entry while any Entry is
selected in Entries. The landing page's Entries preview draws the same row.

Pressing it opens the Action menu, listing `Edit`, `Save as frequent entry` and `Delete`, named `Entry actions`,
6px under the button with its right edge on the button's. It is drawn above the
list outside any clipping, above the button instead when it would pass the
viewport's foot, and with its left edge on the button's when it would pass the
viewport's left edge, so it is never cut off. Focus starts on `Edit`. Pressing
the button or an item, or the Action menu's own padding, never selects the Entry.
`Edit` and `Delete` open the dialogs they always opened, and focus returns to
the button when either closes without the Entry going. Focus returns to it as well when
`Save as frequent entry` is cancelled, closed, or discarded.

`Save as frequent entry` opens the template dialog (see `Frequent entries`), titled
`Save as frequent entry`, filled with the Entry's Title, memo, lines and amounts and
with no Date field; a repeat chosen there takes the Entry's day as its first day. It never
holds a line back for its Account not being active today: an
Account the Entry names stays chosen, counts in the totals and saves, in both Entry form
modes, while the Accounts offered to choose from are those active today and the ones the
Entry names. It opens in Multi-line mode when the Entry has more than one line on
a Side and the User's Entry form mode is Two-line, and otherwise in the User's mode.
Everything can be changed before saving, an amount cleared included. An Entry with no
Title opens with the Title empty, and saving needs one. A Title already taken and the
limit of 50 are refused as they are when adding, with the input kept and the dialog
open. A successful save closes the dialog, announces it politely to a screen reader
in the Language shown, a second save from the same row included, returns focus to `Entry actions`, and adds the template to
the list on the entry form without a reload, last in `Frequent entries` or, when it repeats, in
its place by day in `Recurring entries`. The Entry is unchanged.

The Tab order of an Entry's first row is its Select checkbox, then `Entry
actions`, one stop where `Edit` and `Delete` were two; the items are reached
with the arrows, not Tab.

### Closing after a save

A dialog that saves, deletes or revokes something the page behind it shows
closes once the page shows the result, not when the action is answered. Until
then it stays as its own section describes it while the action runs, its button
reading `Saving...`, `Deleting...` or `Revoking...`. So a dialog opened next
opens on what was saved, and a deleted row is gone when its dialog is. For an
Entry in Entries or Entry search, the page shows the result once the list has
been read again, not when the page around it has.
When the action succeeded and the read that follows it failed, the dialog
closes, and the list or section says that it could not be read as it does for
any other failed read; only then can a dialog open on the earlier value. A
refused or failed action is no result, and is shown as each dialog says.
`Edit entry` is the exception to both: once its save has succeeded it locks, and
closed while the save still runs it can open on the earlier value ("Edit entry
dialog").

It holds for the Account dialog, the Edit entry and Edit entries dialogs, the
dialogs that add and edit a Frequent entry, and every Confirmation dialog that
deletes or revokes, except `Delete all your data`, which leaves the page. `Add
another` keeps its dialog open, and its confirmation appears by the same rule.

### Focus after a save or delete in Settings

When a dialog of the Accounts section or the Connections section closes on its
result, focus returns to the button that opened it. When that button has gone,
focus goes as follows, and never to the page's body.

- **An Account or Account group was deleted:** to `Delete` on the neighbouring
  row.
- **An edit moved an Account's row and it is still shown:** to `Edit` on that
  Account's row in its new place, scrolled into view when it is outside it.
- **An edit hid an Account's row**, as an end day does with `Show ended
  accounts` off: to `Edit` on the neighbouring row of the place the row had
  before the edit, even when the edit changed its group too.
- **An Account or Account group was added**, and the `+` that opened the dialog
  went with its Account group: to `+ Account` of that Account type's Band.
- **A Connection was revoked:** to `Add connection`, or to the empty state's
  primary button when it was the last one.
- **The read after the action failed**, whatever the dialog added, changed,
  deleted or revoked: to `Try again` in the Section error that stands in the
  section's place.

The neighbouring row is the next row below, in the order shown, or the nearest
row above when none is below. An Account's row and an Account group's heading
each count as a row, a row that is not shown does not, and a row that has gone
too is passed over for the next nearest. It is always of the same Account type:
when that type shows no row at all, focus goes to its Band's `+ Account`, after
deleting an Account group as well.

### Confirmation dialog

A modal dialog centred on the page over a
`ground-dark` scrim at 60%: a `surface` panel with a `border` edge, 400px
wide at most and as wide as the 16px page gutter allows below that, padded
16px below `wide` and 24px from `wide` up, its parts 16px apart. It holds its
title, an `h2` element in the `h2` step, then the thing it asks about between
`border` hairlines, then, when the action failed, the refusal in `danger`,
then its buttons at the end of the last row: the secondary `Cancel` and the
danger button after it. Focus starts on `Cancel`. `Delete <n> entries?`
is the exception to showing the refusal: it closes on every outcome, and the
outcome is reported in the Selection sheet instead.
Escape, `Cancel` or a click on the scrim closes it and changes nothing, and
focus returns to the button that opened it; while the action runs both
buttons are disabled and the dialog does not close. A picker, list or tip
open inside any dialog takes Escape to close itself, and the dialog closes
only on the next Escape. It is `Delete entry`,
opened by an Entry's `Delete`, whose thing is the Entry's date in `date` and
`text-muted`, its Title, when it has one, semibold in `text`, its memo
Regular in `text-muted`, and total in `figure`, as its row shows them.
It is also `Delete account` and `Delete group`, opened by a row's `Delete`
in the Accounts section, with the Account type in `text-muted` below the
title and the Account's or group's name, semibold, as the thing. `Delete
account` of a revenue or expense Account adds, under the name, a line in
`text-muted` saying that the Account's budgets are deleted with it.
It is also `Delete frequent entry`, opened by the `Delete` of a row's
menu in the list of Frequent entries, whose thing is the template's Title, semibold.
It is also `Revoke connection`, opened by a Connection's
`Revoke <client name>` in the
Connections section, whose thing is the MCP client's name, semibold, over
its redirect host in `text-muted`; its danger button is `Revoke`.
It is also `Delete all your data`, with no question mark, opened by the
Deletion section's `Delete data`, whose thing is the User's email,
semibold, over a line in `text-muted` saying that their Entries, Accounts,
Settings and Connections are deleted and that this cannot be undone; its
danger button is `Delete everything`. Confirming signs the browser out and
leaves it on `/`.
It is also `Add the same entry again?`, opened when `Add entry` in New entry
is given a Repeated Entry, whose thing is the saved Entry, drawn as
`Delete entry` draws one, over the message `An identical entry is already
saved as your most recent entry.`, with `Cancel` and `Add again`. In Korean
the title is `같은 거래를 다시 추가할까요?`, the message `가장 최근에 저장된 거래와
내용이 같습니다.` and the buttons `취소` and `다시 추가`; in Japanese
`同じ仕訳をもう一度追加しますか？`, `直近に保存された仕訳と同じ内容です。`,
`キャンセル` and `もう一度追加`. Once it is closed, focus returns to where it was
when the form was submitted, no button having opened it. It differs from the
others in two ways: `Add again` is the primary button, not the danger button,
since nothing is deleted; and a failed `Add again` closes the dialog and shows
the refusal in the form.

### Edit entry dialog

`Edit entry`, opened by an Entry's `Edit`, holds the
entry form filled with the Entry. Below `wide` it is a full-screen modal
dialog on the `ground`: a `surface` bar holds
its title and a close icon named `Close`, and the form scrolls below it. From
`wide` up it is centred over a `ground-dark` scrim at 60%, a `surface` panel
with a `border` edge, as wide as the page content -- its edges on the page's
56px side gutters, beside the Sidebar, never over it -- and at most as tall
as the viewport less 64px, with the same bar on top and the form scrolling inside
it, padded 24px, the form and the Account picker side by side as on Entries.
The form has no `New entry` heading, since the dialog's title names it, and
its submit is a primary button reading `Save`, and `Saving...` while it runs.
While it saves, and its submit reads `Saving...`, its input is locked as the
entry form's is, with its values shown; the `Settings` link and the Help tips
inside it keep working. A refusal shows in place, as the entry form's does,
the controls are enabled again with the input kept, and the dialog stays open.
Once the save has succeeded, and until the list has been read again, `Close` is
disabled and Escape and a click on the scrim do nothing, and `Discard` in a
`Discard unsaved changes?` already open closes that question alone.
Focus starts on the dialog. Below `wide` the Account sheet opens
above it. `Close`, Escape or a click on the scrim closes it at once when the
form holds what it opened with, and focus returns to the button that opened
it; when the form holds changes, or a date is half typed, they open `Discard unsaved
changes?` instead. The `Settings` link inside it, in the explanation of an
Account not active on the day, asks on the same rule before it is followed:
`Discard` goes to Settings and leaves the Entry unchanged, and `Keep editing`
returns to the edit.

### Edit entries dialog

`Edit <n> entries`, opened by the Selection sheet's `Edit <n> selected
entries`, changes the selected Entries together. Below `wide` it is a
full-screen modal dialog; from `wide` up it is centred over a `ground-dark`
scrim at 60%, a `surface` panel 32rem wide with a `border` edge and the `panel`
radius, at most as tall as the viewport less 64px. Its bar is the one of the
`Edit entry dialog`, its rows scroll between that and a foot behind a `border`
hairline.

Each change is a row, `Date`, `Description`, `Memo` then `Account`, divided by
`border` hairlines, and every row starts closed, at least 56px tall: the label,
then `Unchanged` over a one-line summary of the current values in `text-muted`
(`5 different descriptions`, the shared value, or that it is empty), and a
chevron. The `Account` row's summary is how many Accounts the selected Entries
name (`3 accounts`). The closed row is a button named `Change date`, `Change
description`, `Change memo` or `Replace an account`. Opened, it is tinted
`surface-selected` with a 4px `accent` edge, holds its label and a `Leave
unchanged` link named for the row, and offers two radios, in the `Description`
and `Memo` rows: `Set description` beside a text field, chosen at first, and
`Clear description` below; the memo's the same. Focus moves to the field,
typing in it chooses `Set`, and it is dimmed while `Clear` is chosen. An empty
field changes nothing. A text over its limit is refused in `danger` below its
field, and `Save` is disabled. The opened `Date` row holds the entry form's
Date input, with its calendar, in place of the radios. It starts empty with
focus in it, and the day stays as each Entry has it while the field holds no
day. A date typed in part is left out of the count, and with another change to
save, `Save` shows the field's `Enter a date as YYYYMMDD` and saves nothing.
Opening a row again after `Leave unchanged` starts it empty.

The opened `Account` row, whose link is named `Leave accounts unchanged`, holds
`Current account` over a radio group of chips, one for each Account the
selected Entries name, in the Chart's order: the Account's type tile, its name
and its number of Entries, the radio named like `Food, 3 entries`. The
transparent radio covers its chip and takes the pointer and touch, the chosen
chip is drawn as a chosen segment, and focus starts on the first chip. Chips
wrap and scroll within 160px. Below them `Replacement account` is Entry
search's Account combobox over every Account of the Chart, reading `Choose an
account` while empty. Its list opens above the field, over the dialog rather
than inside its scrolling rows, and below it when there is no room above. Where
neither side has room for the whole list it is made shorter and scrolls, and it
goes out of sight with its field; Escape with its list closed and nothing half
typed reaches the dialog. While either Account is missing, or both are the
same, Accounts are left alone. An Entry that had the replaced Account on both
Sides names the new one on both. Text that names no Account replaces nothing,
and `Save` with another change shows `Choose an account from the list, or clear
the field.` and saves nothing.

The foot holds `<n> of <m> entries will change` or `No entries will change`, in
a status region, and at its right `Cancel`, from `wide` up only, and the
primary `Save`, disabled while nothing would change. While it saves, `Save`
reads `Saving...`, the rows and buttons are disabled and the dialog does not
close. A failed save shows `Couldn't save your changes. Your input and
selection have been preserved. Please try again.` in `danger` above the foot,
in an alert. A save refused for particular Entries posts nothing and shows one
alert above the foot: `No entries were changed.`, then a group for each reason,
the reason on its own line followed by a bulleted list of its Entries, each by
the date and the Title it had, or its memo when it has none. The Entries
already deleted or changed elsewhere form the first group: `The following
entries have been removed from your selection because they had already been
deleted or modified:`. They leave the selection, and an earlier delete's
message is cleared from the sheet. Entries naming an Account not active on
their day form one group for each such Account, an Entry naming two standing in
both: `<account> is not active on the dates of the following entries:`, or,
when the edit changes the day, `<account> is not active on <day>. The following
entries cannot be updated:`. Entries where the replacement would put one
Account on both Sides, and that had neither it nor the replaced Account on
both, form the next group: `The account replacement would put the same account
on both sides of the following entries:`. Entries refused for any other reason
form the last group: `The following entries cannot be updated:`. The alert is a
Tab stop, so it scrolls from the keyboard within its 128px, and stays until the
next save. The dialog keeps its input, and its counts follow the selection.
When no selected Entry is left, the dialog closes, a status region announces
`No entries were changed. The following entries have been removed from your
selection because they had already been deleted or modified: <entries>`, the
sheet goes and focus moves to the page's `h1`. Closing with changes, by
`Close`, `Cancel`, Escape or the scrim, opens `Discard unsaved changes?`, one
Account of the two chosen being a change; without changes it closes at once.
Either way the selection is kept.

### Account dialog

`Add account`, `Edit account`, `Add group` and `Edit group` are drawn as a
confirmation dialog, opened from the Accounts section. Its first row holds the
title and, below it, the Account type in `text-muted`, with a close icon named
`Close` at the top right of the panel beside them; the form follows, then the
status line, then the last row: `Save`, a primary button reading `Saving...`
while it runs, at its end. It has no `Cancel`. Focus starts on Name. Opened
from an Account group's row, `Add account` has that group chosen in Group; the
group is part of what the form opened with, so it is no change, and it can be
changed or set to `No group`. The Band's `+ Account` opens it with `No group`.
For a revenue or expense Account, and no other Account or any group, a
checkbox in `body-sm` stands below Group, named `Fixed revenue` or
`Fixed expense`, followed by the anchor icon and a Help tip that says when to
choose it and that reports of past periods change too. It opens as the Account
is, unchecked in `Add account`, and changing it alone is a change. Description
is a one-line field drawn as Name is, the same height, frame, padding and text
position, and Enter in it saves the form as Enter in Name does. The status
line is one `status` region in `text-muted` holding one message at a time: the
refusal in `danger`, or the confirmation `<name> was added.`. In `Add account`
and `Add group` the last row starts with an `Add another` checkbox in
`body-sm`. It is unchecked whenever the dialog opens. It is not part of the
form, so toggling it alone is no change. `Save` with it checked keeps the
dialog open on the same Account type: Name and Description clear, an Account
keeps the Group, Active from, Active until and the fixed checkbox it was saved
with, focus returns to Name, and the confirmation replaces any refusal.
`Edit account` and `Edit group` have no `Add another`. `Close`, Escape or a
click on the scrim closes it at once when the form holds what it opened with,
and focus returns to the button that opened it; when the form holds changes,
they open `Discard unsaved changes?` instead. What it opened with is taken
again from the cleared form after each kept-open save. While it saves,
`Close`, `Add another` and `Save` are disabled and nothing closes it.

### Discard unsaved changes dialog

`Discard unsaved changes?` is a confirmation dialog over
`Edit entry`, `Edit <n> entries`, the `Add frequent entry`, `Save as frequent entry` or `Edit frequent entry` dialog or an Account dialog, whose thing is a message saying that
the input has not been saved and what continuing does to it, in `body-sm`.
`Keep editing` stands where `Cancel` does and takes focus first, and `Discard` is the danger button. `Keep editing`,
Escape or a click on its scrim closes it and returns to the edit with the
input kept, focus back where it was. `Discard` closes both dialogs, changes
nothing, and focus returns to the button that opened the edit, except once an
`Edit entry` save has succeeded, when it closes this question alone ("Edit entry
dialog").

Over the Entries page it is also the question asked before leaving with
unsaved input in the entry form: following a link or pressing `Sign out`. Its
message is the one for an unsaved new entry, below. `Discard`
closes it and goes on to where the User was going, or signs out. `Keep editing`,
Escape or a click on its scrim closes it, keeps every input, and returns focus
to the link or button that was pressed; when that was in the Sidebar drawer, the
drawer is closed and focus returns to the menu button. With no unsaved input it
is not shown. Choosing a frequent entry over input of the User's own asks it too, with the message
for a template filling the form. A changed `Add frequent entry`, `Save as frequent entry` or `Edit frequent entry` dialog counts as unsaved input in
the same way: leaving the page asks with a message of its own, `You have an unsaved
frequent entry. If you continue, it will be discarded.` for the new one and `Your
changes to this frequent entry have not been saved. If you continue, they will be
lost.` for the edit, and with unsaved input elsewhere on the page too, one message
names unsaved changes in general.

The Assistant asks it for a proposal neither posted nor replaced, on following
a link, pressing `Sign out`, the browser's back and forward buttons, and `New
conversation`: `If you continue, all unposted entry proposals will be
discarded.` With something else unsaved too, leaving the page asks the one that
names unsaved changes in general. The browser's own warning covers a reload and
a closed tab.

The Budget plan asks it too, over the page: `Cancel`, following a link, pressing
`Sign out`, and the browser's back and forward buttons or a jump through its
history, while an amount differs from the saved one, filled or typed. Its message is `Your changes to this budget plan have not
been saved. If you continue, they will be lost.` An amount put back asks
nothing, and nor does a saved plan. `Keep editing` returns focus to what was
pressed, and to what had it for the browser's own buttons, or to `Cancel` while
a save still locks that. The browser's own warning
covers a reload and a closed tab. A successful save that finishes while the
question is open goes on to where the User was going.

Following the `Settings` link inside `Edit entry` asks the same way when
leaving would lose input: the edit's changes, what the entry form behind it
holds, or both. The question is asked once, and its body is one complete
message for the case: `Your changes to this entry have not been saved. If you
continue, they will be lost.` for the edit, `You have an unsaved entry. Leaving
this page will discard it.` for the entry form, and `You have unsaved changes to
an existing entry and an unfinished new entry. Leaving this page will discard
both.` when both hold input. Each case has one message, written for its
Language and never assembled from the others. Closing `Edit entry` speaks of the
edit alone.

The Account dialogs ask with a message of their own for each case: `Your changes
to this account have not been saved. If you continue, they will be lost.` for
`Edit account`, `You have an unsaved account. If you continue, it will be
discarded.` for `Add account`, and the same for a group in `Edit group` and
`Add group`. The title reads `Discard unsaved changes?` in English,
`저장하지 않은 내용을 버릴까요?` in Korean and `保存していない内容を破棄しますか？`
in Japanese, and the buttons `Keep editing` and `Discard`, `계속 작성` and
`버리기`, `入力を続ける` and `破棄`, wording that suits new input and an edit alike.

The question asked on leaving can be open while a save runs: the form reads
`Adding...`, or `Edit entry` reads `Saving...`. A successful save settles it.
When no input would still be lost, the dialog closes and the User arrives where
they were going, or is signed out. When the other form still holds unsaved
input, the dialog stays and names only that. A refused save leaves the dialog
as it is, and `Keep editing` shows the refusal with the input kept. A save that
finishes after `Keep editing` was chosen does not navigate. The input of the
form being saved is locked meanwhile, so nothing can be typed that the save
does not hold: "Entry form grid" and "Edit entry dialog" describe the lock. The
question that `Edit entry`'s own `Close` asks is not settled by a save.

The dialog cannot see a reload or a closed tab, so the browser's own warning
covers them, with its own words, while the entry form, an open `Edit entry` or
`Edit <n> entries`, or an
open `Add frequent entry`, `Save as frequent entry` or `Edit frequent entry` dialog holds unsaved input, and while the Assistant holds a proposal not posted. It is not raised once the input is put back, the Entry is
added, or the edit is saved or discarded, nor between `Discard` in this dialog and the
leaving it chose, while the input stays as it was. Input changed after `Discard`, with
the User still on the page, is guarded again.

### Link

`accent-text`, underlined, and `accent-text-hover` under the
pointer, except an Account's name in the report tables, which "Income
statement tables" describes, and in the Entries list, which "Entries list"
sets the same way.

### Input

`surface` fill, `text`, a `border-control` edge, the `control`
radius, 36px tall, except the message fields of the Contact page and the
Assistant page, which the 8 rows of one and what is typed in the other set.
The Assistant page's field draws no edge or focus ring of its own: its composer
carries them ("Assistant page"). The spec's component properties have no border
colour, so the edge is stated here only. A select is drawn the same. A Day input is a
text Input, so it stands as tall as the text Input beside it: the entry
form's Date beside Description, and Entry search's From and To. Focused,
it shows a 3px `accent` halo at 25% around its edge, beside the focus ring.
Disabled, an Input is drawn at 50% opacity.

### Sidebar

Dark: a `ground-dark` ground and `text-on-dark` text, 232px
wide from `wide` up, padded 20px above, 16px below and 12px at the sides. The
logo there is the horizontal Lockup in the reverse tone, inset 8px, with 28px
below it before the links. Each link, 2px from the next, leads with an 18px
stroke icon 10px before its text and is padded 8px by 10px with the `control`
radius: `Entries` a list, `Assistant` a speech bubble, `Entry search` a magnifier, `Income statement` a
sheet, each of the two trends a rising line, `Budget` a target, `Settings` sliders. An
idle link is `text-muted-on-dark`, and under the pointer `text-on-dark` on a
`ground-dark-hover` fill. The active link is `text-on-dark` in the medium
weight on `ground-dark-raised`, its icon in `accent`. No link carries a
coloured edge. `Contact`, with an envelope icon, and Sign out sit at the
foot, below a `ground-dark-raised` hairline with 12px above it, Contact just
above Sign out and styled as every other link, active on `/contact`; from
`wide` up the Sidebar is as
tall as the viewport and stays in place as the page scrolls. Below `wide` it is
a drawer: the Top bar, 56px tall, holds `Menu` at its left and the logo after
it, and `Menu` opens the Sidebar as a modal dialog on the page's left edge over
a `ground-dark` scrim at 60%, with the same logo, links and Sign out.
The Top bar's logo hides while it is open, so one logo shows. The Top bar is
fixed to the top of the viewport and drawn over the page, which keeps its
56px free above its content, so showing or hiding the bar never shifts the
content. It is shown while the page is scrolled no more than its height;
past that, a downward scroll hides it and any upward scroll shows it, with no
distance threshold, and a scroll position outside the page's range, as the
iOS overscroll bounce reports, changes nothing. Focus reaching `Menu`, or
anything else in the Top bar, shows it at once. It hides and shows by sliding
vertically past the top edge over 200ms, ease-out, both ways, without a fade,
and instantly under `prefers-reduced-motion: reduce`. The Budget plan's stuck
summary slides with it. These two, the sheet tabs'
slide and finger-following drag of both panels, the frequent entries list's below `wide` included, the Entry expansion in the Entries list, the Landing page's opening
Entry, the trend charts' dot pop, Credi at work's loop, Credi welcoming's loop, the Loading indicator's turn, the pending submit button's turn and the same turn on the Section error's `Try again` are the design's only motion. The Entry
expansion and the opening Entry share the Entry expansion's timing, and the
plan's summary shares the Top bar's; the Top
bar, the sheet tabs' slide of both panels, the dot pop, Credi at work's loop, Credi welcoming's loop, the Loading indicator's turn and the pending submit button's turn, the Section error's `Try again` included, each state their own. Focus starts
on the drawer, and Tab reaches `Entries` first. Escape, a click on the scrim
or following a link closes it, and focus returns to `Menu`.

### Focus

A 2px ring on every focusable element: `focus` on a light ground,
`focus-on-dark` on a dark one, 2px outside its edge. A focused Input adds a
3px `accent` halo at 25%, `ring-3 ring-accent/25`, around its edge and under
the ring. The halo is decoration beside the ring, which alone carries the focus,
so it has no contrast pair. There are two exceptions. The Assistant's composer
takes the ring and the halo around its box while its message field has keyboard
focus, and the field draws none. A Proposed entry card's ring is `text`, so
that a focused proposal does not look posted.

Focus that `:focus-visible` does not match, such as after a click or a tap,
draws no browser outline. One base rule in `apps/web/app/globals.css` gives
it. A ring drawn on purpose with `focus:`, such as the Proposed entry card's
and the date presets', stays.

A trend's chart is one focusable element. A key pressed while a part inside it
has focus moves the focus to the chart, so the ring goes around the whole
chart. An arrow key pressed after a click or a tap moves the tooltip from the
period the pointer showed, and a pointer resting on the chart does not take the
tooltip back until it moves or presses. On a chart of one period, which an arrow
key has nowhere to move on, it reopens a closed tooltip.

### Pointer

Every enabled control a click acts on shows the pointer cursor:
a button, a tab, an option of a listbox, a radio or checkbox and the label
that wraps one. One base
rule in `apps/web/app/globals.css` gives it, so no component sets a cursor of
its own, with one exception: an Entry in the Entry log or Entry search, which is not a control
but starts and toggles selecting wherever it is clicked, sets the pointer
cursor on itself. A disabled control keeps the default cursor. Links have the pointer
already.

### Icons

Stroke icons in `currentColor`, 2px strokes with round caps and
joins on a 24px grid, from `packages/ui`. Each is hidden from assistive
technology, so a control holding one is named by its text or its accessible
name. The archive box, a 16px lidded box, marks an ended Account in the
Accounts section, on the button that shows its Active period. The folder icon
marks an Account group in the Accounts section and the Account sheet; it is
decoration, and the group keeps its name alone. The anchor, 14px, marks a
fixed Account after its name in the Accounts section, on the Income statement,
on the Budget page and in the Budget plan, follows the name of a fixed total on
the last three, and stands beside the fixed checkbox of an Account dialog. The compose icon, a 16px
square with a pencil, is on `New conversation` of the Assistant page, and the
up arrow on its `Send`. The
plus icon, a 16px cross, is
on the add button of an Account group's row in the Accounts section. Each
Account type's Band leads with a 16px icon in its type colour -- Assets a wallet,
Liabilities a receipt, Equity a pie, Revenue a rising line and Expenses a
falling line -- decoration too, so the Band is named by its type alone; the
Suggested Band leads with a sparkle, a four-point star beside a small plus,
and is named `Suggested` alone. Each
Sidebar link and Sign out leads with an 18px icon -- a list, a speech bubble, a magnifier, a
sheet, a rising line, a target, a wallet, sliders, an envelope and an exit -- so each is named by its text alone; the
rising line leads both trends, `Income statement trend` and `Assets and
liabilities trend`. The magnifier is the Account picker's search icon, the
rising line the Revenue Band's and the wallet, for Assets and liabilities, the
Assets Band's, each at 18px rather than 16px.

### Skeleton

The stand-in a section shows until its data arrives. Its blocks
are `skeleton` (`fog`) with the `control` radius, laid out in the section's
own frame: the panel, the table header, the row height and the field layout
it will have, so the content takes its place without the page moving. On
Settings, Entry form mode, Language and Delete your data, and on the Income
statement trend the legend and the table's header, take their height from
the section's own text, laid out but neither visible nor exposed to assistive
technology, with the blocks drawn over it, since the text wraps differently by
Language and width.

Some content has a height its Skeleton cannot know. The entry form's depends on
the User's Entry form mode and, from `wide` up, on their Accounts, and the
search form's on Entry search on the Account names and the Applied preset: what
stands below either may move when it arrives, so the Entries list is not shown
before the entry form, nor, with a query, the Entry search results before the
search form ("Entry search form"). Accounts and Connections on Settings draw
three rows, their count being unknown, so what stands below them may move. The
Account trend's panel may not be there at all on arrival, as with no matching
Entry, so the results below it may move. An expanded panel may also grow when
the saved choice arrives last. The
Entries rows are drawn as the cards, with the same frame, padding and 6px gap,
standing on the `ground` with no panel around them. Where
the count is unknown it draws three rows. A statement table's row draws a
name line, an amount line and a Share line, 40px wide, after them. It draws no
bar, so where a row takes two lines, below `wide`, the content's row is taller
than the Skeleton's by 16px, the 8px bar and the space under it, and what
stands below moves down as it arrives. The Budget
page and its plan draw blocks 36px tall at the right, one where `Plan budget`
will stand, none for a period of several months, or three where `Fill from last month`, `Cancel` and `Save` will,
over three panels of three rows, the plan's last two side by side from `split`
up as its sections are. It does not move, so it adds
nothing to the motion list and has no reduced-motion variant. The section
carries `aria-busy` and holds one visually hidden `role="status"` message
naming what is loading; every block is hidden from assistive technology.

### Loading indicator

What a form shows while it is held until hydrated. It is there so that nothing
typed is lost. The form stays visible under a translucent `surface` layer that covers
all of it, with one 24px icon, an open ring in `text`, turning in the centre.
The layer appears 300ms after the form is shown and not before, so an ordinary
visit shows nothing; the delay is the stylesheet's alone, since it must run
before any JavaScript. The icon turns once a second, linearly, and under
`prefers-reduced-motion: reduce` it stays still and visible. The layer is
hidden from assistive technology and the form holds one visually hidden
`role="status"` message, `Loading…`, outside the inert content. Once the form
has hydrated, both go.

### Section error

What a section shows when its data could not be read: the
section's name in `body-sm`, semibold, one shared message in `danger`, and a
secondary `Try again` button that reads the page again. While it reads, the
button is in the pending state of "Pending submit button", until the section's
Skeleton, its content or a new failure takes over, and a screen reader hears the
Skeleton's message with the section's name. Only the button pressed is pending.
When the read fails again the button returns to normal and the error is
announced again, in the same words. It stands in the
section's place, so the rest of the page keeps working. The entry form, the
Entries list, the search form on Entry search with a query, the Entry search
results and Entry search with no query show it only when they have not been
shown yet, on a first visit or a new query, and the Entries list also when it is
empty and cannot be rendered again. Otherwise they keep what they showed, what
is typed, an open dialog or list, focus and a bulk delete's outcome ("Entry log
control") included, and the chart, the Titles and the entry form mode stay as
last read, with no notice. The Entry templates stay as last read too, and their
list says so ("Frequent entries").

## Logo

The Mark is the A1 "Offset Split Coin": a coin split down the middle. The left
half is a C-shaped ring; the right half is a solid half-disc in `mint`. The two
halves stand apart by a vertical gap and are offset vertically, the left half
lower and the right half higher.

**Tones.**

| Tone      | Ground          | Left half | Right half | Wordmark | C and d     |
| --------- | --------------- | --------- | ---------- | -------- | ----------- |
| `color`   | a light ground  | `ink`     | `mint`     | `ink`    | `mint-deep` |
| `reverse` | `ink`           | `frost`   | `mint`     | `frost`  | `mint`      |
| `mono`    | a light ground  | `ink`     | `ink`      | `ink`    | `ink`       |

In the `mono` tone every part is `ink`, the `text` token: one colour
throughout.

**Lockups.** `mark` alone; `horizontal`, the Mark left of the Wordmark;
`stacked`, the Mark above the Wordmark. The Sidebar uses the horizontal Lockup
in the reverse tone, and the sign-in page the stacked Lockup in the colour tone.

**Clear space.** x is the thickness of the C ring, about 0.2 of the Mark's
height. Keep at least x clear on every side of the Mark or a Lockup.

**Gap.** In the horizontal Lockup, the gap between the Mark and the Wordmark is
1.5x.

**Minimum sizes.** The Mark 16px on screen, 6mm in print. The horizontal Lockup
80px wide on screen, 20mm in print.

**Don'ts.** Never stretch the logo, recolour it outside its tones, close the gap
or the offset between the halves, or rotate it.

**In an Illustration.** The Mark drawn inside an Illustration, as on Credi's face
and laptop, is part of the picture and not a use of the logo, so the tones, the
clear space, the minimum sizes and the don'ts above do not govern it.

**Wordmark.** The Wordmark stays outlined Sora SemiBold, fixed apart from the
face the UI is set in: it is glyph data in `packages/ui/src/wordmark.ts`, a
drawing rather than text, so it looks the same wherever the logo shows -- the
Sidebar, the Top bar, the Sign in card and the share image. Sora's OFL
licence stays in `apps/web/app/fonts/Sora-OFL.txt` for it; no Sora font file is
served.

The logo is one image named "Credebi" to assistive technology; its parts are
hidden.

## Landing page

What `/` shows a visitor who is not signed in, as the approved prototype's
variant B settled it. Every part of it sits in one column at most 1152px wide,
`max-w-6xl`, with the page gutter: 16px below `wide`, 56px at the sides from
`wide` up.

- **Header.** On `ground-dark`, 16px above and below: the horizontal Lockup in
  the reverse tone, 28px tall, at the left; at the right, 12px apart, the
  Language switch's dark variant and `Log in`, a secondary button with the
  `focus-on-dark` ring, linking to `/sign-in`.
- **Hero.** On `ground-dark`, continuing the header. From `wide` up it is two
  equal columns 48px apart. The left holds the headline, the page's one `h1`,
  in `display` and `text-on-dark`, the value proposition in `body` and
  `text-muted-on-dark`, and Get started, 20px apart; then the first highlight,
  90px below them, its heading in `h2` and `text-on-dark` and its text in
  `text-muted-on-dark`. The whole column is centred against the preview on the
  right, which overlaps the hero's lower edge by 64px. Below `wide` the column
  holds the headline, the value proposition and Get started, the preview
  follows, overlapping the hero's lower edge by 32px, and the first highlight comes
  after it on the `ground`, in `text` and `text-muted`.
- **Highlights.** The other two follow, each in a row of its own: from `wide`
  up its text takes two fifths and its preview three fifths, 48px apart, the
  Assets and liabilities trend's preview on the left and the Income
  statement's on the right, so text and preview alternate sides down the page.
  Below `wide` the text stands above its preview. A highlight's heading is an
  `h2` in the `h2` step.
- **Previews.** Each sits in a `ground` frame with the `card` radius, padded
  8px below `wide` and 12px from `wide` up. A preview is `inert`, so it takes
  no focus and is skipped by assistive technology; the highlight's text carries
  its meaning.
- **Opening Entry.** In the Entries preview the first Entry with more than one
  line on a Side opens once the page is scrolled 24px past a threshold and
  closes once it is scrolled 24px back above it, so it never flickers there and
  never moves on a timer. The threshold is where the Entry's top reaches the
  middle of the viewport, and never less than 120px down the page, so the Entry
  is closed at the top. The preview is as tall as it is with the Entry open
  from the first paint, before any script runs, and in every Language, so
  nothing beside or below it moves. The change takes the Entry expansion's
  timing, both ways, inside that Entry alone: each line moves from its old
  place to its new one, what only the old state showed fades out over the new
  state, the Entry's height eases between the two, and its date and Title stay
  still. Under `prefers-reduced-motion: reduce` it is instant.
- **Get started.** A primary button 48px tall in `body` with 24px at its
  sides, the one primary button taller than 36px, linking to `/sign-in`. It stands in the hero
  and again centred above the footer, 64px above and below it, 96px from `wide`
  up.
- **Footer.** A `border` hairline above it, 24px above and below, then one row
  that wraps when narrow, its parts 16px apart: at the left
  the GitHub mark, a 20px filled glyph in `text-muted`, `text` under the
  pointer, linking to the source repository, and at the right the Legal
  links. The mark is hidden from assistive
  technology and the link is named `View the source on GitHub` in the page's
  Language. Like the Google G, it is a brand glyph, not a stroke icon.
- **Width.** At 390px nothing scrolls sideways.

## Do's and Don'ts

- Do use a semantic token for every colour; never a palette colour, a Tailwind
  palette class or a colour literal in a component.
- Do add a new text/background pair to the tokens module when a new pairing
  appears, so the contrast test checks it.
- Do use `accent-text`, never `accent`, for mint text on a light ground.
- Do set figures and dates in IBM Plex Mono with tabular numerals, and nothing
  else in it.
- Don't round a corner by anything but the `control`, `panel` or `card`
  radius.
- Don't cast a shadow but `lift` on a panel, an Entry's card, the Account picker, the
  Segmented control's strip, a Help tip's panel and the Selection sheet, and `lift-card` on the
  Sign in card.
- Don't set text below 11.5px.
- Don't add a dark mapping before the dark theme Feature.

## Terms

| Term           | Meaning |
| -------------- | ------- |
| Scale break    | The wave-shaped gap in the bar of an amount above its section's scale, standing for the length left out. |
| Action menu    | The panel of items that opens from a bare button and is shared by the Language switch, the Entry row actions and the rows of the list of Frequent entries, described under `Action menu`. Not the Top bar's `Menu` button. |
| Mark           | The Credebi symbol alone, the offset split coin, without any lettering. |
| Wordmark       | The name "Credebi" drawn as outlined glyphs, as the Wordmark paragraph under `Logo` states, with C and d in the accent colour of its tone. |
| Lockup         | A fixed arrangement of the Mark and the Wordmark: horizontal or stacked. The Mark alone is also a variant of the logo. |
| Illustration   | A decorative raster picture served as a file, such as Credi at work. Not an icon, the logo or a chart: it carries no information that is not also in words, and it is hidden from assistive technology. |
| Credi          | The robot the Assistant is drawn as, in an Illustration. A picture only: copy says Assistant and never names Credi. |
| Semantic token | A colour named by its role, such as `text-muted` or `danger`, mapped onto a brand palette colour. Components use only these. |
| Band           | A strip filled with its Account type's tint, such as `type-asset-tint`, with the `control` radius behind the type's name, set in `body-sm`, semibold, in `text`, and led by the type's icon drawn in the type's colour, such as `type-asset`, so the Account types read apart from each other and from the groups and Accounts under them. It is drawn in the Accounts section, the Account picker, the Account sheet, and atop each type's table in the Income statement and Assets and liabilities. In the Account picker and the Account sheet it carries at its right edge the type's Balance direction for the Side: a 14px arrow, up for `Increase` and down for `Decrease`, then the word, in `body-sm` and `text-muted`, with no Side colour and no red or green, since neither direction is good or bad. The arrow is hidden from assistive technology, and the type's group is named by one message joining the type's name and the word, as `Assets, Increase`. The Suggested Band is one more, tinted `band-suggested` and led by a sparkle, over the Suggested accounts in the Account picker and the Account sheet. |
| Tile           | A 20px square with the `control` radius, filled with its Account type's tint, such as `type-asset-tint`, holding the type's icon at 14px in the type's colour, such as `type-asset`. It leads an Account's name where no Band stands above it, as on each line of the Entries list, on each chosen Account in the entry form and in the Account combobox, and is hidden from assistive technology, so the name it leads carries the type in words. |
| Tree connector | A 1px `border-control` line from an Account group's folder icon to the Accounts in it, in the Accounts section and the Account sheet: `├` before each Account shown but the last, `└`, its corner rounded by the `control` radius, before the last shown. It is decoration, hidden from assistive technology. |
| Skeleton       | A static stand-in for a section whose data has not arrived, drawn in that section's own frame from blocks filled `skeleton`, with the `control` radius. It never moves, and it is replaced by the section's content in the same place. |
| Chip           | A choice drawn as a small inline box that sits beside others and wraps, rather than one per row; a chosen chip takes a fill and an edge. |
| Selection mode | The state of the Entry log or Entry search while at least one Entry is selected. A click, a tap or Space toggles an Entry, and Shift with a click or Space selects or deselects a range of Entries as the last plain click or Space did. `Entry actions` and the Account links are not offered, and the Selection sheet shows. It never holds nothing selected. |
| Selection sheet | The `ground-dark` panel floating at the foot of the page in selection mode, named `Selection`, that shows how many Entries are selected and offers `Select all` and `Clear`. |
| Scrim          | The `ground-dark` tint at 60% behind a modal dialog. A click on the scrim is a press that began on it as well as ended there: a press that began inside the dialog, as when selecting a field's text by dragging, and was released on the scrim closes nothing. |
| Help tip       | A small question-mark button beside a short message, opening a panel that explains it and may link to where it is fixed. Hovering opens it; a click, a tap, Enter or Space toggles it; Escape or a click outside closes it, except a press, Escape or pointer movement inside a dialog opened over the one holding it, one opened by hovering stays open until the pointer leaves both the message's row and the panel, and one opened by a click stays open when the pointer leaves. The message stays short because the explanation lives here. |
| Top bar        | The `ground-dark` bar across the top of the page below `wide`, holding `Menu` at its left and the logo after it. It is the only way to the Sidebar there, so it stays within reach as the page scrolls. |
| Day input      | Every field that takes a day: the entry form's Date, an Account's start and end day, the Assets and liabilities day, Entry search's and the Income statement's From and To, and the test sign-in form. A text Input with a numeric keypad, 36px tall, in the `date` face, where the User types the day as eight digits, `YYYYMMDD`, and no separator. Every digit takes the same small gap, and a faint rule in `border`, hidden from assistive technology, is drawn inside the field between the 4th and 5th digits and between the 6th and 7th, always shown, and the placeholder is `YYYYMMDD` in every Language. Only digits are kept and at most eight; a pasted or set value keeps its first eight digits, and nothing is padded. The browser's own validation refuses a day that is incomplete or does not exist, from 0001-01-01 to 9999-12-31, saying `Enter a date as YYYYMMDD`, and a required day left entirely empty is refused with the same message; an optional day is accepted only when it is entirely empty, as Entry search's From and To are. A calendar icon button, `Choose date`, sits inside the field's frame at its right edge and is the only thing that opens the day picker: focusing the field or arriving on the page opens nothing. The picker opens on the field's month, or today's when the field holds no complete day, focused on the chosen day or today. It shows the month as seven columns, Sunday first in every Language, under localised weekday names, the neighbouring months' cells blank. It always takes six weeks' height, the weeks a month does not need left blank at its end, so the month buttons stay where they are from month to month. Today is set as the month grid sets today's month, with `aria-current="date"`, and the chosen day is on `surface-chosen`. The header is a `Previous month` chevron, a `YYYY/MM` heading button and a `Next month` chevron; the heading, named by the month it shows followed by `Choose month and year`, swaps in the month grid of the Month input, and picking a month there returns to the day grid on it. Arrows move a day and a week, crossing into the neighbouring month past the shown one's end or start, Home and End go to the week's start and end, PageUp and PageDown to the next and previous month, Shift with them to the next and previous year, and Enter or Space picks. Navigation stops at 0001/01 and 9999/12. Under the six weeks, in a row of its own outside the seven columns, a secondary button at full width, `Today`, picks the User's local day as it is at the press; it shows with the day grid and not with the month grid, stays in place from month to month, follows the grid in Tab order, takes none of the grid's movement keys, and is held while the form is saving as the day cells are. There is no Clear button. Picking fills the field, closes the picker and returns focus to the button without submitting; Escape, a click outside and focus leaving close it with the field unchanged. From `wide` up it is a popover 6px under the field, as the month grid is, named `Calendar` for assistive technology, its left edge on the field's, its right edge on the field's instead when it would pass the viewport's right edge, and 6px above the field when it would pass the viewport's foot, and when it fits neither under nor above, it stands against the viewport's foot so that all of it shows, covering part of the field, and goes back under or above as soon as either side fits; in a viewport shorter than the picker its foot, `Today` included, shows and its top is cut off; below `wide` it rises from the foot of the page as a modal dialog on the `ground`, a `surface` bar holding `Choose date` and the close icon, and it closes when the viewport crosses `wide`. The test sign-in form's day has no calendar button, so the form holds only its submit button. |
| Date preset    | A named range chosen in one step from the Date presets picker: a year, a quarter, a month or a Relative choice. |
| Applied preset | The Date preset the shown range is worked out to be, from the range the page shows, today and the optional `preset` search parameter that names the choice the User made. That choice wins while its range for today equals the shown range; otherwise a year, quarter or month wins over a Relative choice with the same range; otherwise there is none. A malformed `preset`, or one whose range no longer matches, is ignored, and the shown range never moves. |
| Current period | The year, quarter and month that hold today, each marked in the picker by a small dot and a hidden label rather than by the Applied preset's `surface-chosen`. |
| Month input    | The From month and To month of the two trends and of the Budget page, and nowhere else: a text Input in a Day input's frame, 36px tall, in the `date` face, taking the same rules as the Day input with six digits, `YYYYMM`. The User types the month as digits and no separator; every digit takes the same small gap, a faint `border` rule hidden from assistive technology is drawn inside the field after the 4th digit, always shown, and the placeholder is `YYYYMM` in every Language. Only digits are kept and at most six; a pasted or set value keeps its first six digits, and nothing is padded, so `2026-9` is incomplete. The browser's own validation refuses a month that is incomplete or does not exist, from 0001/01 to 9999/12, saying `Enter a month as YYYYMM`; the field is required, and left entirely empty it is refused with the same message. The submitted value is the ISO month. A calendar icon button, `Choose month`, sits inside the field's frame at its right edge, as the Day input's does. Focusing the field opens nothing; the button opens the month grid, on the field's year or today's, focused on the chosen month or today's: the year between a `Previous year` and a `Next year` chevron, then the twelve months in rows of four, each named in full as `Jan 2026` and showing `Jan`, `1월` or `1月`. Today's month is set in `accent-text`, semibold and underlined in `accent`, the chosen month on `surface-chosen`. From `wide` up the grid is a popover 6px under the field, a `surface` panel with a `border` edge and no shadow, its right edge on the field's when it would pass the viewport's right edge and 6px above the field when it would pass the viewport's foot; below `wide` it rises from the foot of the page as a modal dialog on the `ground`, a `surface` bar holding `Choose month` and the close icon. Arrows move across the months, PageUp to the next year and PageDown to the previous, Enter or Space picks. Picking fills the field and closes the grid without submitting, and focus returns to the button, as it does on Escape. |
| Period step    | Moving the shown range to the one directly before or after it, in one press of `Previous period` or `Next period`. A range from day 1 to 28 of a month to the day before that same day some whole months later moves by those months; any other moves by the number of days it holds, and keeps doing so until a range is typed or a Date preset is chosen. A range of months moves by its months. |
