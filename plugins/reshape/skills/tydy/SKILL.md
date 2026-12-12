---
name: tydy
description: Plan a Ruby design change across several tydy steps and verify behavior through real callers. Use to review a typed suggestion against a domain rule, check changes to public APIs or dispatch, investigate a refused or rolled-back sequence, or prepare a shape-first split.
---

# Refactor Ruby with tydy

Start with the call you want a reader to see. For example, a room should ask `story.unplayed?` before
revealing cards. Preserve the order of the guards, the refusal a player sees and the number of reads.
Use [domain-dialect](../domain-dialect/SKILL.md) to decide who owns the rule and
[shape-first](../shape-first/SKILL.md) to separate any change in behavior.

## Choose the operation with the project’s CLI

1. Find the project's Ruby version, Gemfile, lockfile, checker, signature sources and test commands.
   Check `bundle info tydy` and run `bundle exec tydy` without arguments to see the available commands
   (usage exits 2 on the tested version). Keep the project's bundle unchanged.
2. Load the installed **`tydy:tydy`** skill with the Skill tool for command selection, constraints and
   output. Pass the desired change and ask for a plan only, with no writes or commits. Use the full name
   because both plugins provide a skill called `tydy`. Reuse the guide if already loaded.
   Follow the link for the current operation relative to **that skill's directory**. The links in
   the exercise table below resolve relative to this skill. Open only the guides needed for this step.
3. Match the proposed operation to the installed CLI. The guide and the project's gem update independently.
   If they disagree or the skill is unavailable, check the README under `bundle info tydy --path`.
   Follow its command and refusal guides when present. A packaged gem may omit those files.
   Confirm support with the project's CLI and local plan. If the CLI or required checker is
   missing, explain what is missing and give the proposed steps without claiming verification.
4. Use the project's checker consistently. Some operations run Steep directly even when scarp is on
   PATH. Verify the requirements for the chosen operation before planning it. Use live Steep for
   those operations. Reuse a calls snapshot only for supported queries or plans on an unchanged tree.

Treat examples from the guide as references. Start with a read-only query or plan in the project,
even when an example shows a write. Keep review and commit decisions with the user and project.

## Choose a short sequence

Use these exercises to decide what to verify. For a task outside this list, choose the smallest
supported operation from the loaded guide and apply the same checks below.

| Starting point | Next move | Check before going further |
| --- | --- | --- |
| A guard digs into another object's data | [Extract the question, move it, inline the local](references/move.md) | The moved query reads only the target’s facts. Guard order stays the same |
| A call chain hides a domain question | [Compare a delegate with an interface](references/cards.md) | Who gains a public method? Which other objects would the caller accept? |
| A reused local hides the input to a shared calculation | [Use `split-local`, then `extract` and `use-method`](references/reuse.md) | Check the value read on the right side. Keep the fetch behind the guard |
| A flag controls when a helper may read a vote | [Review named wrappers and passing the whole vote](references/visibility.md) | Test both live choices, read order and which calls an exception skips |
| One caller can skip a public wrapper | [Try `inline-call` with an external subclass](references/inline-call.md) | Compare the selected caller and a caller that still goes through the override |
| A rename stops at `map(&:done?)` | [Expose the call, check inherited names and retry](references/rename.md) | Does each receiver still reach the same implementation? Does a method name appear in the output? |
| A public action has no direct callers | [Keep the routed name and extract the decision](references/routes.md) | Dispatch from the route and check visibility, guard order and the response |
| A Data constructor takes easily confused arguments | [Label one call with `data-keywords`](references/data-keywords.md) | Check `Data.define`, the RBS `.members` tuple and both `.new` overloads. Other callers keep both forms |
| Two arguments of the same type have different roles | [Name the keyword and check a suggestion from `fits`](references/keyword.md) | Give the values distinct identities. Test wrappers, overrides and old positional callers |
| Two concepts share an RBS union | [Expand the alias with `inline-type`, then name one use with `extract-type`](references/cases.md) | Consumers can lose the old alias. Review each `candidate` separately |
| A fallback handles several states | [Inspect `fill-case` and test the guard and fallback](references/cases.md) | Compare the listed symbols with the paths that reach `else` |
| A class name changes | Plan `class`, inspect autoload paths and nested constants, consider `--move-file` | Check strings in jobs, serialized class names, STI values and old consumers |
| A literal lives in a catch-all class | [Plan `move-constant`, then consider `delete-class`](references/limit.md) | Distinguish class body reads from later calls. Check whether the old owner has other duties |
| A public predicate needs no instance state | [Consider `static` for a class-level question](references/limit.md) | Check overrides, receiver evaluation and external callers of the instance method |
| A new limit arrives with a cleanup | Extract the check at the **old** limit. Change the number in the behavior patch | Test below, at and above both limits. A new public constant changes the API |

If a caller repeats a keyword's default, check whether the caller should follow future changes to
that default. Keep a deliberate value explicit. Before making a keyword required, test a caller
that omits it and one that passes `nil`. A required keyword can still accept `nil`.

### Try an exercise

Use a fresh scratch directory for each exercise. In a subshell, set `BUNDLE_GEMFILE` to the absolute path
of a locked Gemfile that includes tydy and Steep. Put the example files in `lib` and `sig`, and save the
probe as `probe.rb` beside this Steepfile. Run `bundle exec ruby probe.rb` before and after each operation.
Run `bundle exec steep check` at both endpoints.

