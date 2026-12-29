# Harnesses

`AGENTS.md` states each rule once, in words that belong to no harness. This file
is where those words become something a session can actually run: one table
mapping a concept to the mechanism each harness gives you, and one defining the
words themselves.

It is the only file allowed to name a Harness directory. Everywhere else --
the agreement, the tracker, a Skill body -- a rule says what a thing *is*, so an
instruction a harness cannot literally execute is never mistaken for one it may
skip.

`README.md` is written for a person setting a clone up rather than for an agent
following it, so it names harness directories where it has to.

Two harnesses are supported: Claude Code and Codex. Nothing here is built for a
third, and nothing obstructs one either: it would cost a stub directory and a
column below.

## Concept to mechanism

| Concept | Claude Code | Codex |
| ------- | ----------- | ----- |
| Working agreement | `CLAUDE.md`, whose whole body is the line `@AGENTS.md`. `AGENTS.md` is read natively only when no `CLAUDE.md` or `CLAUDE.local.md` exists anywhere up the tree, and the setting that changes that is user-scoped, so a repository cannot commit it: the import is what makes the agreement arrive, not native support. | `AGENTS.md`, read directly. One file per directory is merged from the repository root down to the working directory, the merged result is capped at 32 KiB, and there is no import syntax -- which is why the agreement is self-contained prose rather than a set of includes. |
| Personal instructions | `CLAUDE.local.md` beside the agreement, or `~/.claude/CLAUDE.md` for every repository. Untracked, and `.gitignore` keeps it that way. | `~/.codex/AGENTS.md`. Never a committed `AGENTS.override.md`: an override *replaces* the `AGENTS.md` in its own directory rather than extending it, so at the repository root it would discard every rule in the agreement. |
| Skill body | `docs/agents/skills/<name>.md`. | The same file. Neither harness reads the other's skill directory, so the prose lives outside both and each harness reaches it through a stub. |
| Skill stub | `.claude/skills/<name>/SKILL.md`: frontmatter `name`, `description` and `disable-model-invocation`, over a body that is one line pointing at the Skill body. | `.agents/skills/<name>/SKILL.md`: the same one-line body, with `name` and `description`, and a sibling `agents/openai.yaml` carrying `interface.display_name`, `interface.short_description` and `policy.allow_implicit_invocation`. |
| Invoking a Skill | The owner types `/<name>`. | The owner picks it by name from the skills the harness lists. |
| Keeping a Skill human-only | `disable-model-invocation: true` in the stub's frontmatter. | `policy.allow_implicit_invocation: false` in `agents/openai.yaml`. |
| External Skills | `code-review`, `pr`, `tdd`, `grill-with-docs`, `to-spec` and `to-tickets` are not vendored here. `enabledPlugins` in the committed `.claude/settings.json` enables them for this repository, so a clone needs no install step. | The same six, from the same upstream. There is no committed equivalent of `enabledPlugins`, so they are installed once per machine. |
| Requiring the `pr` Skill | A `PreToolUse` hook in the committed `.claude/settings.json` runs `.claude/hooks/require-pr-skill.mjs` before every Bash command. It refuses `gh pr create`, and `gh pr edit` with a body flag, unless the `pr` Skill was invoked in the same transcript -- a Subagent's own, for a Subagent -- after the last such command that succeeded, so each pull request body needs an invocation of its own. | None: nothing refuses the command, so the rule in the Working agreement is all there is. |
| Subagent | A subagent dispatched with the agent tool, handed a brief path and nothing else; whether a send-back continues it or dispatches a fresh one is step 5 of `docs/agents/skills/implement-issue.md`. | A delegated agent run given the same brief. Where delegation is unavailable, a separate session on that brief does what the rule asks for: a context separate from the one that reviews it. |
| Agent definition | `.claude/agents/<name>.md`: frontmatter `name`, `description` and `model`, over a body that is one line pointing at the role's brief. `implementer.md` sets `model: sonnet`: building is bounded by the issue and checked by the gates and a review, so it runs a step below the session that reviews it. The Driver dispatches it by passing `<name>` as the agent tool's subagent type, and passes no model of its own. | None committed. `.codex/` is per-machine, so a delegated run inherits the session's model. |
| Agent worktree | Where it lives: `.claude/worktrees/<name>`, which no committed setting moves. Made by dispatching the `implementer` Agent definition with worktree isolation. The Driver learns its path from the Subagent's result. Claude Code removes an isolation worktree with no changes when its Subagent returns. Claude Code names an isolation worktree `agent-*`, and only a worktree so named is a candidate for the sweep of an abandoned one; any other name there, such as a remote session's `bridge-*`, is left alone. It is live while it is locked and the pid in its lock reason is still running; one with no lock, or a lock whose pid is gone, is not live; test the pid with `kill -0 <pid>`. | Where it lives: `.agents/worktrees/<task>`. The Driver makes it by hand after `git fetch origin` with `git worktree add --detach .agents/worktrees/<task> origin/<base>`, so no branch is made beside the Task's, starts the delegated run with that directory as its working directory, and knows the path because it chose it. Every worktree there is a candidate for the sweep of an abandoned one. The Driver adds no lock, so nothing marks a Codex Agent worktree live. |
| Removing an Agent worktree | `git worktree remove -f -f <path>`, which loses nothing: everything that matters is on GitHub. Claude Code locks an isolation worktree while the session that dispatched its Subagent lives, so a single `--force` is refused, and the second `-f` overrides that lock. Then `git branch -D` for the Task's branch and for the branch the isolation created, named `worktree-` followed by the worktree's directory name. | `git worktree remove --force <path>`, then `git branch -D` for the Task's branch. |
| Untracked files in an Agent worktree | `.worktreeinclude` names the ignored files Claude Code copies into a worktree it makes: `.env` and `CLAUDE.local.md`. | No committed equivalent; the Driver copies `.env` by hand when it makes the worktree. The personal instructions file lives outside the repository, so there is nothing to copy. |
| Keeping agents out of `.env` | `permissions.deny` in the committed `.claude/settings.json` holds `Read(//**/.env)`, which matches a file of that name anywhere on the machine, so the clone and every worktree, and not `.env.example`. It stops the file tools reading, editing or writing one, and the file commands Claude Code recognises in a shell command, `cat` and `sed` among them. It does not stop a program that opens the file itself, so `pnpm dev`, `pnpm db:seed` and `docker compose` go on reading it, nor a command that reads files without naming them, such as a recursive `grep`: it is a guard against accidents only. | None committed: nothing stops a Codex session reading it. |
| Long wait | A command that polls for a condition up to a bound, such as the bounded poll in `docs/ARCHITECTURE.md`, "How a criterion ships". Run it in the background and rely on its completion notification, because a foreground command ends after 10 minutes, which the bound it sets exceeds. | Not yet recorded: nothing committed says how a Codex run holds a command this long. |

