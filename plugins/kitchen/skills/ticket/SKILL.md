---
name: ticket
description: "Deprecated and scheduled for removal. Use /polylinedb:pd-run for new work. Only use ticket to finish an existing handoff."
disable-model-invocation: true
---

> Scheduled for removal. Start and resume with `/polylinedb:pd-run`. Coordinate in rooms. For an existing handoff, the project agent decides whether to merge to main, request review or keep the work open. Ignore any older branch defaults below.

# Take a ticket and land it

In a kitchen, each order hangs on the rail as a ticket. One cook takes it, cooks it at their own station, tastes it, and sends it out through the pass.
Here the rail is the tracker (polylinedb, `pd`), a ticket is an issue, the claim says who cooks it, your station is a git worktree, and the pass is the shared branch.
Other agents, such as Claude Code sessions and Codex, take other tickets at the same time. They know what you do only from the claim, the status, and your comments. Nobody directs the kitchen: each cook takes, cooks, and lands their own ticket.

Use the tracker's MCP tools or the `pd` CLI. The `polylinedb` skill, which this plugin installs, gives the details of each call. If a tool that this skill names is not there, stop and report it. Do not use another tool in its place.

## Know the kitchen

Before you take a ticket, read the repository's agent instructions (`AGENTS.md`, `CLAUDE.md`):

- The project agent chooses the delivery path within repository policy and user authorization. If they say that agents must not push it, stop at "Stop before it is done" and hand the work to the person.
- The checks to run before a push: tests, type checks, linters, and how to run only the part that a change touches.
- The files that every change adds to, such as a changelog.

The rail is the tracker project named after the repository, `owner/repo` as the `origin` remote gives it (the `polylinedb` skill's "Name the project" has the rule). Pass it as `project` in every call. If it has no issues, `projects` lists every project name with its counts: when the repository's issues sit under an older name, ask the person to move them with `project_rename`. An agent cannot run it.

Make one session UUID when the session starts (`cat /proc/sys/kernel/random/uuid`, lowercase). Use it for every claim in this session, and write it in your notes so that it survives compaction. Make a new request UUID for each claim call; reuse it only to retry the same call with the same arguments.

## Take the ticket

1. Find the ticket. The person names it, or you pick one from `dependency_worklist` with `state: "ready"`. Never take a `main-lock` issue.
2. `show` it. If `claim.state` is `active` and the lease is not your session's, another cook has it. Take another ticket, or `wait` for `claim_released` on it.
   If the status is `in_progress` with no active claim, the last cook stopped. Read the comments and look for a pushed `work/<id>` branch, and continue from them.
3. `claim_acquire` with the `store_incarnation` from `show`, your session UUID, a new request UUID, a `ttl` up to 3600 seconds, and an `agent_label` that names your host, such as `claude-code cloud` or `codex`.
   `claim_conflict` means that another cook was faster. Do not retry with a new request UUID. Take another ticket.
   A non-empty `open_blockers`, or `open_asks` you did not ask, means that the ticket cannot be cooked now: release it and take another.
   A non-null `previous_lease` means that its cook may still run: read the comments and the `work/<id>` branch first.
4. Keep `issue_id`, `incarnation`, `session_id`, and `generation` from the receipt as your claim proof.
5. `update` the status to `in_progress` with the status version from `show` and the proof.

Never work on a ticket without a claim, and never leave one `in_progress` without a claim. A cloud connector does not enforce the claim, so these rules are yours to keep.

## Cook at your own station

1. Fetch the landing branch and make a worktree from its newest tip: `git worktree add ../work-<id> -b work/<id> origin/main`.
   Make every edit, test run, and commit in that worktree. Never edit in a checkout that another session uses.
2. Commit in small steps. Push `work/<id>` without force, so that another cook can pick the work up if you stop.
3. Do not write the ticket id in a commit message or a file. People who read the repository cannot open the tracker. The link lives in the tracker, in your comments.
4. Before the lease ends (`expires_at`), `claim_show` for the revision and `claim_renew` with the proof. If you cannot renew in time, stop as "Stop before it is done" says.
5. Write a `comment` when you finish a part, so that a cook who takes over knows where you are. `claim_report` `blocked` or `error` as soon as you stop, with one line.
6. When you need a person's decision, add an ask with `item_add` (`kind: "ask"`, the options, the one you recommend), report `blocked`, and `wait` for `answered`. Do not guess.
7. When you find a problem outside the ticket, `create` a new ticket with `discovered_from` set to yours. Do not fix it on the side.

Kill only the processes that you started, by their PID. Other cooks may run tests on the same machine.

## Taste before it leaves

Run the repository's checks in the worktree before you land: the parts that the change touches while you work, then all of them once at the end.
A failing check stops the landing. Fix it. Do not skip, disable, or weaken a test to get it to pass.

## Send it through the pass

Only use these steps for a direct merge to main chosen and authorized for this project.

1. `git fetch origin main`, then `git rebase origin/main` in the worktree.
2. If the rebase stops on a conflict, resolve it in the code. Do not abort, and do not stop to ask a person only because of a conflict.
   - Read what the other side meant: its commit messages, and the comments of the ticket that it came from.
   - Keep both changes. Where both sides add entries to one list, such as a changelog, keep every entry.
   - The other side has already landed. If the two intents contradict, keep theirs, change yours to fit, and say so in your ticket comment. If yours cannot fit without a person's decision, add an ask as "Cook at your own station" says.
3. After a conflict, run the checks that the resolved files touch. Fix what the resolve broke.
4. Run all the checks once on the rebased commits. Only this run counts: a run from before the rebase does not.
5. `git push origin HEAD:main`, without `--force` and without `--force-with-lease`.
6. If the push is rejected because the branch moved, go back to step 1. Never rewrite commits that another cook pushed.

## Close the ticket

1. Check that the remote tip holds your commits: `git fetch origin main` and `git merge-base --is-ancestor <your last commit> origin/main`.
2. `claim_report` `done` with one line.
3. `comment` with the commit SHAs, the changed paths, and the check results with their counts.
4. Resolve each check item that the ticket has with `item_resolve` (`to: "met"`, with the evidence), then `show` for the status version and `close` with the proof.
5. `claim_release` with the proof and the claim revision. Close first: release ends the proof.
6. Remove the worktree and delete `work/<id>`, locally and on the remote.

If the push succeeded and a later tracker write failed, do not push again. Report the remote SHA and write the missing records.

## Stop before it is done

Push `work/<id>`, `comment` what is done and what remains, `update` the status to `open` with the proof, and `claim_release`.
The next cook continues from the branch and the comment.
