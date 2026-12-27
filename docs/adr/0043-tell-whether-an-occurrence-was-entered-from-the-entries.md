# ADR-0043: Tell whether an Occurrence was entered from the Entries

**Status:** Accepted
**Date:** 2026-12-27
**Adopted:** 2026-12-27, PR #0000
**Trigger:** Feature #1434 is built, showing a User the Recurring entries they
have yet to enter.

## Problem

A Recurring entry has to say which of its Occurrences the User has entered, so
that it stops asking for one that is done and keeps asking for one that is not.

Storing that means a link from an Occurrence to its Entry. An Entry is never
updated (ADR-0016): a Correction posts a replacement that nothing links to the
Entry it replaced, and a delete posts a Reversal. A stored link would have to be
carried across every Correction and cleared by every Reversal. The entry form
would have to show which Occurrence it is about to enter, and let the User undo
that. And an Entry typed by hand, or posted through MCP, would leave its
Occurrence asking still.

## Decision

When the trigger holds, nothing is stored about an Occurrence. What a Recurring
entry shows is computed from its rule and the User's shown Entries.

- **What counts.** A shown Entry whose Title is the Recurring entry's, trimmed
  and ignoring case, as Prefill compares Titles. Its Accounts, its amounts and
  how it was posted do not matter, and one dated in the future counts.
- **What it enters.** Every Occurrence up to and including the calendar month of
  its day, or the calendar year for a yearly one.
- **What is shown.** One Occurrence for each Recurring entry: the first one after
  the month, or year, of the latest-dated Entry that counts, or the first of all
  when none reaches it. A missed one stays until it or a later one is entered.
- **Within its month.** An Occurrence moved off a weekend never leaves its
  calendar month; it moves the other way instead. So posting the day the form
  was filled with always enters the Occurrence chosen.
- **Rule.** A Recurring entry is an Entry template with a rule: every month or
  every year, a first day, and what to do on a weekend. No entity of its own.
- **Today** is the browser's, as elsewhere on the entries page, so no job runs
  and no Occurrence is created when its day comes.

## Consequences

Deleting or correcting an Entry, changing its Title, and posting through MCP all
need no rule of their own.

The Title carries meaning it did not have. An Entry posted under another Title
leaves its Occurrence asking, and an unrelated Entry under the same Title enters
one.

An Entry moved by hand into another month counts for that month. A bill of
December 25 posted on January 3 enters January's Occurrence too, and rent of
January 1 posted on December 31 leaves January's asking. The User accepts the
wrong count in return for a rule one sentence states.

An Occurrence cannot be skipped. One that never happened keeps asking until a
later one is entered, and entering a later one drops the missed ones silently.

Changing what counts later needs no migration of what was entered, because
nothing was recorded.

## Rejected alternatives

**Store a link from each Occurrence to its Entry.** It is exact, whatever the
Title or the day, and allows skipping. It costs a table, a step in every
Correction and Reversal, and a mark in the entry form the User has to
understand.

**Count from some days before one Occurrence to the same before the next.** It
puts rent paid on December 31 and a bill paid on January 3 where they belong. A
User cannot tell which month an Entry counts for without knowing the offset, and
the owner found it hard to follow.

**Show only the latest Occurrence.** A missed one would drop off by itself when
the next came, and the User would never hear of the gap.

**A Recurring entry apart from the Entry template.** Two features would keep the
same Title, memo and lines under the same rules, and with nothing stored about
an Occurrence, only the rule tells them apart.
