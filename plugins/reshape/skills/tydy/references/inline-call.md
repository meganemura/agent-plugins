# Check who overrides a forwarding method

A board now calls the sum of its cards a score. The public `total` method forwards to `score`.
Try the shorter path in preview while leaving reports and clients of `total` alone.

## Starting point

Use the [scratch project](../SKILL.md#try-an-exercise). Perform the trial write only in this
disposable copy.

`lib/game.rb`

```ruby
class Board
  def score(cards) = cards.sum
  def total(cards) = score(cards)

  def preview(cards)
    total(cards)
  end

  def report(cards)
    total(cards)
  end
end
```

`sig/game.rbs`

```rbs
class Board
  def score: (Array[Integer] cards) -> Integer
  def total: (Array[Integer] cards) -> Integer
  def preview: (Array[Integer] cards) -> Integer
  def report: (Array[Integer] cards) -> Integer
end
```

Run this probe before and after the edit. It exercises both callers on an ordinary board.

```ruby
require_relative "lib/game"

board = Board.new
[ [[], 0], [[5, 0, 5], 10] ].each do |cards, expected|
  cards.freeze
  raise "preview" unless board.preview(cards) == expected
  raise "report" unless board.report(cards) == expected
end
```

## 1. Check an external extension

A customer doubles the score by overriding the old method. From the scratch root, pass this code
to `bundle exec ruby -r./lib/game -` on standard input before and after the trial. It models a
downstream project the checker cannot see. Keep any subclasses in the actual project in scope.

```ruby
class DoubleBoard < Board
  def total(cards) = super * 2
end

board = DoubleBoard.new
cards = [5, 0, 5]
p [board.preview(cards), board.report(cards), board.total(cards)]
```

All three results start at 20. If a known override blocks the plan in your project, preserve the
forwarding call.

## 2. Bypass the wrapper at one call

```sh
bundle exec tydy inline-call 'Board#total' lib/game.rb:6 --checker steep
```

Expect one edit in `preview`, from `total(cards)` to `score(cards)`. Check that the wrapper,
`report` and the signatures stay intact. Repeat with `--write` in the scratch copy. Run Steep,
the ordinary probe and the customer's code again.

The write reports `checked` and the ordinary board still passes. The customer now sees
`[10, 20, 20]`. Preview bypasses the override even though the old method is still public.
Discard this trial. If overrides are supported, keep the call through `total`. If the intent
is to change how preview scores cards, put the changed expectation in the behavior patch.
