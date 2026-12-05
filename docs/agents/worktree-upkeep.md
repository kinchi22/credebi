# Codex worktrees and the sweep of abandoned ones

Read the first section when the Harness is Codex, and the second when a loop
resumes. `harnesses.md` defines an Agent worktree and names where each Harness
keeps one.

## Codex worktrees

An Agent worktree lives at `.agents/worktrees/<task>`. The Driver makes it by
hand after `git fetch origin` with
`git worktree add --detach .agents/worktrees/<task> origin/<base>`, so no branch
is made beside the Task's, starts the delegated run with that directory as its
working directory, and knows the path because it chose it. Every worktree there
is a candidate for the sweep below. The Driver adds no lock, so nothing marks a
Codex Agent worktree live; one clone runs at most one Codex Driver at a time and
every Codex Agent worktree counts as not live.

It is removed with `git worktree remove --force <path>`, then `git branch -D`
for the Task's branch.

The Driver copies `.env` into it by hand when it makes the worktree. The
personal instructions file lives outside the repository, so there is nothing
else to copy.

## Sweep of abandoned worktrees

When a loop resumes, list the worktrees with `git worktree list --porcelain` and
consider only those under the two directories `harnesses.md` names for an Agent
worktree: never the primary tree, never one made by other tooling. Map each to
its pull request through the branch checked out there (`gh pr list --head
<branch> --state merged`, then `--state open`, then `--state closed`, in that
order, since `closed` includes merged), and classify it:

- A merged pull request: remove it, with no liveness check. Its work is on
  `main`, and no branch of another tool maps to a merged pull request of this
  loop.
- An open pull request: keep it. The review of that pull request happens inside
  it.
- No Task branch (a detached Codex worktree has none to look up), a Task branch
  with no pull request, or a pull request closed without merging: remove it
  unless it is live. An Implementer that stopped on a question or failed
  part-way leaves such a worktree, and no Subagent of an earlier session can
  continue in it, since a resumed loop runs in a new session, where none of them
  survives. A worktree is live while another session's Implementer may still be
  running in it, and until that Implementer branches it looks exactly like an
  abandoned one, so removing a live worktree deletes a build mid-run.

On Claude Code only a worktree named `agent-*` is a candidate; any other name,
such as a remote session's `bridge-*`, is left alone. It is live while it is
locked and the pid in its lock reason is still running; one with no lock, or a
lock whose pid is gone, is not live. Test the pid with `kill -0 <pid>`.

An abandoned worktree is removed with the same command as a merged one, and its
local branches are deleted as `harnesses.md` says. Uncommitted changes and
unpushed commits go with it, without asking, as an Agent worktree is defined in
`harnesses.md`.
