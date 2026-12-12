---
name: tydy
description: Turn a Ruby design change into small, checked tydy operations in an RBS project using Steep or scarp. Use when moving a rule or constant, reusing a helper, changing names or signatures, managing RBS aliases, checking symbol cases, investigating a refused or rolled-back plan, or preparing a shape-first split.
---

# Refactor Ruby with tydy

Start with the call you want a reader to see. For example, a room should ask `story.unplayed?` before
revealing cards. Preserve the order of the guards, the refusal a player sees and the number of reads.
Use [domain-dialect](../domain-dialect/SKILL.md) to decide who owns the rule and
[shape-first](../shape-first/SKILL.md) to separate any change in behavior.

## Choose a short sequence

| Starting point | Next move | Check before going further |
| --- | --- | --- |
| A guard digs into another object's data | [Extract the question, move it, inline the local](references/move.md) | The moved query reads only the target’s facts. Guard order stays the same |
| Two methods repeat a calculation | [Extract once, then call the helper with `use-method`](references/reuse.md) | The same calls on one local reach the same declarations. Each caller keeps its own guards |
| A rename stops at `map(&:done?)` | [Expose the call with block, then retry the rename](references/rename.md) | The iterator yields exactly one value. Callers outside the typed code have been considered |
| A Data constructor takes easily confused arguments | [Label one call with `data-keywords`](references/data-keywords.md) | Check `Data.define`, the RBS `.members` tuple and both `.new` overloads. Other callers keep both forms |
| A method should require a named argument | [Rename the parameter, then make it a keyword](references/keyword.md) | Inspect callers passing a final hash, wrappers and overrides. An external signature change needs review |
| Two concepts share an RBS union | [Expand the alias with `inline-type`, then name one use with `extract-type`](references/cases.md) | Consumers can lose the old alias. Review each `candidate` separately |
| A fallback handles several states | [Inspect `fill-case` and test the guard and fallback](references/cases.md) | Compare the listed symbols with the paths that reach `else` |
| A class name changes | Plan `class`, inspect autoload paths and nested constants, consider `--move-file` | Check strings in jobs, serialized class names, STI values and old consumers |
| A literal lives in a catch-all class | [Plan `move-constant`, then consider `delete-class`](references/limit.md) | Test load order for each reader. Check whether the old owner has other duties |
| A public predicate needs no instance state | [Consider `static` for a class-level question](references/limit.md) | Check overrides, receiver evaluation and external callers of the instance method |
| A new limit arrives with a cleanup | Extract the check at the **old** limit. Change the number in the behavior patch | Test below, at and above both limits. A new public constant changes the API |

Stop when the next operation would only add churn. If the desired verb is already clear, use it at
extraction time. A move can also take `--as NAME` when the destination needs a different name.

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

1. Find the project's Ruby version (tydy requires Ruby 3.3+), Gemfile, lockfile, Steepfile, signature sources and test commands.
   Check `bundle info tydy` and the installed CLI's usage. Running `bundle exec tydy` without arguments prints
   usage and exits 2 on the tested version. If unavailable, say which tool is missing and give the proposed
   sequence. Keep dependency changes separate.
2. Use the project's checker consistently. `tydy` prefers scarp on PATH and otherwise uses Steep.
   `extract`, `annotate`, `fill-case`, `inline-type` and `extract-type` run Steep directly even in a
   scarp project. Include Steep in the bundle. The last three reject `--calls`. Check the CLI against the
   [upstream guide](https://github.com/meganemura/tydy#commands) for operation-specific constraints.
3. Capture the starting diff and work in isolation when other edits overlap. Identify the public boundary,
   run the existing checks and record a positive case, a refusal and a boundary case. Include effects such
   as a callback, a queued job or a write if the code can cause them.
4. For a method, start with `bundle exec tydy refs 'Owner#method'` or `'Owner.method'` for a class method.
   Inspect the family, references, blockers and assumptions. `elsewhere` can contain unrelated methods
   sharing a spelling. Do not rename them globally. For an extraction, find the current statement lines
   with `nl -ba` and identify the inputs and the value the caller still needs.

## Run one step at a time

Start **without** `--write`. Read every JSON line and the exit status. Treat `refs` and `fill-case`
as read-only queries. For `fill-case FILE:LINE`, select the `case` line. Exit 0 can include `complete: false`.
`missing` lists symbols in the subject type with no explicit `when`. Check earlier guards and the
fallback before proposing any behavior change.

For a change, check the affected files, signature, expected call count and final `result`.
An edit in a refused plan is only a proposal.

| Signal | Response |
| --- | --- |
| Exit 0 on a plan | Inspect every `assumption`. A successful plan can still miss dynamic dispatch. Recheck the plan if the tree has changed |
| `candidate` on `extract-type` | The tool names one selected type. Other matches in the same class or module are suggestions. Recheck positions after the write |
| `remove` on `delete-class` | Inspect whole-file deletions as well as the `edit` lines for declarations and requires. Include those files in the snapshot |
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

Inspect Rails callbacks, symbol arguments, dynamic sends, templates, scripts and external consumers.
`--strict` can turn a matching literal into a blocker on a rename. If an assumption remains unresolved,
keep that step out of the mechanically checked patch. A refused operation may suggest a smaller safe step.
Plan that step on its own and restart the original plan afterwards.

When the plan is sound, rerun the same operation with `--write` and a live checker. Use fresh line numbers
and owners for the next step. A successful write may still break runtime behavior. On failure, isolate
the smallest reproducer and preserve unrelated changes. Never replay all writes as an unattended batch.

## Hand off to shape-first

Keep the actual invocation, checker and version, base revision, reported `command`, `input` if present,
`proof`, assumptions and test results for each operation. The reported command can omit flags such as
`--checker` and `--write`. When committing is requested, keep each independently passing operation with
its generated signatures.

Report the tool's `proven` or `checked` separately from the application checks. Compare the old and new
answers with empty intent. A public rename, a changed refusal or an unverified callback goes to review.
For example, a successful rename can be `proven` by tydy while an old job payload still names the old class.
Give the reviewer the concrete risk and a reproducing case when available.
