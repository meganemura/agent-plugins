# Keep hidden votes unread

Waiting screens hide every vote. History always shows it. The live screen decides at runtime.
Review two ways to simplify the calls while preserving **when** a vote can be read.

## Starting point

Use the [scratch project](../SKILL.md#try-an-exercise). Both commands below are read-only
Steep queries. Keep the original files for the second query.

`lib/game.rb`

```ruby
class Vote
  attr_reader :round, :points

  def initialize(round, points)
    @round = round
    @points = points
  end
end

class Board
  def caption(vote, hidden)
    return "?" if hidden
    label(vote.round, vote.points)
  end

  private

  def label(number, points)
    "Round #{number}: #{points}"
  end
end

class Screen
  def waiting(board, vote)
    board.caption(vote, true)
  end

  def history(board, vote)
    board.caption(vote, false)
  end

  def live(board, vote, voting)
    board.caption(vote, voting)
  end
end
```

`sig/game.rbs`

```rbs
class Vote
  attr_reader round: Integer
  attr_reader points: Integer
  def initialize: (Integer round, Integer points) -> void
end

class Board
  def caption: (Vote vote, bool hidden) -> String
  private def label: (Integer number, Integer points) -> String
end

class Screen
  def waiting: (Board board, Vote vote) -> String
  def history: (Board board, Vote vote) -> String
  def live: (Board board, Vote vote, bool voting) -> String
end
```

Run this probe before and after each query. It observes the public screens, the read order and
the first exception. A zero is a real score.

```ruby
require_relative "lib/game"

board = Board.new
screen = Screen.new
vote = Vote.new(2, 0)
reads = []
vote.define_singleton_method(:round) { reads << :round; super() }
vote.define_singleton_method(:points) { reads << :points; super() }

raise "waiting" unless screen.waiting(board, vote) == "?"
raise "early read" unless screen.live(board, vote, true) == "?" && reads.empty?
raise "history" unless screen.history(board, vote) == "Round 2: 0"
raise "read order" unless reads == [:round, :points]
reads.clear
raise "live" unless screen.live(board, vote, false) == "Round 2: 0"
raise "read count" unless reads == [:round, :points]

reads.clear
vote.define_singleton_method(:round) { reads << :round; raise KeyError, "round missing" }
begin
  screen.history(board, vote)
  raise "swallowed error"
rescue KeyError => error
  raise unless error.message == "round missing" && reads == [:round]
end
```

## 1. Separate the fixed choices from the live decision

```sh
bundle exec tydy split-flag 'Board#caption' 2 masked revealed --checker steep
```

The second argument means **hidden**. Read the proposed wrappers before trusting the names.
`true` must lead to `masked` and `false` to `revealed`. Check the candidates against waiting
and history. The excluded call in `live` still needs `caption(vote, voting)` and tests with
both values. Keep that entry point. Decide whether two new public methods are worth adding
for the fixed callers, including the change to reflection and framework dispatch.

## 2. Decide where to read the vote

```sh
bundle exec tydy preserve-object 'Board#label' --checker steep
```

Follow the reported `site` back to the guard. The suggestion replaces two arguments with
`vote`. Its `entry` reads the round first and the points second. If the first read raises,
the second must never run. Putting both reads above the guard would fetch hidden data even
if the string returned to the screen stayed `"?"`.

Here the formatter only needs two numbers. Keep those inputs unless the helper should
depend on a vote. If adopting either suggestion, try it separately in a disposable copy,
check the RBS and run the same probe. A successful query leaves the decision with the team.
