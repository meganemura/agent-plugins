# Let the story answer the question

A room decides whether voting is open. A story knows which rounds have votes. The caller should read
`return :no_cards_yet if story.unplayed?`. Keep the voting guard first. A closed room with no cards must
still say `voting_closed`.

## Starting point

Use a disposable project with the Ruby and RBS files below. The Steepfile should check `lib` with
signatures from `sig`. The line numbers in this exercise assume the files start at the first line shown.
Each shell block shows a **plan**. After checking it, repeat the operation with `--write` and run the
probe before going on. `refs` only inspects the code.

`lib/game.rb`

```ruby
class Story
  attr_reader :round, :played_rounds

  def initialize(round, played_rounds)
    @round = round
    @played_rounds = played_rounds
  end
end

class Room
  def reveal(story, voting)
    return :voting_closed unless voting
    empty = story.played_rounds.none? { |n| n == story.round }
    return :no_cards_yet if empty
    :revealed
  end
end
```

`sig/game.rbs`

```rbs
class Story
  attr_reader round: Integer
  attr_reader played_rounds: Array[Integer]
  def initialize: (Integer round, Array[Integer] played_rounds) -> void
end

class Room
  def reveal: (Story story, bool voting) -> Symbol
end
```

Run this probe in a fresh process from the project root before the first edit and after each write.
It exercises the public entry point even while the helper changes owner.

```ruby
require_relative "lib/game"

room = Room.new
[ [false, [], :voting_closed], [false, [2], :voting_closed],
  [true, [], :no_cards_yet], [true, [1], :no_cards_yet],
  [true, [1, 2], :revealed] ].each do |voting, rounds, expected|
  story = Story.new(2, rounds.freeze)
  actual = room.reveal(story, voting)
  raise "expected #{expected}, got #{actual} for #{[voting, rounds]}" unless actual == expected
end
```

## 1. Extract one complete statement

```sh
bundle exec tydy extract lib/game.rb:13-13 'unplayed?' --checker steep
```

The assignment gives the extraction a clear input and output. Expect a private `Room#unplayed?` with
signature `(::Story story) -> bool`. The caller should read `empty = unplayed?(story)`. Leave the early
returns in the room. If the original guard is embedded in a larger expression, first identify a safe
statement boundary. Hoisting a query above the voting guard could execute it in a closed room.

## 2. Move the question to the argument

```sh
bundle exec tydy refs 'Room#unplayed?' --checker steep
bundle exec tydy move 'Room#unplayed?' story --checker steep
```

Here `story` is a required positional parameter with a single project class in RBS. The method body reads
only that parameter's facts. If it still reads `@voting` or calls a room helper, narrow the extraction.
Check that the move changes the call to `story.unplayed?` and moves the signature to `Story`.

The destination method is now public. In this exercise the room is the only supported entry point.
If Story's public methods are an API, send the addition for review. Inspect visibility in the source
class too. The tested move left an empty `private` section at the end of Room. Check which later definitions
it would affect before changing it.

## 3. Remove the temporary local

Re-read the file. In this run the inserted method moved the assignment from line 13 to line 17.

```sh
bundle exec tydy inline-local lib/game.rb:17 --checker steep
```

The value is used once, in the very next statement. Confirm the resulting guard runs after the voting check.
Keep a local when inlining would duplicate a database read or alter its timing.

## When a plan succeeds and the write fails

In a separate trial on tydy revision `86b433c` with Steep 2.1, the expression
`!story.played_rounds.include?(story.round)` produced an extraction plan with a Steep internal logic type
in the proposed RBS. The write exited 3 because the signatures no longer loaded. Both files were restored.
Inspect the proposed type even on exit 0. On that failure, keep the original code, record the expression
and tool versions and report the unsupported extraction. Do not assume that changing the expression
to appease the checker preserves its behavior.
