# Label one Data constructor call

A board accepts the score first, but a vote stores the round first. Both values are integers.
Make the order visible at construction. Keep the board's arguments and both forms of `Vote.new`.

## Starting point

Use the [scratch project](../SKILL.md#try-an-exercise). A plain `Data.define` accepts positional
and keyword arguments. Confirm the order against the member tuple and both constructor signatures.

`lib/game.rb`

```ruby
class Board
  Vote = Data.define(:round, :points)

  def record(score, current_round)
    Vote.new(current_round, score)
  end
end
```

`sig/game.rbs`

```rbs
class Board
  def record: (Integer score, Integer current_round) -> Vote

  class Vote < Data
    attr_reader round: Integer
    attr_reader points: Integer
    def self.new: (Integer round, Integer points) -> instance
                | (round: Integer, points: Integer) -> instance
    def self.members: () -> [ :round, :points ]
  end
end
```

Use distinct numbers so a swap is visible. Exercise an old direct caller as well.

```ruby
require_relative "lib/game"

board = Board.new
[ [5, 2], [0, 3] ].each do |score, number|
  vote = board.record(score, number)
  raise "swapped fields" unless vote.to_h == { round: number, points: score }
  raise "positional caller" unless Board::Vote.new(number, score) == vote
end
```

## Label the call

```sh
bundle exec tydy data-keywords lib/game.rb:5 --checker steep
```

Select one parenthesized constructor on a constant with explicit positional arguments. Expect two
`keyword` edits on line 5. Check the member names, order and types even when every argument has the
same type. A splat, a custom constructor, a reopened class or conflicting overloads can block the plan.

Repeat with `--write`. Look for `Vote.new(round: current_round, points: score)` and unchanged RBS.
Check that argument expressions still run once each in their original order. Run the probe again.
If the goal is to require keywords from callers of an ordinary method, [plan that API change separately](keyword.md).
