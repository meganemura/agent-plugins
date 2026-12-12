# Unblock a rename at a symbol proc

A board shows whether each story has reached its round limit. `done?` sounds as though the story was
completed. Rename the question to `at_round_limit?` and leave the existing limit of three alone.

## Starting point

Use a fresh scratch project with Steep checking `lib` and loading `sig`. In this exercise only the board
is a supported external interface. Before changing a real public method, check other consumers too.

`lib/game.rb`

```ruby
class Story
  def initialize(round)
    @round = round
  end

  def done?
    @round >= 3
  end
end

class Board
  def flags(stories)
    stories.map(&:done?)
  end
end
```

`sig/game.rbs`

```rbs
class Story
  @round: Integer
  def initialize: (Integer round) -> void
  def done?: () -> bool
end

class Board
  def flags: (Array[Story] stories) -> Array[bool]
end
```

Run this probe from the project root before the rename, after the refusal and after each successful write.
It observes the threshold, order, duplicates and the empty case through the same caller.

```ruby
require_relative "lib/game"

board = Board.new
stories = [4, 2, 3, 2].map { |round| Story.new(round) }
raise "empty board" unless board.flags([]) == []
flags = board.flags(stories)
raise "wrong flags #{flags.inspect}" unless flags == [true, false, true, false]
```

## 1. Read the refusal

```sh
bundle exec tydy rename 'Story#done?' 'at_round_limit?' --checker steep
```

The plan exits 1. It proposes edits to the definition and signature but reports
`&:done? calls the method by name` on line 13. Verify that no files changed. A search-and-replace of
every `done?` could also touch other receivers. Give the checker an ordinary call it can resolve.

## 2. Expose the receiver

```sh
bundle exec tydy block lib/game.rb:13 'done?' --checker steep
```

The array yields one story per call. Expect `stories.map { _1.done? }`. After checking the plan, rerun
with `--write` and run the probe. The tool reports `checked` for this step.

Do not generalize this rewrite to iterators yielding multiple arguments. A symbol proc forwards extra
arguments to the method. A block using only `_1` would discard them. Keep the original call when the
yield contract is unknown.

## 3. Retry the same rename

```sh
bundle exec tydy rename 'Story#done?' 'at_round_limit?' --checker steep
```

The new plan covers the definition, RBS and block call, with zero blockers and assumptions in this fixture.
Rerun with `--write`. Expect `stories.map { _1.at_round_limit? }` and the tool's `proven` label.
Run the probe and type checker. If an external client still calls `done?`, the old API has changed despite
the board returning exactly the same flags. Keep the migration visible to the reviewer.

A request to change the limit belongs in a later patch. For a new limit of four, first state which flag
will change. The existing round-3 example should then fail against the new rule before updating expectations.