```ruby
target :lib do
  signature "sig"
  check "lib"
end
```

## Establish the boundary

1. Capture the starting diff and work in isolation when other edits overlap. Identify the public boundary,
   run the existing checks and record a positive case, a refusal and a boundary case. Include effects such
   as a callback, a queued job or a write if the code can cause them.
2. For a method, start with `bundle exec tydy refs 'Owner#method'` or `'Owner.method'` for a class method.
   Inspect the family, references, blockers and assumptions. `elsewhere` can contain unrelated methods
   sharing a spelling. Do not rename them globally. If no references appear, check the owner and
   inherited definitions before planning a rename. For an extraction, find the current statement
   lines with `nl -ba` and identify the inputs and the value the caller still needs.
3. Before a rename, list the receivers that real callers can pass. A subclass can inherit the
   old method without appearing in `family` and already answer the new name. If `refs` reports
   a missing subclass, check the Ruby file and model its actual inheritance in RBS before retrying.
   Check dynamic classes and external extensions separately. Compare which class supplies the
   method as well as what it returns. If coverage is uncertain, keep the rename for review.
4. Before adding or removing a method, check how callers detect it. Search extensions for
   `defined?` and `respond_to?(name, true)` on both old and proposed names. Test the branch
   selected by [an optional hook](references/reuse.md) even when the method has no callers.

## Run one step at a time

Start **without** `--write`. Read every JSON line and the exit status. For a read-only query,
stop after reviewing the evidence, even when the result includes proposed Ruby and RBS.

- Use `refs` to locate callers. For `fill-case`, compare `missing` with earlier guards and the
  fallback even on exit 0. A symbol without a literal `when` may already have returned.
- With `fits`, trace the candidate to its assignment on the path that reaches this call. A rescue
  handler can run before that assignment. Test the role of the value even if only one candidate fits.
- With `delegate`, check the effect on public dispatch. With `extract-interface`, try an unintended
  input and save each `mapping`. A wider signature can turn a concrete reference into a blocker.
- For `split-flag`, match each literal to the intended action and keep the original method for
  runtime choices. Inspect every `excluded` call. For `preserve-object`, compare the proposed
  `entry` reads with the order, guards and exception handling at each `site`.

For a change, check the affected files, signature, expected call count and final `result`.
An edit in a refused plan is only a proposal.

| Signal | Response |
| --- | --- |
| Exit 0 on a plan | Inspect every `assumption`. A successful plan can still miss dynamic dispatch. Recheck the plan if the tree has changed |
| `candidate` on `extract-type` | The tool names one selected type. Other matches in the same class or module are suggestions. Recheck positions after the write |
| `create`, `move` or `remove` | Check new, moved and deleted files alongside the `edit` lines. Include untracked files in the comparison and test load order |
| Exit 1, `blocker` | Read its location, reason and suggested fix. Resolve the cause or keep this part for review |
| Exit 2 | Check usage, available operations, checker setup and signature loading. Inspect stderr |
| Exit 3 after a write | Read `difference` lines or the result's `reason`. Verify that the affected files match the pre-step snapshot. Stop this sequence |
| Exit 0 and `verdict: written` | Inspect the actual diff, regenerate signatures if needed, rerun type checks, tests and behavior probes |
| Missing result, unexpected exit or interruption | Treat the state as unknown. Compare files with the snapshot before continuing |

For an untyped receiver, follow it back to its source. Tighten the RBS only when all callers and runtime
values justify it. For generated RBS change the source annotations and regenerate. Never narrow a union,
hide a diagnostic or remove a call just to obtain permission to write.

For example, if `refs` reports an untyped `item` receiver of `label`, check the signature of the method
receiving `item` and inspect its callers. If both a product and a shipment can reach it, typing it solely
as a product would hide a real caller. Preserve both possibilities and plan a narrower edit.

`refs` can report `complete: true` with assumptions. Inspect routes, callbacks, symbol arguments,
dynamic sends, templates, scripts and external consumers. A route such as `"rooms#reveal"` can block
deletion while an ordinary rename leaves the string unchanged. Try `--strict` to expose the risk.
If the caller still needs the name, preserve the entry point and plan a smaller change behind it.
Keep steps with unresolved assumptions out of the mechanically checked patch.

If `__method__` or `__callee__` blocks a rename, trace the name to its consumers. A private helper
can supply a public response key, event name or cache key. Decide which spelling must survive
and test it at that boundary before changing the method.

When the task calls for edits, confirm the operation supports writes and review the plan. Rerun the
accepted operation with `--write` and a live checker. Use fresh line numbers and owners for the
next step. A successful write may still break runtime behavior. On failure, isolate
the smallest reproducer and preserve unrelated changes. Never replay all writes as an unattended batch.

## Hand off to shape-first

Keep the actual invocation, checker and version, base revision, reported `command`, `input` if present,
`proof`, assumptions and test results for each operation. The reported command can omit flags such as
`--checker` and `--write`. When committing is requested, keep each independently passing operation with
its generated signatures.

Report the tool's `proven` or `checked` separately from the application checks. For a method
rename, `proven` means the plan had no blockers and calls and diagnostics matched after accounting
for the rename. Record assumptions and untested receivers even with that label. Compare the old
and new answers with empty intent. A public rename, a changed refusal or an unverified callback
goes to review. Give the reviewer the concrete risk and a reproducing case when available.
