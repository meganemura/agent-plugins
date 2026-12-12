# Give voting its own type and check the fallback

Voting and chat currently accept the same three symbols. Tomorrow voting may gain a state that
chat should never accept. Separate the signatures now. Keep the values and labels unchanged.

## Starting point

Use the [scratch project](../SKILL.md#try-an-exercise) with handwritten RBS. Neither the alias
nor the signatures are published. Both board methods are in use.

`lib/game.rb`

```ruby
class Board
  def vote_label(state)
    return "finished" if state == :closed
    case state
    when :open then "vote"
    else "on hold"
    end
  end

  def chat_open?(state)
    state == :open
  end
end
```

`sig/game.rbs`

```rbs
class Board
  type status = :closed | :open | :paused
  def vote_label: (status) -> String
  def chat_open?: (status) -> bool
end
```

Run the probe before and after each step. The first row exercises the guard, the last the fallback.

```ruby
require_relative "lib/game"

board = Board.new
[ [:closed, "finished", false], [:open, "vote", true], [:paused, "on hold", false] ].each do |state, label, open|
  raise "wrong vote label for #{state}" unless board.vote_label(state) == label
  raise "wrong chat status for #{state}" unless board.chat_open?(state) == open
end
```

## 1. Find symbols without a literal branch

```sh
bundle exec tydy fill-case lib/game.rb:4
```

Select the `case` line in a file Steep checks. This query needs a finite set of symbol literals at
the subject and literal symbols in every `when`. A broad `Symbol` or a computed condition can block it.
It rejects `--write`. All three commands in this exercise use Steep directly and reject `--calls`.

With Steep 2.1.0 the query exits 0 and reports `missing: [":closed", ":paused"]` and `complete: false`.
Read the guard. Only `:paused` reaches `else`. Adding a branch could repeat a comparison or make the
fallback unreachable. Keep any new behavior in a separate patch.

## 2. Expand the shared alias

If voting and chat will always share one concept and only its name is unclear, consider
`rename-type` instead. Here a rename would still tie both signatures to one declaration.

```sh
bundle exec tydy inline-type Board::status
```

Inspect both uses and the deletion of the alias, then repeat with `--write`. Check resolved names,
parentheses and any edited Ruby type comments. Check explicit Steep type arguments (`# $`)
and type parameter bounds for the old name. If the project uses rbs-inline, regenerate signatures
and check that imported names still resolve. Keep public, recursive and generic aliases. If a
generated or unchecked signature refers to the alias, resolve that dependency before retrying.

```sh
bundle exec tydy fill-case lib/game.rb:4
```

With the literal union written out, this run reports only `":paused"`. Steep can narrow the
subject past the guard here. The Ruby file and both answers for every input should be identical.

## 3. Name only the voting input

```sh
bundle exec tydy extract-type sig/game.rbs:2:21 voting_state
```

Re-read the file after inlining. Line 2, column 21 is the first `:` of `:closed` in the voting
signature. Count both from 1. Choose a fresh lowercase name and a one-line type that needs no
method type variables. The two edits define `voting_state` under `Board` and replace that one union.
The `candidate` at line 3, column 21 belongs to chat. It stays a literal union. Candidate positions
refer to the plan's input, so the new declaration will shift them.

After reviewing the plan, repeat the extraction with `--write` and check both signatures.

```sh
bundle exec tydy fill-case lib/game.rb:4
```

The alias brings `":closed"` back into the report on this version. The probe still sees
`"finished"`. Use the report to choose cases to test and preserve the early return.
