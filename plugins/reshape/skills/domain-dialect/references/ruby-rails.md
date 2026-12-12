# Writing the dialect in Ruby and Rails

Use the team's vocabulary and the forms already present in its Rails app. Start with one decision a person
can verify. The examples use Ruby 3.3 and Active Record 8. The plain Ruby values run without Rails.

## Who should answer?

A controller asks whether to reveal the current hand. Consider two otherwise identical stories in round 2.
One has a single estimate from round 1. The other also has a zero in round 2. The first must refuse
`:no_cards_yet`. The second can reveal agreement on zero.

| Where the question is asked | What a reader has to know |
| --- | --- |
| Controller calls `room.current_story.estimates.where(round: room.current_story.round).exists?` | Table layout, which round counts, which guard comes first |
| `RevealPolicy` repeats the query, `RoomRevealer` changes the phase | Same facts spread across two more files. A boolean also loses the reason |
| Controller calls `room.reveal!` | Room guards the phase, Story selects its estimates, PokerRound decides the outcome |

Move a query to the object that owns the facts. Keep transaction and error handling visible. A separate
policy earns its place when it really varies independently, for example by tournament rules. A controller
can translate a refusal into an HTTP response without learning how a story stores votes.

When refactoring an existing boolean check, preserve the original reason, guard order and timing of the
read first. Introducing more precise reasons is a separate behavior change.

## Where a word goes

| Meaning | Ruby or Rails form | Example |
| --- | --- | --- |
| Phase, question, collection | `enum`, predicate, relation or scope | `room.voting?`, `Room.voting.order(:id)` |
| A part by its role | Association with a domain name | `room.current_story` |
| A command and its roles | Verb with keyword arguments | `room.record_estimate!(by: aki, card: Card["8"])` |
| Refusal | One exception with a stable reason | `refuse :voting_closed` |
| A value with a finite vocabulary | `Data.define` and a checked constructor | `Card["coffee"]` |
| A calculation over values | Enumerable on comparable inputs | `points.minmax`, `cards.any?(&:break?)` |
| A decision with data | Tagged hash and `case/in` | `in { kind: :agreed, on: points }` |
| A duration or interval | Active Support duration or Ruby range | `2.minutes`, `1..MAX_ROUNDS` |

A `?` method is a query here. Ruby's `!` convention signals a more dangerous variant, often beside a safer
method. Rails pairs `save` and `save!`. **This app** uses `!` on commands that raise a domain refusal.
Follow the project's convention. A suffix cannot tell you which errors a call raises.

## Values and decisions

Keep parsed values separate from persisted estimates. Store a canonical frozen face because `Data` freezes
the outer object only. Cards include coffee and uncertainty, so compare the points of numeric cards alone.

```ruby
class Card < Data.define(:face)
  FACES = %w[0 1 2 3 5 8 13 ? coffee].map(&:freeze).freeze

  def self.[](face) = new(face: face)

  def initialize(face:)
    known = FACES.find { |word| word == face }
    raise ArgumentError, "unknown card" unless known
    super(face: known)
  end

  def break? = face == "coffee"
  def unsure? = face == "?"

  def points
    Integer(face, 10) unless break? || unsure?
  end
end
```

In this example coffee takes precedence. A question mark abstains when there are numbers. All question
marks mean `unsure`. An empty hand is still waiting. These are example policies to check with the team.

```ruby
class PokerRound
  def initialize(cards) = @cards = cards

  def outcome
    return { kind: :waiting } if @cards.empty?
    return { kind: :break } if @cards.any?(&:break?)

    points = @cards.filter_map(&:points)
    return { kind: :unsure } if points.empty?

    low, high = points.minmax
    return { kind: :agreed, on: low } if low == high
    { kind: :split, low: low, high: high }
  end
end
```

At the presentation boundary, match the tag and its payload. A `case/in` without `else` raises
`NoMatchingPatternError` at runtime for an unhandled case. Exercise every branch. Use the app's locale
files for translated sentences.

```ruby
def describe_outcome(outcome)
  case outcome
  in { kind: :waiting }            then "Waiting for cards."
  in { kind: :break }              then "Time for a break."
  in { kind: :unsure }             then "Nobody gave a number."
  in { kind: :agreed, on: }        then "Agreed on #{on}."
  in { kind: :split, low:, high: } then "Split from #{low} to #{high}."
  end
end
```

## Active Record commands

This slice has one current story per voting or revealed room. An estimate belongs to a story, participant
and round. The example retains all submissions. Use the project's actual uniqueness and replacement rules.
`by` is the authenticated participant loaded by the caller.

