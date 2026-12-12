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
  refuse :no_cards_yet if current_story.unplayed?
  transition! :revealed
end
```

The second has no new mechanism. It has `?` methods, `!` methods, an association with the domain's name, and
three domain words. And each question goes to the thing that knows the answer: the room knows its phase, the
story knows whether anyone has played.

## First, who is asked

Words come second. A domain word on the wrong object is an extra hop for the reader, and nothing more. This
has domain words everywhere and is harder to read than the controller it replaced:

```ruby
class RevealPolicy
  def self.revealable?(room)
    story = room.stories.find_by(position: room.current_position)
    room.phase == "voting" && story.cards.where(round: story.round).any?
  end
end

class RoomRevealer
  def self.reveal!(room)
    raise Room::Refused, :cannot_reveal unless RevealPolicy.revealable?(room)
    room.update!(phase: "revealed")
  end
end
```

The reader opens three files to learn one rule. `RevealPolicy` knows the columns of a room, of a story and of
a card, so a change to any of them breaks it. Two refusals became one, because the caller can no longer tell
them apart. Placed, each line asks one thing of the thing that holds the facts:

```ruby
class Room < ApplicationRecord
  def reveal!
    refuse :already_revealed if revealed?
    refuse :no_cards_yet if current_story.unplayed?
    transition! :revealed
  end
end

class Story < ApplicationRecord
  def unplayed? = cards.where(round: round).none?
end
```

Check the placing before you choose the words:

- **Ask the one that holds the facts.** A method reads mostly the data of its own object. When it reads
  another object's data more than its own, it belongs there.
- **Ask a neighbour, not a neighbour's parts.** `current_story.unplayed?`, not
  `current_story.cards.where(round: current_story.round).none?`. The second line is the story's rule written
  in the room.
- **Every name hides something.** If the body is one call with the same arguments, the name is a hop with
  nothing behind it. Inline it.
- **A name promises what the body does, and no more.** A `?` that writes, or a `reveal!` that also sends
  mail, makes every later reader check the body.
- **A word seen once is not yet a word.** Keep the line where it is until the domain names it or a second
  place needs it. When an extracted method grows an argument that switches what it does, inline it back.
- **One command reads in one place.** Guards, then the change, top to bottom. Each thing it asks is one
  question. A rule spread over five small objects is not five times clearer.

Make each placing with a step a tool replays, not by hand, so it lands as a refactoring that nobody reads
(see the shape-first skill). In a project that Steep or scarp checks, tydy does these and refuses while the
types leave a call unsettled:

| The placing | The step |
| --- | --- |
| A method reads only the facts of one argument | `tydy move 'Room#unplayed?' story`: the argument becomes `self`, and `unplayed?(story)` becomes `story.unplayed?` |
| A line reads another object's facts inside a longer method | `tydy extract app/models/room.rb:41-41 unplayed?`, then the move |
| A hop with nothing behind it | `tydy inline METHOD` |
| A name that says how, or hides `Kernel#open` | `tydy rename METHOD NEW` |

A step the tool refuses names the untyped value in the way. Give it a type and run the step again; do not
make the move by hand. Changing positional arguments to keywords (`record!(score, by: person)`) has no such
step: it is a hand edit, and a person reads it with the behavior change.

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
