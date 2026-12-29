# ADR-0044: Keep the books out of the model's hands

**Status:** Accepted
**Date:** 2026-12-30

## Problem

The Assistant (#1402) lets a User work on their books by conversation, and a
language model writes its answers, parts of its screen included. A model can
state a figure no book holds, name an Account that is not the User's, or draw a
button whose words differ from what it does. Text a User typed or stored can
also steer it. The first version only posts Entries; reports, trends, edits and
deletes are meant to follow on the same page, so the rule has to hold for them
too.

## Decision

The model proposes and arranges. It never supplies a figure read from the books
and never changes them.

- **Figures come from the server.** A generated screen names what to show, such
  as an Income statement over a range of days. The server reads it for the
  signed-in User and the component draws it. No component accepts a figure of
  the books from the model. The amounts of a Proposed entry are the exception:
  they come from what the User said, and the User reviews them.
- **Every change is confirmed on a screen the model does not write.** Posting,
  correcting and deleting each show a fixed component of the app, holding the
  whole change. Generated screens cannot draw or trigger it.
- **A confirmation sends what the screen shows.** It reaches the use case
  through a Server Action without passing through the model, and is
  authorized and validated as any other write is.
- **The model has no tool that writes.** Its tools read, or produce a proposal.
- **Generated screens are refused unless valid.** Each is checked against a
  closed catalog of components and actions. An unknown component, property or
  action, or a reference to a component that is missing, is an error with a
  fallback, never a blank or partial screen.

## Consequences

Every change costs the User a press, even one they stated exactly.

A new kind of report needs a component before the Assistant can show it.

The model can still write a wrong figure in its prose. The rule covers
components, so prose has to be held to it by instruction and measured by evals.

An MCP client keeps its write tools: there the client asks for the User's
approval, under ADR-0031. The two surfaces differ on purpose.

## Rejected alternatives

**Let the model write the confirmation too.** It shows generated screens at
their fullest, but the amount displayed and the amount posted would then come
from separate outputs of the model, and nothing could tell the User they differ.

**Give the model the write tools MCP has.** They exist already, but a wrong or
steered tool call would change the books before the User saw it.

**Let the model copy figures out of a tool's answer.** It needs no component for
each report, but a copied figure cannot be told from an invented one.
