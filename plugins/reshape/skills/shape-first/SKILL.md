---
name: shape-first
description: Split a working change into a behavior-preserving refactoring and a small, reviewable behavior change. Use after implementation, before review, or when a diff mixes moves, renames or restructuring with a fix or feature. Works with the project's own tests and comparison tools.
---

# shape-first

Start with the working change. Keep its new shape and put the old behavior back into it.
This gives the reviewer three points to compare.

| Tree | Shape | Behavior |
| --- | --- | --- |
| `before` | old | old |
| `reshaped` | new | old within the checked scope |
| `finished` | new | intended new |

The goal is one place to read each changed rule, together with its tests and consequences. A small diff that
hides an API change, an extra write or a new refusal has failed.

## Establish the comparison

1. Identify the actual base. Use the PR's merge base for a branch, or HEAD for a purely uncommitted change.
   Capture the exact `finished` tree, including relevant staged and untracked files. Work in isolated copies.
   Keep unrelated edits and the user's index intact. Record the base revision and a digest of the inputs.
2. State what should change **before** seeing comparison output. Use the project's intent format if present.
   Include a positive example, the nearest case that must stay the same and any required side effects.
3. Find the project's test and comparison commands in its guidance. Run both endpoints with their own tests.
   A regression test for a fix should fail for the expected reason on the old behavior and pass on `finished`.
   Investigate other failures first. Keep new comparison tooling independent of the split.
4. List the observations that can change, tracing callers and consumers beyond the edited files. Choose the
   smallest check that covers them. For domain commands, use **domain-dialect** with the explicit pair of
   trees below. For a single function a table of calls and expected answers may suffice.

| If this can change | Compare on identical inputs |
| --- | --- |
| A result or refusal | Values, errors, reason precedence, boundary values and rendered messages |
| A stateful operation | Sequences, returned values, state after **each** step, including rejected calls |
| A public contract | Exports, signatures, routes, schema, serialized keys and representative callers |
| An effect | Rows, events, jobs, cache and notifications, including count, order and effects after commit |
| Dispatch or load order | Actual receivers, callbacks, reflection, registration and module initialization |

Use fresh fixtures, the same probes, fixed clock, locale, timezone and seeds. Pin tools and record dependency
differences. Compare stable records keyed by input. Normalize only incidental differences you can explain.
Preserve identities across steps and order where clients see it. Run the baseline twice with caches off.
An empty, flaky, failed or truncated comparison gives no verdict.

## Restore the old behavior and check both patches

1. In a copy of `finished`, restore the old conditions, constants, messages, calls and effects **in their new
   locations**. Move new public names, routes and behavior tests back to the feature patch. Check load-time
   effects even for code with no apparent callers. Keep characterization tests that pass on both sides.
2. Prefer a small sequence of repeatable edits. Record each command, version, assumptions and output digest.
   Use a language-aware rename or move when available. For Ruby with RBS, use [`/reshape:tydy`](../tydy/SKILL.md)
   to plan and check each operation. Keep its proof label separate from the verdict below.
   For a [Ruby rename](../tydy/references/rename.md), a `proven` write can still send a call to
   a different method on a subclass missing from RBS. Check the actual receivers and exported keys.
   Inspect unresolved calls, generated code, strings and external consumers. A byte-identical replay shows
   which edits ran. A type check covers the typed uses. Neither answers what an observer experienced.
3. Compare `before → reshaped` with **empty intent**. Run the build, tests and probes. For any difference,
   show the shortest input you can reproduce, with both answers. Restore the old behavior or move the
   uncertain part to the reviewed patch. If it cannot be separated, keep that change together for review.
4. Compare `reshaped → finished` against the stated intent. Require every observed difference to be explained
   and every intent to have a witness. Check unchanged neighbors too. A new result with a missing event, an
   unexpected refusal or an unexplained disappearance blocks the split. Correct the code or resolve the
   requirement. Never generate the intent by accepting the diff.
5. Move another piece into `reshaped` only if both comparisons still pass. Drop speculative cleanup from the
   first patch. Account for every original edit across the pair. Rebuild from `before` with the proposed
   patches in order. Compare the resulting files, modes and deletions to the
   captured `finished` tree. A mismatch means the split lost or added work.

### Example — one fewer round

A patch extracts the story’s round limit check and lowers the limit from four rounds to three. Rounds start at one.
In `reshaped`, keep the extracted rule with the limit **four**. In `finished`, change the limit, its sentence and
the test. For a revealed story, compare these observations.

| Input to revote | before | reshaped | finished |
| --- | --- | --- | --- |
| Round 2 | voting, round 3 | voting, round 3 | voting, round 3 |
| Round 3 | voting, round 4 | voting, round 4 | refused, too_many_rounds, unchanged |
| Round 4, existing record | refused, limit says 4 | refused, limit says 4 | refused, limit says 3 |

Successful revotes start with an empty hand. Check persisted cards from older rounds, the precise refusal
and its text, and any events. Include the changed sentence for round 4 in the intent. Exercise old stored records
directly even when new runs can no longer reach them. Include the loss of reachable round-4 paths in the report.

## Challenge the check

In a disposable copy, introduce one plausible error at a time. Reproduce the failure, restore the copy and
rerun the clean check. If a fault slips through, extend the probe or leave that part for review.

| Trial | Required observation |
| --- | --- |
| Pure extraction, same inputs | No behavior delta, reconstructed tree matches |
| Repeatable rewrite with `>=` changed to `>` | Exact boundary fails even though replay succeeds |
| Swap two reasons or suppress one callback | Wrong reason or missing effect and a reproducing trace |
| Only the first and last elements exercised | A middle-element fault forces another input |
| A probe disappears, times out or changes on rerun | Incomplete check, never an empty diff |
| A patch omits a test or includes a stray edit | Reconstruction fails |

## Hand off the split

Record the operations, comparison commands, bounds, fault trials, gaps and one example per intended change.
Report original and reviewed lines, files and rules touched. Count tests with their change. Use these marks
for each proposed step, keeping the tool's own verdict separate.

| Mark | Evidence | Review |
| --- | --- | --- |
| `proven` | A semantics-preserving transformation with verified preconditions covering the affected contract. Name the guarantee and its assumptions. | Eligible for the project's review exemption if it allows one |
| `checked` | Stable, matching observations within explicit bounds and successful fault probes | State the bounds. Apply the project's review policy for checked changes |
| `risky` | Changed behavior, missing evidence, unresolved assumptions or a failed probe | Show the reviewer the change and gaps |

Prepare the patches in dependency order. For a large restructure, record the dependency graph and start at
its leaves. Each step must build, pass its checks and be independently reversible. Join inseparable steps.
Only commit or merge when authorized. A mark alone never grants that permission.

For incompatible stored data, messages or job arguments, use **expand → migrate → contract**. Treat a new
public schema as a reviewed compatibility change. Test old and new readers and writers during overlap,
backfill and verify existing data, switch consumers and record when removal is safe, including queued jobs
and rollback. Keep removal separate.

## Further reading

[Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html),
[PurityChecker](https://github.com/pedramnoori/PurityChecker),
[Reducing Failure-Inducing Inputs](https://www.debuggingbook.org/html/DeltaDebugger.html) and
[Strong Migrations](https://github.com/ankane/strong_migrations#renaming-a-column).
