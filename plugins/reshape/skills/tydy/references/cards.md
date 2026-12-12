# Count votes without confusing a round with a deck

A board asks for `round.cards.size`. Would a name for the count help? Could the board accept
anything with cards? These choices change different contracts. First find out who owns the cards.

## Starting point

Use the [scratch project](../SKILL.md#try-an-exercise). A round holds the cards people played.
A deck holds all the scores a player can choose from. Both expose an array of integers.

`lib/game.rb`

```ruby
class Round
  attr_reader :cards

  def initialize(cards)
    @cards = cards
  end
end

class Deck
  def cards = [0, 1, 2, 3, 5, 8]
end

class Board
  def votes(round)
    round.cards.size
  end
end
```

`sig/game.rbs`

```rbs
class Round
  attr_reader cards: Array[Integer]
  def initialize: (Array[Integer] cards) -> void
end

class Deck
  def cards: () -> Array[Integer]
end

class Board
  def votes: (Round round) -> Integer
end
```

Run this probe before and after each query. Count duplicate votes and zero. Check the public
surface of a round too.

```ruby
require_relative "lib/game"

board = Board.new
[ [[], 0], [[0], 1], [[5, 5, 0], 3] ].each do |cards, expected|
  round = Round.new(cards.freeze)
  raise "wrong vote count" unless board.votes(round) == expected
  raise "new public method" if round.respond_to?(:vote_count)
end
```

## 1. Locate the concrete call

```sh
bundle exec tydy refs 'Round#cards' --checker steep
```

Find the reader, its signature and the call in `Board#votes` on line 15. Keep this location for
review. The reader on `Deck` has a different meaning.

## 2. Ask whether Round should own the count

```sh
bundle exec tydy delegate 'Round#cards' size --as vote_count
```

The candidate would replace the chain with `round.vote_count`. Read the proposed Ruby and RBS
and the impact together. The count has a useful name, but every round would now respond to
`vote_count`. Find consumers that select a method with `respond_to?` or framework dispatch.
If the team wants a public query, review that addition before migrating a caller.

## 3. Ask which inputs the board would accept

```sh
bundle exec tydy extract-interface 'Board#votes' round _WithCards
```

Look at `exact_matches`. Both `Round` and `Deck` fit. With that signature, a typed caller could
pass the deck and report six votes before anyone plays. The Ruby method already accepts this at
runtime. The proposed RBS would lose the check at the caller.

Read the `mapping` at line 15 too. The call would resolve to `_WithCards#cards`. Both suggestions
use live Steep and leave the files alone. Keep the concrete parameter and the existing public
surface for this task. Check the probe and the empty diff.

## Verify the risk in a separate copy

Add `Board.new.votes(Deck.new)` to a new `lib/client.rb`. Steep should flag the argument.
In this copy only, append the suggested `interface` to the RBS and replace the type of
`Board#votes` with the proposed `signature`. Steep now accepts the call. Run the `refs` query
from step 1 again. On the tested version it exits 1. The call on line 15 appears as a blocker
through the interface and the result says `complete: false`. Discard the copy.

If an interface is intentional, save the original locations and check both the interface and
its implementations during a migration.
