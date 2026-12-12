# The dialect in Ruby and Rails

Read this when the project is Ruby, with or without Rails. It says which slot of the language holds each
kind of domain word, and what the check reads from that slot. The first seven rows were used in the Rails app
this skill was developed on. The last three come from typed Ruby work and were not run through the check.

## Which form says what

| The domain says | Say it with | Not with | The check reads |
| --- | --- | --- | --- |
| A person does something to the thing | A method on the aggregate, named by the domain's verb. It raises when it refuses, so it ends in `!`: `room.reveal!` | `update(phase: "revealed")`, a `RoomPhaseUpdater`, a callback | One line per command and situation: `ok` |
| "No, because ..." | One error class per aggregate that carries a reason symbol: `raise Refused.new(:voting_closed)` | An error class per reason, `false`, `nil`, a message string | `refuse:voting_closed` |
| The sentence the page shows for a refusal (the error message) | An I18n key in the locale files, named as the reason symbol is: `en.refusals.voting_closed`. Every locale has the same keys | A string in the code, a sentence built from parts | One line per reason and locale: the sentence itself |
| Where the thing is in its life | One constant table of transitions and one `transition!` that reads it | Writes to the column from many methods | The source rule "only `transition!` writes `phase`" |
| A yes or no question | A `?` method that returns `true` or `false`: `room.open?` | A `?` method that returns an object or `nil` | A fact that tells situations apart: `open=yes` |
| A decision with more than two answers | A rule object that takes plain facts and answers in a domain word: `PokerRound#outcome` gives `:agreed` or `:split` | A private method in a controller, a pair of booleans | One line per input: `agreed on 5` |
| A fixed set of kinds | A frozen constant list, with the value stored as the word itself: `Card::FACES`, `"coffee"` | A magic integer, a number column that cannot hold `?` | Every member appears as an input |
| An id, or a number with a unit or a range | A `Data.define` value that refuses a bad value in `initialize` | A bare `Integer` or `String` handed around | A refused construction is a line too |
| The same shape for each kind | A `Hash` constant keyed by the kind, read in one place | `define_method` in a loop, `method_missing`, `send("#{kind}_rule")` | The word is in the source, so the source rules can find it |
| Something happened | A name in the past tense, recorded as a row: `score_submitted` | A chain of callbacks | A fact after the command: `events=score_submitted` |

## The forms, as code

A command, a refusal, and the table of the thing's life:

```ruby
class Room < ApplicationRecord
  class Refused < StandardError
    attr_reader :reason

    def initialize(reason)
      @reason = reason
      super(I18n.t(reason, scope: :refusals))
    end
  end

  TRANSITIONS = {
    lobby: [ :voting ],
    voting: [ :revealed ],
    revealed: [ :voting, :finished ]
  }.freeze

  def reveal!
    with_lock do
      refuse :already_revealed if revealed?
      refuse :story_not_open unless story_open?
      transition! :revealed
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

A reason and its sentences:

```yaml
# config/locales/en.yml
en:
  refusals:
    already_revealed: The cards are already on the table.
# config/locales/ja.yml
ja:
  refusals:
    already_revealed: カードはもう公開されています。
```

A rule object. It takes values, touches no database, and answers in the domain's words:

```ruby
class PokerRound
  def initialize(cards) = @cards = cards

  def outcome
    return :waiting if @cards.empty?
    numbers = @cards.reject(&:unsure?).map(&:points).uniq
    numbers.one? ? :agreed : :split
  end
end
```

A value that cannot be wrong:

```ruby
Points = Data.define(:value) do
  def initialize(value:)
    raise ArgumentError, "points are 0 to 100" unless (0..100).cover?(value)
    super
  end
end
```

## How to choose

- `!` keeps the meaning Ruby and Rails readers already give it: this method raises (`save!` beside `save`).
  A command gets it because it raises `Refused`. A method that cannot raise, such as a question or a rule
  object's answer, does not get it. `!` never means "this one is a command" or "this one writes".

- A new refusal is a new symbol and a new sentence in every locale. It is never a new class, and never a
  reuse of a nearby symbol whose sentence is almost right.
- Name the reason by what is true of the thing (`voting_closed`), not by what the caller did wrong
  (`invalid_request`) and not by the mechanism (`validation_failed`).
- A new reason shares a part of its name with the reasons of its family (`story_not_open`, `story_no_cards`).
  Three agents given one ticket chose three names. The name is the one thing a person decides.
- Keep `ActiveRecord` validations for the shape of data (presence, length). A rule of the domain that a person
  would say aloud goes through the command and the refusal, so the check and the page say the same word.
- A controller rescues the one error class and shows `error.message`. It asks no question of its own.
- A rule object takes what it needs as arguments. A rule that reads the database cannot be asked every
  question in seconds.

## What Ruby does that you must know

- A method made by `define_method`, `class_eval` with a string, or `method_missing` has no `def` in the source.
  A search does not find the word, and a rule that reads the source with Prism does not see the write.
- `Data#with` runs `initialize`, so a check written there holds. It does not go through `new`, so making `new`
  private does not close that door (Ruby 3.3.6).
- Steep 2.1.0 does not type-check `case/in`. Where the types guard a set of words, end
  the `case` with `else raise`, and let the check ask every member.
- A reason is compared as a symbol. `"voting_closed"` and `:voting_closed` are different words to Ruby, and
  the check prints both the same. Convert at the edge (`to_sym`) and nowhere else.
- I18n falls back to another locale without a word. Ask each locale with `fallback: false` and
  `raise: true`, so a missing sentence is a line that crashes and not a sentence in the wrong language.
- Under a locale with no `LANG`, Ruby reads files as US-ASCII and a Japanese sentence breaks the check. Set
  `Encoding.default_external = Encoding::UTF_8` at the top of the check.
- The check walks commands inside a transaction and rolls each step back (`requires_new: true` gives a
  savepoint). A command that starts a thread, or commits on a second connection, escapes it.