## Vocabulary

One canonical name per concept, the rule `docs/GLOSSARY.md` states for the
domain. None of these is a bookkeeping term -- they name how the product is
worked on rather than what it is built from -- so they are defined here instead,
and no term is defined in more than one table.

| Term | Meaning |
| ---- | ------- |
| Harness | The agent tool a session runs in: Claude Code or Codex. It supplies the mechanisms in the table above and no rules of its own; the rules are the Working agreement, and they are the same whichever Harness reads them. |
| Working agreement | `AGENTS.md`: the rules for working in this repository, written once and read by every Harness. A rule lives there or nowhere. `CLAUDE.md` is an import of it and holds nothing else. |
| Harness directory | A directory a Harness reads by its own convention: `.claude/`, `.codex/` and `.agents/`. Only this file may name one; the agents gate holds its own list, which grows beside this one. |
| Skill | A named procedure a Harness loads when it is invoked. Its prose is a **Skill body** under `docs/agents/skills/`, written once; each Harness has a **Skill stub** in its own skill directory whose body points at it. `implement-issue` is invoked by a person alone, never by a model. |
| Driver | The role that runs the `implement-issue` loop: it picks Tasks, dispatches Implementers, reviews what comes back, and merges them or stops for the owner. It builds nothing itself. |
| Implementer | The role that builds one Task and opens its pull request. It reads its own brief and the issue, and none of the Driver's loop, so the review of its work happens in a context that did not write the code. |
| Subagent | An agent a session starts, hands a brief and gets a result from, with a context of its own. The Driver dispatches the Implementer as one. |
| Agent definition | A named Subagent a Harness can start with its model fixed in a committed file, where the Harness has one, so the model is the definition's to set rather than the dispatching session's. `implementer` is the one there is. |
| In flight | A Task from its dispatch until its pull request merges or the Task stops, a pull request into `main` awaiting the owner's approval included. The Driver's limit counts the Tasks in flight. |
| Base merge | A merge of a pull request's base branch into its branch, made by `gh pr update-branch` or by an Implementer resolving a conflict. Never a rebase. |
| Merge turn | The right of a pull request into a milestone to be brought up to date and merged, which the Driver gives to one such pull request at a time. |
| Agent worktree | A `git worktree` beside the primary tree (the clone itself), at the path the table above names, where every Task is built. Disposable: it holds no state that GitHub Issues does not. |
| Tracker tool | `tools/tracker.ts`: the one route to the project board, whose Status it reads and sets through `gh` with the token in `BOARD_TOKEN`, and to an issue's Issue Type and its `Kind` and `Priority` fields, which it reads and sets with the environment's own authentication. The rule sentence in `docs/agents/issue-tracker.md` is pinned by the tracker calls gate. |
| Markdown-only pull request | A pull request each of whose changed files, renamed ones by their old name too, ends in `.md`. CI skips the checks that read no Markdown for it. `Gate liveness fixtures` still runs `pnpm verify:gates`, but no check runs the other gates, so the only evidence they pass is a local `pnpm gates:local`. `.github/workflows/classify-changed-files.yml` decides it, and `ci.yml` and `e2e-build.yml` say which checks skip. |
