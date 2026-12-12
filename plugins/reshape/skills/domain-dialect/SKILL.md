---
name: domain-dialect
description: Build, for one project, a deterministic check that keeps the app's domain dialect whole while agents change it - what each aggregate says back (done, refused with a reason, a decision, the sentence a person reads) in every situation a person can tell apart. This skill ships no script. It says how to write the project's own, and how to prove it works. Use when a project has no such check yet, when you add an aggregate or rule object to it, and before and after any change to the domain model.
---

# domain-dialect

A DSL invents a language. A domain language is what people say to each other. Between them is the dialect: the
programming language and the framework stay exactly as they are, and the app says its domain in their grammar.
In Rails a command is a method that raises when it refuses and so ends in `!`, a refusal is an error that carries a reason, a reason is a symbol with
a sentence in each locale, a state moves through one table. Nothing new to parse, and still every word is the
domain's: a room says `ok`, `refuse:voting_closed`, `agreed on 5`, and a sentence a person reads.

A change made by an agent is safe when the dialect changed only where the change meant it to. Tests sample the
dialect. This check states all of it, by running the app.

## Speak the host's grammar

- Place before words. Each rule lives with the thing that holds its facts, and a caller asks that thing one
  question. A domain word on the wrong object reads well and tells the reader nothing: they still open the
  next file to learn the rule. See "Why placing comes first" below.
- Put a domain word where the language or the framework already has a slot for it: a method name, a symbol, an
  enum value, a locale key, a table of transitions, a value object. Do not build a mini-language, a
  configuration format, or a layer of metaprogramming to hold it.
- One meaning takes one form. If refusals are symbols on one error class, the next refusal is one too.
- The subject files of the check follow the same rule: plain code of the host language that reads as a
  sentence, with no mechanism in it.
- When the framework's grammar and the domain disagree, the domain's word wins the name and the framework keeps
  the shape (`reveal!`, not `update_status`).

How to write code in the dialect, with the forms each language already has and the names to avoid:

- Ruby and Rails: [references/ruby-rails.md](references/ruby-rails.md)
- TypeScript: [references/typescript.md](references/typescript.md)

Read the one for the project before you write or review domain code. In another language, make the same
table first: what you want to say, and the form the language already has for it.

### Why placing comes first

