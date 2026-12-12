---
name: shape-first
description: Split a finished change into a refactoring that provably keeps behavior, which can merge without review, and the smallest behavior change on top of it, which a person reads. Use after a change works and before it lands, for re-architecture, and whenever a diff mixes moved or renamed code with new behavior. This skill ships no script. It says how to build the project's own sameness check and how to prove it.
---

# shape-first

Make the change easy, then make the easy change. Here the change is already made. You work backwards from it.

Names: `before` is the code before the change. `finished` is the finished change. `reshaped` has the shape of `finished` and the behavior of `before`.
`before` to `reshaped` is a refactoring. `reshaped` to `finished` is the behavior change. A person reads only `reshaped` to `finished`.

## Steps

1. **Finish the change first.** Do not split while you build. The tests pass on it.
2. **Derive `reshaped` from `finished`.** Start from `finished` and put the behavior of `before` back, inside the new shape: the old condition, constant,
   sentence, or callee, in the new place. Do not sort hunks into "structure" and "behavior" by eye; subtract.
   Aim `reshaped` at a shape where the behavior change lands in one place: one rule, one transition, one sentence. That is
   what "readable" means here: the change is local, so a person reads one place and the sameness check asks again
   only what that place reaches.
   Make `reshaped` from replayable steps where you can (a rename command, a rewrite rule, a safe autocorrect),
   one step per commit, with the command in the commit message. A part the agent edits by hand is the weakest part.
   Prefer a tool that reads the types: a TypeScript language service, or tydy for Ruby with RBS. It refuses
   while a call it cannot settle might reach the method, so its step does not need the trust a text rewrite does.
3. **New code that nothing calls may stay in `reshaped`**, when the project can show that nothing calls it and no public
   shape changes. A new constant, sentence key, route, or public method is a public shape: it goes with `finished`. Then the
   behavior change is the few lines that connect it.
4. **Check that `before` and `reshaped` behave the same** (next section). A part that is not shown the same leaves `reshaped` and stays in
   the behavior change.
5. **Shrink the behavior change.** Move into `reshaped` each part of the behavior change that is shown the same on its own. Repeat until
   nothing moves. Then go the other way: drop from `reshaped` each tidying that does not make the behavior change
   smaller. Agents add refactorings nobody asked for; tidy those later, by themselves, or never.
6. **State the intent of `reshaped` to `finished`** in one to three lines. Find the project's check command and intent file in
   AGENTS.md; their names differ from project to project. If the project has none, build them (next section),
   and write their names in AGENTS.md in two sentences. Every changed answer is under an intent line; every
   intent line covers a changed answer. The intent belongs to one change and is emptied after it lands.
7. **Land `reshaped` first, then `finished` on top.** `reshaped` merges without review. When `reshaped` is too large, split it from the leaves
   (Mikado): `reshaped-1`, `reshaped-2`, ..., each shown the same and landed in order. Keep the graph of what needs
   what in a file beside the change, so a new session can take the next leaf. Every commit on the way builds, passes
   the tests and the check, and can be reverted by itself. If one does not, reorder; if that fails, join it to its
   neighbour.
8. **Record** the lines of the original diff and of the behavior change, and how many files and subjects the behavior change touched.
   Fewer is a more readable shape.

A change that keeps old and new side by side (a column, stored data, job arguments) lands as add-only in `reshaped`,
switch in `finished`, and remove-only later. Check that both versions can read what the other wrote. Record the
remove-only step as open work when `finished` lands: old and new side by side for good is worse than either.

## The sameness check

`reshaped` merges without review only when everything the app shows outside is asked of `before` and of `reshaped` the same way, and every
answer is identical.

The check is project tooling, not part of the change: land it by itself before `reshaped`, so the trees of `reshaped` and `finished` stay
exactly the split of the original change. Run the same check in a scratch checkout of `before` and in `reshaped`, and compare the
two outputs as text. Build the project's own check from these, strongest first:

| Seen outside | How to compare |
| --- | --- |
| A diff made by a repeatable step (a rename command, a rewrite rule, a safe autocorrect) | Run the step on `before` again; the result is `reshaped`, byte for byte |
| The domain dialect (each aggregate's answer in each situation) | An empty intent and a passing check (see the domain-dialect skill). It does not see facts outside the situation words, such as time, or strings that skip the translation files |
| Public methods' results and errors | The same generated inputs to old and new code |
| Public shapes: types, routes, API, schema, sentences | Dump both and compare |
| What the app writes: rows, jobs, cache, cookies | The same operations, then compare what was written |
| Whether the tests guard the changed lines | Make one small slip at a time in each changed line; a test or an answer must notice |

Mark each commit of `reshaped` with how strongly it is shown the same, in its message:

| Mark | Means | Lands |
| --- | --- | --- |
| proven | A replayable step gives it byte for byte, or the new code is called by nothing | Without review |
| checked | A hand edit, and the proven check (below) says the same; or a typed tool's step that it checked again after the write (tydy's `checked`) | Without review |
| risky | Anything else | Goes to a person, as part of the behavior change |

Name the operations in the message too (rename X to Y, extract Z): a person who looks at `reshaped` reads that list,
not the diff. The list is for reading only; it proves nothing.

Rules:
- "Changed", "unknown", or "timed out" from any part sends that part to a person.
- Passing tests alone never makes a change the same.
- Prove the check before trusting it (below).

## Prove the check before you trust it

On a scratch copy of `reshaped`, each must hold. When a seeded slip passes, the check has not reached that case yet: add
the input or the step that reaches it (a middle element, not only the first and last; one more command in a
sequence; a record loaded before another change) and run every row again. A check that cannot reach the boundary
of a changed line proves nothing about that line.

| Seeded change | Expected |
| --- | --- |
| A rename and an extracted method only | All in `reshaped`, nothing for a person |
| A refactoring plus one new refusal reason | A person reads the condition and its sentence only |
| A "refactoring" with one slip (< for <=, a default argument, callback order, sort order) | The slip leaves `reshaped` and goes to a person |
| A change to stored data's shape | Add-only, switch, remove-only |
| Splitting an aggregate | `reshaped` splits from the leaves, each part shown the same |

Record the results in the project, with the size of the original diff and of what a person read.

## What a first run showed

On a Rails app with no check yet, an agent given only this skill built a check from scratch in each run:

| Change | Lines of the original diff | Lines a person read | What the check said |
| --- | --- | --- | --- |
| A tidy of every refusal, plus a limit of three re-votes | 43 | 13 (2 in the model, a sentence per locale, a test) | `before` and `reshaped` the same byte for byte; the limit only in `reshaped` to `finished` |
| The same tidy, with two refusals swapped by accident; the tests passed | 30 | 2 (the swap) | The swap changed which reason a person gets, in 503 asked cases |

Two lessons came from those runs. A check that moved only the first and last element missed an off-by-one in the
middle; a check that ran three commands deep missed a boundary that four commands reached. Both were found only by
seeding slips, which is why the proof above is not optional.

## Where the method comes from

- Kent Beck, Tidy First?: structure and behavior in separate changes; structure is reversible.
- The Mikado Method (Ellnestam and Brolund): try the goal, note what it needs, revert, land the leaves.
- Arlo's Commit Notation and provable refactorings (Belshee, Falco, Bazuzi): mark how strongly a commit is shown safe.
- Parallel change, or expand and contract: add, switch, remove.
- Test && commit || revert (Beck) and runnable commit untangling: every step on the way builds and passes.
- Studies of agent refactoring: agents mix refactorings nobody asked for into fixes, and passing tests miss a
  share of refactorings that changed behavior.
