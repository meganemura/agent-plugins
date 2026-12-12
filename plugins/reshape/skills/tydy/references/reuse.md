# Reuse one calculation after the guard

Preview and reveal both show the distinct scores in ascending order. Only reveal must hide them
during voting. Share the calculation and leave the decision about when to run it with reveal.

## Starting point

Use the [scratch project](../SKILL.md#try-an-exercise). Both entry points take integer scores.

`lib/game.rb`

```ruby
class Board
  def preview(points)
    points.uniq.sort
  end

  def reveal(cards, voting)
    return [] if voting
    cards.uniq.sort
  end
end
```

`sig/game.rbs`

```rbs
class Board
  def preview: (Array[Integer] points) -> Array[Integer]
  def reveal: (Array[Integer] cards, bool voting) -> Array[Integer]
end
```

Check both entry points and make an early read observable. Run this probe before and after each write.

```ruby
require_relative "lib/game"

board = Board.new
cards = [5, 0, 2, 5].freeze
raise "preview" unless board.preview(cards) == [0, 2, 5]
raise "reveal" unless board.reveal(cards, false) == [0, 2, 5]
raise "empty" unless board.reveal([], false) == []
hidden = cards.dup
def hidden.uniq = raise("read during voting")
raise "leaked scores" unless board.reveal(hidden, true) == []
```

## 1. Extract the first occurrence

```sh
bundle exec tydy extract lib/game.rb:3-3 distinct_scores --checker steep
```

Check the private helper and its RBS, then repeat with `--write`. If the helper already exists,
start with the next step. The helper needs one required parameter and a single expression on one line.

## 2. Replace one matching statement

```sh
bundle exec tydy use-method 'Board#distinct_scores' lib/game.rb:12 --checker steep
```

The insertion shifted the duplicate from line 8 to 12. Select a whole statement outside blocks
in another instance method of the same class and file. Each read of the parameter must correspond
to the same local. Replacing two calls to `iterator.next` with one argument would consume fewer items.

Expect one edit to `distinct_scores(cards)` after the guard. The calls must reach the same
declarations with matching receiver and result types. If the same spelling reaches different readers,
keep the calculations separate. Repeat with `--write` and check the probe. A helper with a wider
declared return type can pass planning and fail the write. On exit 3 verify the original line is back.