```ruby
class Participant < ApplicationRecord
  belongs_to :room
end

class Estimate < ApplicationRecord
  belongs_to :story
  belongs_to :participant
end

class Story < ApplicationRecord
  belongs_to :room
  has_many :estimates

  def outcome
    faces = estimates.where(round: round).pluck(:face)
    PokerRound.new(faces.map { |face| Card[face] }).outcome
  end

  def record!(by:, card:)
    estimates.create!(round: round, participant: by, face: card.face)
  end

  def next_round! = update!(round: round + 1)
end

class Room < ApplicationRecord
  class Refused < StandardError
    attr_reader :reason

    def initialize(reason)
      @reason = reason
      super(reason.to_s)
    end
  end

  MAX_ROUNDS = 3
  NEXT_PHASE = { "voting" => :revealed, "revealed" => :voting }.freeze

  enum :phase, { lobby: "lobby", voting: "voting", revealed: "revealed", finished: "finished" },
    instance_methods: false
  has_one :current_story, class_name: "Story"
  has_many :participants

  def voting? = phase == "voting"
  def revealed? = phase == "revealed"

  def record_estimate!(by:, card:)
    with_lock do
      refuse :voting_closed unless voting?
      refuse :not_in_room unless participants.exists?(id: by.id)
      current_story.record!(by: by, card: card)
    end
  end

  def reveal!
    with_lock do
      refuse :already_revealed if revealed?
      refuse :voting_closed unless voting?
      decision = current_story.outcome
      refuse :no_cards_yet if decision.fetch(:kind) == :waiting
      transition! :revealed
      decision
    end
  end

  def revote!
    with_lock do
      refuse :not_revealed unless revealed?
      refuse :too_many_rounds if current_story.round >= MAX_ROUNDS
      current_story.next_round!
      transition! :voting
    end
  end

  private

  def refuse(reason) = raise(Refused.new(reason))

  def transition!(to)
    raise ArgumentError, "unexpected transition" unless NEXT_PHASE.fetch(phase) == to
    update!(phase: to)
  end
end
```

### What the example relies on

- `with_lock` reloads and locks the room within a transaction on adapters supporting row locks. Start with a
  persisted, clean record. All competing writers, including changes to membership and votes, must coordinate
  on the same room or use an equivalent concurrency protocol. A lock on a parent does not automatically lock
  its children. Enforce uniqueness and ownership in storage too. Test races on the production database engine.
- `instance_methods: false` suppresses enum predicates and bang writers. The two predicates above are explicit.
  The ordinary setter, `update_all` and SQL still exist. Check bypasses if the model relies on one writer.
- Rescue only `Room::Refused` at the caller, outside the transaction. Let storage errors surface separately.
  If the command joins a larger transaction, let the exception escape that transaction or isolate its writes
  in a savepoint. Reload objects after a rollback. Check notifications after a real commit in isolated storage.
- Render each reason with the real interpolation values, for example
  `I18n.t!("rooms.refusals.#{error.reason}", locale: locale, fallback: false)` with the I18n fallbacks backend.
  Assert a nonempty sentence per supported locale. Also test what the person actually sees.

## Move the rule without changing it

For a project using RBS and Steep or scarp, use [`/reshape:tydy`](../../tydy/SKILL.md).
The [story exercise](../../tydy/references/move.md) shows how to extract a query, move it to its owner
and remove the temporary variable. Check which guard runs first and whether the move exposes a new
public method. Keep the lock in the room. Fetching estimates before acquiring it can change the decision.

When two callers repeat a calculation, [name the input and reuse the helper](../../tydy/references/reuse.md)
after each caller's guard. If a boolean controls visibility, [trace the reads](../../tydy/references/visibility.md)
before introducing wrappers or passing a whole record. A hidden result can still trigger a query.
If the rule has a fixed limit, [move the literal](../../tydy/references/limit.md) and
check how the destination loads. If two state machines happen to share the same symbols,
[separate their types](../../tydy/references/cases.md) before changing either one.

When two objects answer the same question, check what the answers mean. A deck and a round
both have cards, but only one holds votes. [Compare the two proposed contracts](../../tydy/references/cards.md).
Before skipping a forwarding method, [test an override](../../tydy/references/inline-call.md)
through the caller that would bypass it.

When a clearer name affects a symbol proc, [expose the receiver](../../tydy/references/rename.md).
Check that a subclass uses the new name for the same rule. A time limit and a round limit can
both answer `at_limit?` and disagree on the same story.
If a route calls an action by name, [keep the action and extract the decision](../../tydy/references/routes.md).
Exercise the URL with a request test so the router and public visibility are part of the check.
For a plain Data class, [label one constructor call](../../tydy/references/data-keywords.md) while
keeping both forms available. For an ordinary method, [require a keyword](../../tydy/references/keyword.md)
only after identifying the supported callers. A change to a public signature deserves its own review.

## Review prompts

- When replacing `RoomManager.process` with `room.reveal!`, where did the transaction, authorization and
  notifications go? Keep framework-required names such as a job's `perform` at the boundary.
- Does a visitor in a closed room get `:voting_closed` first? Does a refused call leave all rows untouched?
- Can a past estimate leak into a revote? Check a zero, an all-`?` hand, repeated reveal and rounds 2 and 3.
- Does a query like `agreed?` use the same decision as the command? Try a mixed hand before simplifying it.

## Sources

[Ruby method names](https://docs.ruby-lang.org/en/3.3/syntax/methods_rdoc.html),
[Data](https://docs.ruby-lang.org/en/3.3/Data.html),
[Active Record enums](https://api.rubyonrails.org/v8.0.2/classes/ActiveRecord/Enum.html),
[pessimistic locking](https://api.rubyonrails.org/v8.0.2/classes/ActiveRecord/Locking/Pessimistic.html) and
[transaction callbacks](https://guides.rubyonrails.org/active_record_callbacks.html#transaction-callbacks).