- Data and the behavior that works on it change together, so they sit together (Fowler,
  [TellDontAsk](https://martinfowler.com/bliki/TellDontAsk.html), who adds that an object that answers a
  question is fine: the aim is the placing, not a ban on queries). Larman's Information Expert says the same
  as a rule for assigning a responsibility, and Feature Envy in Fowler's Refactoring is its smell.
- A name must hide more than it costs to learn. A class or method with little behind its interface is shallow,
  and a pass-through method is a red flag
  (Ousterhout, [Modular Design](https://web.stanford.edu/~ouster/cgi-bin/cs190-winter18/lecture.php?topic=modularDesign)).
- A wrong abstraction costs more than the duplication it removed: it gathers parameters and conditionals
  until nobody can follow it, and the way out is to inline it back
  (Metz, [The Wrong Abstraction](https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction)).
- A name that says something other than what the code does is a known defect of its own kind (Arnaoudova,
  Di Penta and Antoniol, "Linguistic antipatterns", Empirical Software Engineering 21, 2016).
- In 395 releases of 30 open source projects, classes with code smells changed and failed more than classes
  without, and long chains of calls through other objects went with more faults
  (Palomba et al., [2018](https://link.springer.com/10.1007/s10664-017-9535-z)).
- More splitting is not more clarity. In an experiment with 99 professional developers, a design that spread
  control over many small objects took more time and gave more defects on average than one that kept it in
  one place, and only senior developers gained from it (Arisholm and Sjøberg, IEEE Transactions on Software
  Engineering, 2004). The other end hurts as well: two Blob or Spaghetti Code classes in one task made 133
  developers slower and less often right (Politowski et al., [2020](https://arxiv.org/abs/2009.02438)). So a
  command stays readable in one place, and a new object appears only where the domain has a thing with that
  name.

Nothing here is copied into a project. You write the project's own check, in the project's language and with its
own tools (in Rails: plain Ruby run through `bin/rails runner`, no new dependency), small enough to read in one
sitting. It must decide the same thing every time it runs on the same code: no model call, no clock, no random
order.

## What you build

1. **Subjects state how they speak.** One short file per aggregate or rule object, in the project's words, with no
   mechanism in it. For an aggregate: how a fresh one begins, each command a person can give (with the few
   arguments worth telling apart), what a person can tell apart about it (the *situation*, as words), and how it
   refuses (error to reason). For a rule object: a closed set of questions and its answer in words. Read as a
   sentence: "a Room can reveal; people tell apart kind, phase, ...; it refuses with a reason".
2. **The app is asked everything.** From each beginning, give every command in every situation reached, and
   record one line per (situation, command): `ok -> <next situation>`, `refuse:<reason>`, or `crash:<error>`.
   Two subjects in the same situation are asked once. Undo each command before the next (a database savepoint),
   so one process asks thousands of questions in seconds. A rule object is asked every question of its set.
3. **Before and after are compared.** Ask the same questions of the last commit (unpacked into a scratch copy,
   with the working tree's subject files) and of the working tree. Every line whose answer differs is a change
   to the dialect.
4. **The change states its intent first.** A small text file lists what the uncommitted change means to change,
   one line per part, as facts of the situation and command and the kind of answer before and after
   (`kind=poker phase=revealed move=revote : ok -> refuse`). A changed line outside every intent line fails. An
   intent line that covers no changed line fails. Lines of situations nobody can reach any more need no intent
   when a changed line in a situation both sides reach explains them; report their count. Without such a line
   they fail. Give the intent a way to say "this line did not exist" (a new command) and "any answer".
   Intent, new-word and accepted-slip lines belong to one change: say in AGENTS.md to empty them after a commit.
5. **Words are guarded.** The first token of an answer is a word of the dialect.
   - A word the last commit never said needs a line giving its meaning and how it differs from the nearest
     existing word. When you report it missing, list the words already said from the same situations.
   - A word said together with a fact it was never said with (a poker-only reason in a contest room) needs a line
     saying why it still means the same, or another word. Count only facts of the situation (kind, phase), not
     the command, and only values the last commit already had; otherwise every intended change trips it.
     Check this even when the change is inside an intent line.
   - A `crash` answer always fails.
   - Each reason the code can give has a sentence in every locale; a reason without one is a broken answer. Show
     a new word together with its meaning and its sentences, so a person can judge all three at once.
   - The name of a new word is a person's call. Offer one command that renames a word everywhere (code, locales,
     tests, intent) and fails unless every line is the line it was with the new name.
6. **The change's own lines are attacked.** In each line the change touched in the domain model, make one small
   slip at a time (a number off by one, a comparison turned, a condition negated, a symbol swapped for its
   neighbour) and require that a test or the recorded dialect notices. An unnoticed slip names what to add. A
   person may accept one with a written reason. Attack even when no answer changed. Run the tests first and ask
   the dialect only for slips the tests miss; skip the attack while other problems stand.
7. **Structure the dialect depends on is checked from the source.** If answers are only complete because state
   moves through one method (a transition table), parse the code and fail when anything else writes that state.
8. **The verdict is one command and one file.** The command prints each problem as one line that says what to
   do, and writes the same to a file inside the project (agents lose console output of long runs).

Tell the project's agents about it in AGENTS.md in a few sentences: state the intent first, prefer existing
words, run the tests and the check before finishing.

## Prove the check before you trust it

A check is done when it stops these, each tried on a scratch copy, and passes a clean tree:

| Seeded mistake | The check must say |
| --- | --- |
| Nothing changed | ok, in seconds |
| A command now refused in one more situation, no intent written | the changed lines, by fact |
| The same, with the intent written | ok |
| An intent line for something that did not change | remove the line |
| A new refusal reason with no meaning line | new word, and the nearest existing words |
| An existing reason used where it was never said | the word and the new place |
| A reason whose sentence was deleted from every locale | broken answer for that reason |
| State written outside its one method | the file and line |
| A changed line whose off-by-one no test and no answer notices | the slip and what to add |
| A command that raises an unexpected error | crash, with the situation |

Record the results of this table in the project (a short file), with the size of the dialect (situations,
lines) and the time of a full run.

## What goes wrong (learned by doing)

- The situation must include everything a person can tell apart that changes what happens next, and nothing
  else. Too little and real differences collapse; too much (ids, times) and the walk never ends. Cap unbounded
  counters in the situation's words (`round3+`).
- Start from two or three small beginnings, not one large fixture, and bound what grows (two people, two acts).
- A cap in the situation's words must sit above every threshold the code has. A change that adds a threshold
  ("three rounds at most") widens the words in the same change, or the new refusal is invisible: one agent's check
  told rounds apart as `1|2+` and saw a three-round limit only as two stray lines.
- Walk with an explicit stack, not recursion; nested savepoints get deep.
- A run that times out has decided nothing. Never count it as "noticed".
- Before attacking lines, run the tests on the untouched copy. A copy that already fails notices everything.
- Read and write as UTF-8 whatever the shell's locale (in Ruby: `Encoding.default_external = Encoding::UTF_8` at
  the top of every script); sentences are part of the dialect.
- Compare with the last commit using the working tree's subject files, so both sides get the same questions. A
  command the last commit does not have is no answer at all, not a crash.
- Keep answers by a hash of the app's content, and note which source files and which sentences each subject's
  run loaded. Then a change that reaches no subject is checked in a second, and only the subjects it reaches are
  asked again. Keeping answers by content is needed from the start (a full run is tens of seconds); the
  per-subject reach can wait until the check is correct.
- A rename also touches the check's own subject files; a failed rename puts every file back.
- Fine-grained intent lines become paperwork. One to three lines per change is the right size; the attack on
  changed lines gives the strictness.
- Agents given the same ticket agree on behaviour and disagree on names. Do not try to force a name by rule.
