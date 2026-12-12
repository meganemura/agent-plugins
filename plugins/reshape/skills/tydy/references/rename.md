# Rename a predicate without changing the board's export

A board exports one flag per story. `done?` sounds as though the story was completed. Rename
the question to `at_round_limit?`. Preserve the limit of three, the order and the key `"flags"`.

## Starting point

Use the [scratch project](../SKILL.md#try-an-exercise). Only `Board#export` is a supported entry
point here. A timed story inherits the round rule and has a separate clock.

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
  def export(stories)
    flags(stories)
  end

  private def flags(stories)
    { __method__.to_s => stories.map(&:done?) }
  end
end

class TimedStory < Story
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
  def export: (Array[Story] stories) -> Hash[String, Array[bool]]
  private def flags: (Array[Story] stories) -> Hash[String, Array[bool]]
end

class TimedStory < Story
end
```

Save this as `probe.rb` at the project root. Its reopening of `TimedStory` models an extension
loaded outside the Steepfile's `lib` directory. Run it before the first plan and after each step.
On round three the clock still has time left. The board must ask about rounds.

```ruby
require_relative "lib/game"

class TimedStory
  def at_limit? = false # The timer has time left.
end

board = Board.new
timed = TimedStory.new(3)
stories = [Story.new(4), Story.new(2), timed, Story.new(2)]
raise "empty board" unless board.export([]) == { "flags" => [] }
raise "timer" if timed.at_limit?
owners = []
trace = TracePoint.new(:call) do |event|
  owners << event.defined_class if event.self.equal?(timed)
end
result = trace.enable { board.export(stories) }
raise "wrong export #{result.inspect}" unless result == { "flags" => [true, false, true, false] }
raise "wrong dispatch #{owners.inspect}" unless owners == [Story]
```

The trace records the class supplying the one Ruby call on `timed` during export. On round two
both predicates return false. Checking only that flag would miss a switch to the timer.

## 1. Read the refusal

```sh
bundle exec tydy rename 'Story#done?' 'at_round_limit?' --checker steep
```

The plan exits 1. It proposes edits to the definition and signature but reports
`&:done? calls the method by name` on line 17. Verify that no files changed. A search-and-replace of
every `done?` could also touch other receivers. Give the checker an ordinary call it can resolve.

## 2. Expose the receiver

```sh
bundle exec tydy block lib/game.rb:17 'done?' --checker steep
```

The array yields one story per call. Expect `stories.map { _1.done? }`. After checking the plan, rerun
with `--write` and run the probe. The tool reports `checked` for this step.

Do not generalize this rewrite to iterators yielding multiple arguments. A symbol proc forwards extra
arguments to the method. A block using only `_1` would discard them. Keep the original call when the
yield contract is unknown.

## 3. Check a shorter name against the actual receivers

```sh
bundle exec tydy refs 'Story#done?' --checker steep
bundle exec tydy rename 'Story#done?' 'at_limit?' --checker steep
```

`refs` reports `complete: true` and a family containing just `Story#done?`. A timed story can
still reach that definition. The shorter name would send the third call to the timer and turn
the flag from true to false. The plan exits 1 and points to `TimedStory#at_limit?` in `probe.rb`.
Leave that method intact. If the installed CLI accepts the plan, **do not write it**.

### Try a missing subclass in a separate copy

Move the `TimedStory < Story` declaration entirely into `probe.rb`. Remove the empty class
from both `lib/game.rb` and `sig/game.rbs`, and change `class TimedStory` in the probe to
`class TimedStory < Story`. Steep still passes. Repeat the two queries above. On the tested
revision, `refs` exits 1 with `complete: false` and the rename stops at the missing RBS
relationship. Even choosing a fresh name cannot establish the missing inheritance.

Discard this copy. In a real project, check the file that defines the subclass and describe
its actual parent and methods in RBS. Run `refs` again and check the destination for collisions.
Also inspect dynamically built classes and downstream extensions the project cannot see.

## 4. Retry the original rename

```sh
bundle exec tydy rename 'Story#done?' 'at_round_limit?' --checker steep
```

The new plan covers the definition, RBS and block call, with zero blockers and assumptions in this fixture.
Rerun with `--write`. Expect `stories.map { _1.at_round_limit? }` and the tool's `proven` label.
Run the probe and type checker. The timed story must still reach `Story`. If an external client
still calls `done?`, the old API has changed despite the board returning exactly the same flags.
Keep the migration visible to the reviewer.

## 5. Keep the exported key stable

```sh
bundle exec tydy rename 'Board#flags' round_flags --checker steep
```

The helper is private, but `__method__.to_s` supplies the public key. The plan exits 1 because
the method reads its own name. Even the empty board would export `{"round_flags" => []}`.
Keep `flags` here. If the helper also needs a new name, first make the key an explicit `"flags"`
in a separately tested edit. Check the empty and populated exports before replanning. Review
the literal assumptions to confirm the strings are data and no caller sends the old name.

A request to change the limit belongs in a later patch. For a new limit of four, first state which flag
will change. The existing round-3 example should then fail against the new rule before updating expectations.
