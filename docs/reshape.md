# reshape design record

The plugin helps a reviewer answer two questions. Where does this rule live? Which observable answers
changed? The three skills share examples so that the second question can be asked of the first.

- [domain-dialect](../plugins/reshape/skills/domain-dialect/SKILL.md) starts with ownership, then names,
  then observable answers. Its [check guide](../plugins/reshape/skills/domain-dialect/references/check.md)
  is for projects that need a repeatable comparison.
- [`/reshape:tydy`](../plugins/reshape/skills/tydy/SKILL.md) turns a proposed design into small Ruby
  edits. It consults `/tydy:tydy` for individual operations and checks the caller’s contract after each one.
- [shape-first](../plugins/reshape/skills/shape-first/SKILL.md) works back from a finished change.
  The first patch must preserve observed behavior, the second must explain each change and the pair must
  reproduce the original work. The project decides what requires review.

## How does a new tydy operation reach reshape?

The [marketplace](../.claude-plugin/marketplace.json) takes the `skills` directory from
`meganemura/tydy` on `main` and exposes only [`./tydy`](https://github.com/meganemura/tydy/tree/main/skills/tydy).
The [reshape manifest](../plugins/reshape/.claude-plugin/plugin.json) depends on that entry. Claude Code
can update the guide independently using its Git revision. An installed guide is a snapshot. The
project's locked gem can be older or newer, so check its CLI before using a command.
At `7480522` the upstream README links to separate command and refusal guides. The gem's
file list includes the README and `docs/calls.md` but omits those guides. Use the installed
skill for guidance and the local CLI to check a plan even when a README link is unavailable.

Maintain command syntax, constraints and example output alongside the CLI in tydy. Change reshape when
the integration, a design decision or a caller check changes. For example, making a keyword mandatory
can preserve every call inside the checked project while breaking a client that omitted the argument.
That client belongs in the review even if the tool reports `checked`.

We tested a fresh install and an upgrade from reshape 0.4.0 with Claude Code 2.1.346. Updating
`tydy@meganemura` alone from `84ba3bd` to `490bb2f` brought in the new module extraction guide.
The installed skill matched the upstream file byte for byte. The [installation test](../test/tydy_plugin.test.mjs)
checks the dependency and opens the topic guides linked from the installed skill. Resolve those links
relative to the upstream skill. The exercises in reshape live in a separate `references/` directory.

## Why distinguish replay, comparison and proof?

A script that consistently changes `>= 3` to `> 3` is perfectly reproducible. A type checker can accept both.
One example at exactly 3 distinguishes them. In contrast, replaying the two patches and comparing the final
files can catch a forgotten migration or test that a behavioral probe never exercises.

The table separates evidence from the choices made for this plugin. The figures come from published
project results and replication artifacts. The counts from CSVs below were recalculated from the linked
versions. The original studies were not rerun.

| Source and scope | Observation | Choice in reshape |
| --- | --- | --- |
| Silva et al., [RefDiff evaluation](https://github.com/aserg-ufmg/RefDiff/blob/889b0bfbf2c18726d44f077371966606232cca0b/README.md#evaluation) | The authors report 96% precision and 80% recall for detecting refactorings against 3,248 Java instances. This measures recognition of edits. | Record what a tool recognized or replayed separately from what clients observed. |
| [RefactoringMiner purity check](https://github.com/tsantalis/RefactoringMiner/blob/master/documentation/purity.md) and [PurityChecker evaluation](https://github.com/pedramnoori/PurityChecker/blob/a57365c3b953b021ee26a1afd7dfbe629adc4c8e/README.md#current-precision-and-recall) | Even a separate classifier for overlapping edits reports weighted precision 98.57% and recall 87.61% on its 452-case Java testing set. These results do not estimate Ruby or TypeScript safety. | Compare the intermediate version to the original. Keep unresolved calls, public contracts and effects visible. |
| [An Empirical Study on Refactoring-Inducing Pull Requests](https://github.com/flaviacoelho/riprs-reproduction-kit) | In the stratified Apache sample, reviewers' comments were linked to refactoring edits in 133 of 228 PRs by the authors' counting rule. This is a selected sample of reviewed PRs. It cannot establish the effect of skipping review. | A tool's classification cannot grant merge permission. Provide a short reviewable account of the operations even for a mechanical patch. |
| Maton, Kapfhammer and McMinn, [Exploring Pseudo-Testedness](https://github.com/PseudoTested/icsme-2024-replication-package), ICSME 2024 | Across 27 subjects, 578 of 7,163 covered methods were classified as pseudo-tested under the study's extreme mutations. The study excluded some tests, including parameterized tests. | Challenge assertions with a wrong reason, omitted effect and threshold error. A passing test that executed a line can still miss its result. |
| [To Kill a Mutant](https://github.com/spideruci/MutationKills/tree/7865be4b63a8103435ddb5850d93eceb76bcbd51), ISSTA 2023, and [Mutation Analysis](https://www.fuzzingbook.org/html/MutationAnalysis.html), The Fuzzing Book | The study distinguishes failure causes and reports potential flakiness in timeout and memory labels. The book demonstrates a mutation that has no observable effect. | Identify the assertion or observation that detected each fault. Keep equivalent changes, infrastructure failures and timeouts separate. |

### How to reproduce the two counts

1. Group the Apache [manual annotations](https://github.com/flaviacoelho/riprs-reproduction-kit/blob/d75f4974a61ba44cbda6d41a5bc5e6ef65086e1d/Step5/output/output_spreadsheet.csv)
   by `pr_url`. Count groups with at least one `covered_refactoring_flag` equal to `TRUE` or `VERDADEIRO`
   ignoring case, as in the [analysis script](https://github.com/flaviacoelho/riprs-reproduction-kit/blob/d75f4974a61ba44cbda6d41a5bc5e6ef65086e1d/Step5/utils/summary_qualitative.py).
   Trimming trailing spaces adds one group. The conclusion does not depend on that coding choice.
2. In the [ICSME class summary](https://github.com/PseudoTested/icsme-2024-replication-package/blob/98270a01e39b709cf1337dc14bcf84dff583ac07/output-data/1-class-summary-data.csv),
   count distinct `Subject Name` and sum `Methods # pseudo` and `Methods # cov` across classes. These are
   pooled counts. The fraction is neither an average across projects nor a predicted defect rate.

## How the reading changed the workflow

### Shape and review

- Kent Beck's *Tidy First?* separates structural work and behavior. Ellnestam and Brolund's *The Mikado
  Method* orders dependencies from the leaves. This plugin starts from a working solution and subtracts
  behavior. [Google's Small CLs](https://github.com/google/eng-practices/blob/master/review/developer/small-cls.md)
  keeps related tests with a self-contained change. Review one rule with its evidence, even when that
  takes more lines than moving its tests elsewhere.
- [GitHub Scientist](https://github.com/github/scientist) compares observations including exceptions.
  [Defects4J](https://github.com/rjust/defects4j) documents reproducibility problems with flaky tests,
  runtimes and time zones. Use isolated copies, repeat cold runs and compare errors as well as values.
- [Strong Migrations](https://github.com/ankane/strong_migrations#renaming-a-column) separates adding,
  dual writing, backfilling, switching reads and removal. Schema changes affect old readers even when
  all current tests pass. Keep compatibility and rollback visible.

### Ownership and vocabulary

- The [Aggregate Design Canvas](https://github.com/ddd-crew/aggregate-design-canvas) asks which invariants
  the owner can actually enforce and where contention arises. Mark Seemann's
  [Good names are skin-deep](https://blog.ploeh.dk/2020/11/23/good-names-are-skin-deep/) and
  [Encapsulation in Functional Programming](https://blog.ploeh.dk/2022/10/24/encapsulation-in-functional-programming/)
  connect placement with the contract a caller can rely on. A domain verb alone cannot protect an invariant.
- The [linguistic antipattern catalog](https://github.com/Linguistic-Antipatterns/linguistic-antipatterns.github.io/blob/d0d3c475b443a1d4ddf42b5e7c2aed34cb72d665/content/antipatterns/unexpected_effects.mdx)
  shows how clients come to rely on hidden writes. Compare effects before relocating a query. Preserve
  a forwarding layer that owns a real contract, such as translating a storage exception into a retry.
- Alexis King's [Parse, don’t validate](https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/)
  and Seemann's [Easy domain modelling with types](https://blog.ploeh.dk/2016/11/28/easy-domain-modelling-with-types/)
  motivate returning a checked card and excluding waiting from revealed outcomes. The language references
  link to the Ruby, Rails and TypeScript semantics that limit those guarantees.

### Testing a model

- David MacIver's [Rule Based Stateful Testing](https://github.com/HypothesisWorks/hypothesis/blob/37cfe93d1514402bfe6126573fc9138247489ff4/website/content/2016-04-19-rule-based-stateful-testing.md)
  and the [Hypothesis examples](https://github.com/HypothesisWorks/hypothesis/blob/37cfe93d1514402bfe6126573fc9138247489ff4/hypothesis/docs/stateful.rst)
  illustrate chaining actions and checking invariants. [TLC's state constraints](https://github.com/tlaplus/tlaplus/blob/308bdb6df1b3f4e3cea97d274c9624d41c70d884/toolbox/org.lamport.tla.toolbox.doc/html/model/spec-options-page.html)
  illustrate how a bound stops further exploration. Name the excluded histories. A deterministic walk is
  exhaustive only within a justified finite model.
- Zeller's [Reducing Failure-Inducing Inputs](https://www.debuggingbook.org/html/DeltaDebugger.html)
  explains how to remove steps while preserving the same failure. Report a short replayable sequence.
  A sequence from which no single step can be removed may still have a shorter alternative.

## Local evidence and limits

An earlier Rails trial recorded a 43-line change with 13 lines left for review. In a separate 30-line
change, ordinary tests passed after two reasons were swapped. The comparison found the swap in 503 cases.
Two earlier checks each took under 30 seconds on the example Rails app and detected three planted faults.
The original trials also missed a middle element and a threshold reached only after a longer history.
These historical examples from the original skills motivate the fault probes. They have no reproducible
benchmark here and do not predict a review saving.

### Rehearse a split

We used the [TypeScript example](../plugins/reshape/skills/domain-dialect/references/typescript.md) in
disposable copies to try the three-tree workflow. This is a manual exercise, separate from the automated tests.

1. For `before`, set `MAX_ROUNDS` to 4. For `reshaped`, extract the comparison in `revote` into
   `atRoundLimit(story: Story)`, keeping the limit at 4. For `finished`, lower the limit to 3.
2. Compile all three under strict checking. Run each twice with a revealed story in each round from 1
   through 4 and a single estimate of 5. Compare refusal reasons and both translations. On success, check
   that the new hand is empty, history survives and the previous outcome is absent. Check input immutability.
3. We saw no differences on the first patch. On the second, round 3 changed from success to refusal and
   the refusal in round 4 changed its text in both locales. The two patches applied in order reproduced the
   target files byte for byte. A separate `>=` to `>` fault in the extraction still compiled and was caught
   only by round 4. This supports a `checked` verdict for the four inputs.

### Exercise the language references

Run `node --test test/reshape.test.mjs` with the [documented tools](../README.md#test). The tests extract
code from Markdown, compare all 820 ordered hands of zero to three cards over nine faces against an independent
table of expectations, and exercise the commands. An all-`?` hand previously caused a Ruby exception and a
TypeScript split with infinite endpoints. Both now say `unsure`. SQLite exercises actual Active Record writes
and rollback. It cannot validate another database's locking guarantees. These tests exercise the examples.
A project still needs its own comparison and fault trials.

To challenge the reference tests, make each edit separately on a disposable copy. These five trials failed
as expected during development.

| Change | Witness |
| --- | --- |
| TypeScript, replace the round guard `>=` with `>` | A revealed round 3 incorrectly opens round 4 |
| TypeScript, spread the entire revealed room into the next voting room | The serialized object retains the old outcome |
| Rails, load all estimates regardless of round | A prior vote unlocks reveal in an empty round |
| Ruby, return waiting whenever points are empty | A single `?` gets the wrong decision and sentence |
| Rails, replace `already_revealed` with `voting_closed` | The second reveal gives the wrong reason |

### Check a Ruby refactoring through the caller

The [tydy integration test](../test/tydy_examples.rb) exercises eleven small projects extracted from
Markdown. We used Ruby 3.3.6, [tydy revision `cf294d9`](https://github.com/meganemura/tydy/commit/cf294d96b7948f859b670fed4896e79c1636fff9),
Steep 2.1.0 and RBS 4.3.0. Each scenario starts from a fresh directory. Run the probe before the
first operation and after every step, including refusal.

| Sequence | Observation outside the type checker |
| --- | --- |
| Extract → move → inline local | The room still checks voting first. A vote from an earlier round cannot unlock reveal. Story gains a public predicate |
| Expose a symbol proc → reject a collision → rename the predicate → keep the helper | The timed story still uses the round rule. The export keeps the `"flags"` key, order and duplicates |
| Inspect a routed action → decline the rename → extract its decision | Dispatch through `/reveal` still reaches a public action. The closed-room guard still wins when there are no cards |
| Rename parameter → make it a keyword → inspect `fits` | The board still credits the player. The only suggested replacement credits the room. An old positional caller raises `ArgumentError` |
| Locate the reader → compare a delegate with an interface | The round gains no new public method. The proposed interface would let the board count all six cards in a deck as votes |
| Bypass one forwarding call with `inline-call` | A downstream override doubles the score. Only preview loses the multiplier, even though the wrapper and RBS stay intact |
| Label one Data constructor call | The round and score stay in the right fields. A positional constructor call still produces the same vote |
| Split the second assignment → extract → use the helper | The extension still reports no scoring hook. Both callers sort and deduplicate. Reveal keeps zero, drops unanswered cards and skips the fetch during voting |
| Compare wrappers with passing a whole vote | Hidden votes stay unread. A visible vote supplies the round before the points. A missing round prevents the second read |
| Move constant → delete class → make the predicate a class method | Round 2 still allows another vote. Rounds 3 and 4 still settle |
| Inspect cases before and after inlining and extracting an alias | The guard still handles `:closed` and only `:paused` reaches the fallback. The alias changes which values `fill-case` reports on this version of Steep |

The [limit exercise](../plugins/reshape/skills/tydy/references/limit.md) adds a reader before
`Round` in two trial plans. An immediate read blocks the move. A method in the same position
produces an assumption about its first call. The test checks the reader location and leaves
both plans unapplied. Only the original project goes through the move and deletion.

In the [rename exercise](../plugins/reshape/skills/tydy/references/rename.md), we tried two unsafe
renames in separate copies with revision `07e3e1a`. Both reported `proven` and passed
Steep. Calling `at_limit?` reached the timer on a timed story, changing the third flag from true
to false. Renaming the private helper changed the exported key from `"flags"` to `"round_flags"`.
Revision `94065c6` refuses both plans.

We then defined the subclass entirely in the extension outside the Steepfile, with no RBS entry.
On `94065c6`, `refs` still reported `complete: true` and the shorter rename reported `proven`.
The third flag changed again. On `7480522` the same extension makes `refs` report
`complete: false` and blocks the rename. The integration test checks both outcomes on a separate
copy and verifies that the refusal leaves the files intact. Keep the `TracePoint` check for
receivers the project cannot see. On round two both predicates return false.

The upstream [Lean experiments](https://github.com/meganemura/tydy/blob/7480522919750d10507f928f8b14f779e8c3c87d/verification/rename/README.md)
cover specific rename and local split scenarios under explicit assumptions. The CLI does not
run Lean. The [reuse exercise](../plugins/reshape/skills/tydy/references/reuse.md) splits a
local in a method taking a hash, a round and a boolean. This is outside the separate file
verifier's single-string input contract. We check the resulting calls and the board's behavior.

For the [visibility exercise](../plugins/reshape/skills/tydy/references/visibility.md) we tried
each suggestion in its own copy. Both passed Steep and the caller probe. Moving the reads
above the guard in another copy also passed Steep and still displayed `"?"`. The probe caught
the early read. The integration test checks the suggestions and keeps the original files intact.

In the [route exercise](../plugins/reshape/skills/tydy/references/routes.md), `refs` reports a complete
result with an assumption about `rooms#reveal`. The ordinary rename plan succeeds but leaves that
string unchanged. A probe that starts with the URL caught both a missing and a private action in
separate trials. In Rails, use an actual request to cover route recognition and dispatch.

In the [keyword exercise](../plugins/reshape/skills/tydy/references/keyword.md), we tried the only
`fits` candidate in a separate copy. Steep accepted it. The probe caught a vote credited to West
instead of Aki. If `Room#record` is public, the signature change also needs review.

The [cards exercise](../plugins/reshape/skills/tydy/references/cards.md) checks the suggested
interface in a second copy. Steep stops rejecting the deck. The call on line 15 moves from a
reference to a blocker in `refs 'Round#cards'`. Keep the original sites when reviewing a wider
contract so you can follow each one across the change.

The [wrapper exercise](../plugins/reshape/skills/tydy/references/inline-call.md) runs a subclass
in a separate Ruby process, as a downstream client would. After a `checked` write, the ordinary
board still passes. The client's preview drops from 20 to 10 while its report stays at 20.
These exercises use plain Ruby.
Rails callbacks, external clients and database concurrency need project-specific checks.
