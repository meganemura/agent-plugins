# Writing the dialect in Ruby and Rails

Read this when you write or review domain code in a Ruby project. The aim is code a person of the domain can
read aloud: every name is the domain's word, and every piece of grammar is Ruby's or Rails's own, used with
the meaning its readers already know.

## The same rule, twice

In the framework's words:

```ruby
def reveal
  room = Room.find(params[:id])
  act = room.acts.where(position: room.current_position).first
  if room.status == 1 && act.estimates.where(round: act.round).count > 0
    room.update(status: 2)
    redirect_to room
  else
    redirect_to room, alert: "Cannot reveal"
  end
end
```

In the dialect:

```ruby
def reveal!
  refuse :already_revealed if revealed?
  refuse :no_cards_yet if current_story.cards.none?
  transition! :revealed
end
```

The second has no new mechanism. It has a `?` method, a `!` method, an association with the domain's name,
`none?` from Enumerable, and three domain words.

## Where a domain word goes

| You want to say | Ruby and Rails already have | Reads as |
| --- | --- | --- |
| The thing is in a state | `enum`, a `?` method | `room.voting?` |
| The things that are in a state | A scope | `room.stories.open` |
| A part of the thing, by its role | An association with `class_name` or a scope | `room.host`, `contest.finalists` |
| A person does something | A method named by the domain's verb, with `!` when it raises | `room.reveal!` |
| Who, what, and with what | Keyword arguments | `room.record_estimate!(by: aki, card: Card["8"])` |
| "No, because ..." | One error class that carries a reason symbol | `refuse :voting_closed` |
| A fixed set of words | A frozen constant | `Card::FACES`, `Room::TRANSITIONS` |
| A value with its own rules | `Data.define`, with `[]` to make one | `Card["coffee"]`, `Points[5]` |
| One value is more than another | `Comparable` | `high > low`, `cards.max`, `points.clamp(low, high)` |
| A question about many things | Enumerable | `cards.all?(&:number?)`, `cards.tally`, `cards.minmax` |
| A decision with several answers | A small object, and `case/in` to read it | `in { agreed: points }` |
| A span of time or a count | ActiveSupport durations, a range | `VOTING_WINDOW = 2.minutes`, `(1..MAX_ROUNDS)` |
| The same question, asked of the owner | `delegate` | `delegate :open?, to: :current_story, prefix: :story` |

## The forms, as code

### States and collections

```ruby
class Room < ApplicationRecord
  enum :phase, { lobby: "lobby", voting: "voting", revealed: "revealed", finished: "finished" },
    instance_methods: false

  has_many :stories, -> { order(:position) }
  has_many :participants
  belongs_to :host, class_name: "Participant"

  def voting? = phase == "voting"
  def revealed? = phase == "revealed"
end

class Story < ApplicationRecord
  has_many :cards
  scope :open, -> { where(closed_at: nil) }
  scope :estimated, -> { where.not(agreed_points: nil) }
end

room.stories.open.estimated
Room.voting.where(host: aki)
```

`enum` gives `Room.voting` and stores the word itself. It also gives `room.voting!`, which writes the column
with no rule asked. `instance_methods: false` leaves that out, and the state moves only through the commands.

### Commands

```ruby
class Room < ApplicationRecord
  class Refused < StandardError
    attr_reader :reason

    def initialize(reason)
      @reason = reason
      super(reason.to_s)
    end
  end

  TRANSITIONS = {
    lobby: [ :voting ],
    voting: [ :revealed ],
    revealed: [ :voting, :finished ]
  }.freeze

  def record_estimate!(by:, card:)
    with_lock do
      refuse :voting_closed unless voting?
      refuse :not_in_room unless by.in?(participants)
      current_story.cards.create!(participant: by, face: card.face)
    end
  end

  def revote!
    with_lock do
      refuse :too_many_rounds if current_story.round >= MAX_ROUNDS
      current_story.next_round!
      transition! :voting
    end
  end

  private

  def refuse(reason) = raise(Refused, reason)

  def transition!(to)
    refuse :illegal_transition unless TRANSITIONS.fetch(phase.to_sym).include?(to)
    update!(phase: to)
  end
end
```

Each guard is one line that reads "refuse this, unless that". The rule and its word sit side by side, so a
person can check the rule without reading the rest.

### Values

```ruby
class Card < Data.define(:face)
  include Comparable

  FACES = %w[0 1 2 3 5 8 13 ? coffee].freeze

  def self.[](face) = new(face: face.to_s)

  def initialize(face:)
    raise ArgumentError, "no such card: #{face}" unless FACES.include?(face)
    super
  end

  def number? = face.match?(/\A\d+\z/)
  def unsure? = face == "?"
  def break? = face == "coffee"
  def points = number? ? Integer(face) : nil
  def <=>(other) = number? && other.number? ? points <=> other.points : nil
  def to_s = face
end

Card["8"] > Card["5"]        # => true
Card["coffee"].break?        # => true
[ Card["3"], Card["13"] ].max # => Card["13"]
```

### Rules

A rule takes values and answers in the domain's words. Enumerable carries most of the sentence:

```ruby
class PokerRound
  def initialize(cards) = @cards = cards

  def outcome
    return { waiting: true } if @cards.empty?
    return { break: true } if @cards.any?(&:break?)

    low, high = @cards.select(&:number?).minmax
    low == high ? { agreed: low.points } : { split: low.points..high.points }
  end
end

case PokerRound.new(cards).outcome
in { agreed: points } then story.agree_on!(points)
in { split: range }   then room.discuss!(range)
in { break: true }    then room.pause!
in { waiting: true }  then nil
end
```

## Keep the meaning Ruby readers already know

A dialect uses the host's grammar. It does not give that grammar a second meaning.

- `!` means "this method raises" (`save!` beside `save`), or "this one changes the receiver" beside one that
  does not. A command has it because it raises `Refused`. It never means "this is a command".
- `?` returns `true` or `false`, and asks without changing anything.
- A scope returns a relation, so it chains. A scope that returns an array or `nil` breaks the sentence.
- `==`, `<=>` and `hash` agree with each other. `Data` and `Comparable` keep that for you.
- `to_s` is for a person and `inspect` is for a developer.
- A keyword names the role of the argument (`by:`, `card:`), not its type (`participant_id:`).

## Words that are not the domain's

| Instead of | Say |
| --- | --- |
| `RoomManager`, `EstimateService`, `RevealProcessor` | The thing and its verb: `room.reveal!` |
| `process`, `handle`, `execute`, `perform` | The domain's verb |
| `status`, `type`, `data`, `info`, `flag` | The domain's noun: `phase`, `kind`, `card` |
| `update(phase: "revealed")` from a controller | `reveal!` |
| `where(closed_at: nil)` outside the model | `Story.open` |
| `reveal!(true)`, `reveal!(force: true)` | A second verb: `force_reveal!` |
| `status == 2`, `kind == "poker"` | `revealed?`, `poker?` |
| `cards.map(&:points).compact.uniq.size == 1` in a view | `round.agreed?` |
| `define_method`, `method_missing`, a class-level mini-language | A plain `def` and a constant |

When the code needs a word the domain does not have yet, stop and ask for the word. A name made of framework
words (`RoomStateTransitionValidator`) is a sign that the domain word is missing.
