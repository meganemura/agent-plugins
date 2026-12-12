# Building the dialect check

Use the project's test runner, fixtures and assertions. Start with a table for one rule. A pure function
needs only inputs, answers and an independent expectation. Add a state walk when **history** changes the answer.
Keep fixtures and commands in short subject files. Keep traversal, comparison and reporting out of them.
Use deterministic code for the verdict. A model can suggest examples during design.

## 1. Choose the observations

For each subject, name the initial situations, actions and argument classes, observer, bounds and invariants.
Include attempts the domain can refuse. Separate impossible calls inside a typed module from input its public
adapter must reject. Here is a small slice of a revote check.

| Part | Example |
| --- | --- |
| Starts | A fresh voting story and a previously saved revealed story in round 4 |
| Inputs | Play as a member or a visitor, reveal, revote. Try no card, zero, two different numbers, `?` and coffee |
| State for future decisions | Phase, exact round, participants and which cards belong to whom in this round |
| Observations | Return value or refusal with payload, state after the call, visible hand per viewer, emitted jobs, rendered sentences |
| Invariants | A refusal leaves the story unchanged. A revote clears the current hand and retains prior estimates |
| Bounds | Two players, at most one play per player per round in this sample, rounds 1–4. Probe a repeat play separately |

These are example assumptions. Test the real project's rules. Compare observations even if the old and new
implementations share a bug. Independent assertions such as “a viewer cannot see another vote before reveal”
must pass on their own. Report pre-existing violations separately.

## 2. Walk without hiding differences

Start from a fresh fixture per trace or restore a verified snapshot. Use an explicit queue and stable action
order. For a first bounded implementation, enumerate traces up to the declared depth, without merging states.
For a larger state space, use the following optimization only when the state key is justified.

1. Take the next reachable state and its trace. Try every declared action and argument combination, each on
   a fresh copy. Capture the complete answer and check invariants after each step, including failures.
2. Record one row per subject, start, situation, action and arguments. Keep a trace alongside it for replay.
   A row contains the **full** result, next situation, effects and visible text. Compare reason identifiers
   and payloads separately. Treat unexpected exceptions as failures, even if both versions raise them.
3. Enqueue successors within bounds. Merge visits only when the key preserves the possible next actions,
   observations and successor keys for each action. Challenge that assumption with different histories
   reaching the same key. On conflicting answers show both traces, refine the key and rerun. If uncertain,
   keep separate traces. Never overwrite a conflicting row.
4. Count visits, actions, excluded successors and maximum depth. A declared finite boundary limits the claim.
   Hitting an emergency time or space limit, skipping an input or generating zero rows is **incomplete**.

**Example of a bad key.** With `round=1|2+`, the first visit to round 2 can hide a refusal in round 3.
Distinguish 2, 3 and 4 on **both** sides of a limit of 3. Check threshold minus one, threshold and threshold
plus one, including histories that cross the threshold. Two equal card counts can also mean agreement or
disagreement. A count alone loses the values needed by the next reveal.

Keep the clock, randomness, locale, ordering and IDs controlled. Preserve meaningful identity and ordering.
Use isolated test storage and capture outgoing effects. A rolled-back database transaction can leave in-memory
objects changed and omit commit callbacks. Reload or reconstruct fixtures. Exercise commit-time behavior in
a separate isolated test that really commits. Check relevant concurrent operations with controlled interleavings.

## 3. Compare a common set of questions

- Name both revisions or snapshot digests. Run the same observer and fixtures against each in isolation.
  For uncommitted changes the base can be HEAD. For branches use the agreed base. For a split pass the two
  trees explicitly. Use the union of old and new commands, cases and locale keys. If representations differ,
  keep adapters small and check them on known answers. A broken adapter makes the comparison incomplete.
- Run each side twice without caches. Compare sorted rows by key, ignoring the discovery path when a valid
  state key is used. If using traces, key by start and action sequence. Keep a short reproducing trace for
  each difference. Replay it on both sides and reduce it while preserving the same discrepancy.
- Distinguish a missing command, an unreachable state and a failed observation. Allow an explicit absence
  only for a verified addition or removal. For changed reachability, show the first changed transition and
  the affected descendants. Group descendants only when every path to them is accounted for by the intended
  change. Otherwise report them individually. Check persisted legacy states as separate starts.
