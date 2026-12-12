---
name: domain-dialect
description: Write or review domain code in the project's own language and framework. Build or extend a deterministic comparison of commands, decisions, refusals, effects and user-facing sentences. Use when placing a rule, modeling an aggregate, changing domain behavior or checking a refactoring for shape-first.
---

# domain-dialect

A domain dialect is how an application says its rules in the grammar of its language and framework.
A team says “we can't reveal an empty hand”. A Rails room can answer `reveal!` with
`refuse :no_cards_yet`. A TypeScript function can return `{ refused: "no_cards_yet" }`.
Keep the team's words, including distinctions a person cares about, in ordinary code.

## Choose the work

- **Writing or reviewing a rule** — read [Ruby and Rails](references/ruby-rails.md) or
  [TypeScript](references/typescript.md). For another language, map one command, state, refusal and decision
  to the project's existing forms first. Trace the rule below and add focused examples.
- **Changing a model** — find the project's existing command, subjects and intent format. Extend them for
  the changed rule. If absent, start with one subject and the nearest boundary. For the comparison algorithm,
  fault probes and acceptance cases read [Building the check](references/check.md).
- **Checking a split for shape-first** — use the same subjects on both sides of each comparison.
  `before → reshaped` permits no changes. `reshaped → finished` permits only the stated changes.
  Report any unobserved behavior to the caller.

## Place the rule before choosing the words

1. **Write one example and its nearest counterexample.** Who asks, what facts matter, what changes, what
   must stay true and what sentence is shown? Try two failing conditions together. Which refusal wins?
   Find the answer in existing tests, UI copy and domain conversations. Surface conflicting expectations.
2. **Find the owner of the invariant.** Put a rule where it can keep its promise when facts change.
   A story knows which estimates are current. A room knows when voting is closed. A round can decide
   agreement from card values alone. The caller should not reconstruct these facts from tables or array indices.
3. **Follow the write.** Identify the transaction or version check that keeps the decision valid until the
   write. A rule spanning independent owners may need coordination, retries or compensation. Keep that
   visible. A pure decision can take a snapshot of facts while the caller owns I/O and conflict handling.
4. **Read the command top to bottom.** Keep guards, their reasons and the change together. Extract a question
   when it hides a real decision or a detail likely to change. Keep a forwarding boundary if it translates,
   authorizes, isolates storage or protects a public contract. Remove hops that only repeat the caller.
5. **Check the move.** For Ruby with RBS, use [`/reshape:tydy`](../tydy/SKILL.md) to plan one step at a time.
   In other languages, prefer the project’s own typed refactoring tools. Inspect assumptions and
   compare results, messages, writes and dispatch. Changing the refusal, timing of a query or the public
   spelling of a word can change behavior. Put such changes in the reviewed part of **shape-first**.

## Say the rule in the host language

- Give each concept one form within its context. Use methods, literal values, associations, types, locale
  keys or ordinary transition tables. Avoid inventing a grammar for the check.
- Keep a small decision explicit. Distinguish a successful command, a domain refusal, a decision with a
  payload, an input the boundary could not parse and an unexpected failure. Never turn a crash into a refusal.
- A name is a promise. A query should leave state alone. A command that also enqueues a job has an effect to
  document and check. Prefer the existing vocabulary. If two words imply different rules, show an example
  that distinguishes them and let a domain expert choose.
- Translate explicitly across contexts. A persisted key, API value or event name may have old readers.
  Rename local code separately from migrating external contracts.

### Test a name against a change

| A name to question | Ask | Possible improvement |
| --- | --- | --- |
| `RoomManager.process` | What does the player do? | `room.reveal!` or `reveal(room)`. Leave a framework's required entry point in place |
| `status == 2` | What fact does 2 encode? | `revealed?` or `phase === "revealed"`. Keep any stored numeric mapping stable |
| `reveal(true)` | Does the flag select a different rule or permission? | Give that operation a name if the domain distinguishes it. Test both permissions |
| `eligible?` or `isEligible` | Can the caller tell why the request failed? | Return a decision with the refusal when the caller must explain it |
| `sendReminder` | Does it deliver mail now or enqueue work? | Name the actual effect and check when it occurs |

## State the intended difference first

Describe the change independently of the output. Make one narrow statement per rule, plus a negative control.
Here the team lowers the limit from four rounds to three.

| Given | Ask | Expected difference |
| --- | --- | --- |
| Revealed, round 3 | revote | voting in round 4 → refuse `too_many_rounds`, preserve story, no new votes |
| Revealed, round 2 | revote | unchanged, voting in round 3 with an empty hand |
| Already stored round 4 | revote | same refusal, updated limit in the sentence where shown |

The middle row is a control. Only changed observations need intent. Record downstream paths that disappear.
For a pure placement change use an empty intent.

## What to return

Show the owner of each changed rule and why it belongs there. Give the comparison command, base and candidate,
bounds, case counts, changed answers, shortest reproductions found and unresolved gaps. A finite walk says
what happened for the situations it distinguishes. Check effects outside it separately. An unexplained delta,
missing witness, unstable result or incomplete walk cannot certify a refactoring.

For a new project check, put the command, intent location and a short example in the project's usual
developer guidance, such as AGENTS.md.
Keep its implementation in the project's language and test stack. This plugin ships no runtime.

## Design background

[Aggregate Design Canvas](https://github.com/ddd-crew/aggregate-design-canvas),
[Good names are skin-deep](https://blog.ploeh.dk/2020/11/23/good-names-are-skin-deep/),
[Encapsulation in Functional Programming](https://blog.ploeh.dk/2022/10/24/encapsulation-in-functional-programming/).
