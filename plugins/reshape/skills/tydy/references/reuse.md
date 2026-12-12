# Reuse one calculation after the guard

Preview and reveal both show the distinct scores in ascending order. Only reveal must hide them
during voting. Share the calculation and leave the decision about when to run it with reveal.

## Starting point

Use the [scratch project](../SKILL.md#try-an-exercise). Preview takes integer scores. Reveal
loads one round's cards and drops unanswered cards (`nil`) before computing the same result.

`lib/game.rb`

```ruby
class Board
  def preview(points)
    points.uniq.sort
  end

  def reveal(by_round, current, voting)
    return [] if voting
    cards = by_round.fetch(current)
    cards = cards.compact
    cards.uniq.sort
  end
end
```

`sig/game.rbs`

```rbs
class Board
  def preview: (Array[Integer] points) -> Array[Integer]
  def reveal: (Hash[Integer, Array[Integer?]] by_round, Integer current, bool voting) -> Array[Integer]
end
```

Run this probe before and after each write. The missing round in the last check makes an early
fetch raise `KeyError`. The other checks distinguish a zero from a missing score and a prior vote.

```ruby
require_relative "lib/game"

# An extension outside the Steep target checks for an optional scoring hook.
class Board
  def custom_scoring?
    !!defined?(rank_scores([]))
  end
end

board = Board.new
raise "unexpected scoring hook" if board.custom_scoring?
cards = [5, nil, 0, 2, 5].freeze
rounds = { 1 => [8], 2 => cards, 3 => [nil] }.freeze
raise "preview" unless board.preview([5, 0, 2, 5]) == [0, 2, 5]
raise "reveal" unless board.reveal(rounds, 2, false) == [0, 2, 5]
raise "no scores" unless board.reveal(rounds, 3, false) == []
raise "empty" unless board.reveal({ 2 => [] }, 2, false) == []
raise "read during voting" unless board.reveal({}, 2, true) == []
```

## 1. Name the values that can enter the shared calculation

```sh
bundle exec tydy split-local lib/game.rb:9 scores
```

Select the second assignment. The right side still reads the original cards. Expect
`scores = cards.compact` followed by `scores.uniq.sort`. Check the two edits and repeat
with `--write`. The fetch stays after the guard. Keep the original binding if a closure
can read it after another assignment. If the two values already have distinct names,
start with the extraction.

## 2. Extract the first occurrence

```sh
bundle exec tydy extract lib/game.rb:3 rank_scores --checker steep
bundle exec tydy extract lib/game.rb:3 distinct_scores --checker steep
```

Run the first plan and look for a refusal pointing to `probe.rb`. The extension checks
whether a scoring hook exists without ever calling it. Even a private `rank_scores` would
turn `custom_scoring?` from false to true. Keep that name free even if an older CLI accepts it.

Plan `distinct_scores` instead. Check the private helper and its RBS, then repeat only this
second command with `--write`. Run the probe again. If a suitable helper already exists,
skip extraction. It needs one required parameter and a single expression on one line.

## 3. Replace one matching statement

```sh
bundle exec tydy use-method 'Board#distinct_scores' lib/game.rb:14 --checker steep
```

The insertion shifted the duplicate from line 10 to 14. Select a whole statement outside blocks
in another instance method of the same class and file. Each read of the parameter must correspond
to the same local. Replacing two calls to `iterator.next` with one argument would consume fewer items.

Expect one edit to `distinct_scores(scores)` after the guard and the removal of missing scores.
The calls must reach the same declarations with matching receiver and result types.
If the same spelling reaches different readers, keep the calculations separate. Repeat with
`--write` and check the probe. A helper with a wider declared return type can pass planning and
fail the write. On exit 3 verify the original line is back.