- Require a specific intent for each changed field, including reason, text and effect. Match both old and new
  values. Reject unused intent and ambiguous matches. A broad `ok → refuse` must not hide the wrong reason.
  Keep intent, accepted exceptions and new vocabulary scoped to the comparison. Do not reuse them on the
  next change.
- Cache only after a stable cold run. Include code, test harness, subject definitions, configuration,
  dependencies, fixtures, locales, runtime and bounds in the key. Re-evaluate intent on each run. Invalidate
  conservatively when dependencies are dynamic.

### Example report

For a lower round limit, this output shows a real discrepancy even though the intended refusal arrived.
Run a separate control one round below the limit.

```text
Room, revealed, round 3, revote
  replay     start round 3 voting → play 5 → reveal → revote
  before     ok, voting, round 4, hand empty, jobs [open_voting]
  expected   refuse too_many_rounds, revealed, round 3, hand [5], jobs []
  observed   refuse too_many_rounds, revealed, round 3, hand [5], jobs [open_voting]
  fail       unexpected job open_voting on refusal
```

## 4. Keep words and structures honest

- Collect reasons from declarations or source as well as observed answers. For a new word show its meaning,
  the closest existing word and an example that tells them apart. For an old word newly paired with a known
  fact (a poker-only refusal in a contest), require an explanation even inside an intended change.
- For every supported locale, check the exact key with fallback disabled, then render with representative
  interpolation and plural values. A missing key, placeholder or empty sentence fails. Compare the actual
  sentences. Check dynamic and unobserved reasons explicitly or list the gap.
- When a person chooses a rename, preview references in code, tests, subjects, translations and intent.
  Verify the diff using an explicit old-to-new mapping. Include persisted and external names in compatibility
  planning. Apply in isolation so an unsuccessful rename cannot disturb unrelated edits.
- If the check assumes a single transition writer, verify that assumption. Inspect assignments, generated
  writers, bulk updates and direct SQL. Use the project's parser where possible and flag unsupported paths.
  A private method or an enum alone cannot enforce a database invariant.

## 5. Test the check

On a clean scratch copy, run the unmodified tests and comparison first. Change one expression at a time on
modified domain lines, including lines claimed to preserve behavior. Try a flipped comparison, negated guard,
swapped reason or omitted write. Run focused tests first, then compare surviving variants against the
**unmutated candidate** with no allowed differences. Restore the copy between trials.

Record the input and the observation that caught each fault. For a survivor, add a missing input or assertion,
or document why no supported input can distinguish it and have a person review that claim. Record unsupported
lines, invalid edits, timeouts and unrelated failures separately. None counts as a detected behavior change.

| Trial | Expected result |
| --- | --- |
| Unchanged tree, repeated cold runs | Identical, nonempty rows and no stale intent |
| One additional refused case without intent | Exact changed answer and reproducing input |
| Same change with precise intent | Pass, unchanged neighbor still checked |
| Extra intent with no matching change | Fail and name the unused line |
| Wrong reason under an otherwise intended refusal | Fail with both reasons |
| New reason without a definition | Show nearest words and ask for meaning |
| Existing word used in a new context | Show the new pairing |
| One locale missing a key, fallback still available | Fail for that locale |
| State written outside the assumed writer | Report the file and line or mark coverage incomplete |
| Off-by-one surviving all tests and observations | Report the surviving edit and missing boundary |
| Unexpected exception, missing probe or timeout | Fail or mark incomplete, never count as a refusal |
| Histories with different next answers sharing a key | Show both histories or keep the traces distinct |
| Same return value, extra job on commit | Show the extra job |

Expose one command with nonzero status for a failed or incomplete check. Write the same actionable summary
to the project's usual test report location. Include counts, bounds, elapsed time, changed rows, traces,
fault results and unverified paths. Keep the acceptance cases with the project.

## Sources

[Hypothesis state machines](https://hypothesis.readthedocs.io/en/latest/stateful.html),
[TLC state constraints](https://github.com/tlaplus/tlaplus/blob/master/toolbox/org.lamport.tla.toolbox.doc/html/model/spec-options-page.html),
[Mutation Analysis](https://www.fuzzingbook.org/html/MutationAnalysis.html) and
[Exploring Pseudo-Testedness](https://github.com/PseudoTested/icsme-2024-replication-package).
