---
name: shape-first
description: Split a finished change into a refactoring that provably keeps behavior, which can merge without review, and the smallest behavior change on top of it, which a person reads. Use after a change works and before it lands, for re-architecture, and whenever a diff mixes moved or renamed code with new behavior. This skill ships no script. It says how to build the project's own sameness check and how to prove it.
---

# shape-first

Make the change easy, then make the easy change. Here the change is already made. You work backwards from it.

Names: **B** is the code before the change. **H** is the finished change. **S** is H's shape with B's behavior.
B to S is a refactoring. S to H is the behavior change. A person reads only S to H.

## Steps

1. **Finish H first.** Do not split while you build. The tests pass on H.
2. **Derive S from H.** Start from H and put B's behavior back, inside H's new shape: the old condition, constant,
   sentence, or callee, in the new place. Do not sort hunks into "structure" and "behavior" by eye; subtract.
   Aim S at a shape where the behavior change lands in one place: one rule, one transition, one sentence. That is
   what "readable" means here: the change is local, so a person reads one place and the sameness check asks again
   only what that place reaches.
3. **New code that nothing calls may stay in S**, when the project can show that nothing calls it and no public
   shape changes. A new constant, sentence key, route, or public method is a public shape: it goes with H. Then the
   behavior change is the few lines that connect it.
4. **Check that B and S behave the same** (next section). A part that is not shown the same leaves S and stays in
   the behavior change.
5. **Shrink S to H.** Move into S each part of the S-to-H diff that is shown the same on its own. Repeat until
   nothing moves.
6. **State the intent of S to H** in one to three lines. Find the project's check command and intent file in
   AGENTS.md; their names differ from project to project. If the project has none, build them (next section),
   and write their names in AGENTS.md in two sentences. Every changed answer is under an intent line; every
   intent line covers a changed answer. The intent belongs to one change and is emptied after it lands.
7. **Land S first, then H on top.** S merges without review. When S is too large, split it from the leaves
   (Mikado): S1, S2, ..., each shown the same and landed in order.
8. **Record** the lines of the original diff and of S to H, and how many files and subjects S to H touched.
   Fewer is a more readable shape.

A change that keeps old and new side by side (a column, stored data, job arguments) lands as add-only in S,
switch in H, and remove-only later. Check that both versions can read what the other wrote.

## The sameness check

S merges without review only when everything the app shows outside is asked of B and of S the same way, and every
answer is identical.

The check is project tooling, not part of the change: land it by itself before S, so the trees of S and H stay
exactly the split of the original change. Run the same check in a scratch checkout of B and in S, and compare the
two outputs as text. Build the project's own check from these, strongest first:

| Seen outside | How to compare |
| --- | --- |
| A diff made by a repeatable step (a rename command, a rewrite rule, a safe autocorrect) | Run the step on B again; the result is S, byte for byte |
| The domain language (each aggregate's answer in each situation) | An empty intent and a passing check (see the domain-language skill). It does not see facts outside the situation words, such as time, or strings that skip the translation files |
| Public methods' results and errors | The same generated inputs to old and new code |
| Public shapes: types, routes, API, schema, sentences | Dump both and compare |
| What the app writes: rows, jobs, cache, cookies | The same operations, then compare what was written |
| Whether the tests guard the changed lines | Make one small slip at a time in each changed line; a test or an answer must notice |

Rules:
- "Changed", "unknown", or "timed out" from any part sends that part to a person.
- Passing tests alone never makes a change the same.
- Prove the check before trusting it (below).

## Prove the check before you trust it

On a scratch copy of S, each must hold. When a seeded slip passes, the check has not reached that case yet: add
the input or the step that reaches it (a middle element, not only the first and last; one more command in a
sequence; a record loaded before another change) and run every row again. A check that cannot reach the boundary
of a changed line proves nothing about that line.

| Seeded change | Expected |
| --- | --- |
| A rename and an extracted method only | All in S, nothing for a person |
| A refactoring plus one new refusal reason | A person reads the condition and its sentence only |
| A "refactoring" with one slip (< for <=, a default argument, callback order, sort order) | The slip leaves S and goes to a person |
| A change to stored data's shape | Add-only, switch, remove-only |
| Splitting an aggregate | S splits from the leaves, each part shown the same |

Record the results in the project, with the size of the original diff and of what a person read.

## What a first run showed

On a Rails app with no check yet, an agent given only this skill built a check from scratch in each run:

| Change | Lines of the original diff | Lines a person read | What the check said |
| --- | --- | --- | --- |
| A tidy of every refusal, plus a limit of three re-votes | 43 | 13 (2 in the model, a sentence per locale, a test) | B and S the same byte for byte; the limit only in S to H |
| The same tidy, with two refusals swapped by accident; the tests passed | 30 | 2 (the swap) | The swap changed which reason a person gets, in 503 asked cases |

Two lessons came from those runs. A check that moved only the first and last element missed an off-by-one in the
middle; a check that ran three commands deep missed a boundary that four commands reached. Both were found only by
seeding slips, which is why the proof above is not optional.
