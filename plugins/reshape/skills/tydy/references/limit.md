# Put the round limit with the round

Only rounds use this limit. Move the existing value of three, check whether the old owner can go,
then decide whether callers should be able to ask about a proposed number without creating a round.
Each decision can stand on its own.

## Starting point

Use the [scratch project](../SKILL.md#try-an-exercise). Only `Round.new(number).next_step` is
supported here. In an application, check who uses the old constant, class and instance method first.

`lib/game.rb`

```ruby
class Defaults
  ROUND_LIMIT = 3
end

class Round
  def initialize(number)
    @number = number
  end

  def next_step
    at_limit?(@number) ? :settle : :revote
  end

  def at_limit?(number)
    number >= Defaults::ROUND_LIMIT
  end
end
```

`sig/game.rbs`

```rbs
class Defaults
  ROUND_LIMIT: Integer
end

class Round
  @number: Integer
  def initialize: (Integer number) -> void
  def next_step: () -> Symbol
  def at_limit?: (Integer number) -> bool
end
```

Run this probe in a fresh process before and after each operation. Keep the expected boundary
independent of the constant under test.

```ruby
require_relative "lib/game"

{ 2 => :revote, 3 => :settle, 4 => :settle }.each do |number, expected|
  raise "round #{number}" unless Round.new(number).next_step == expected
end
```

## 1. Move the literal

```sh
bundle exec tydy move-constant Defaults::ROUND_LIMIT Round --checker steep
```

Check for a single literal assignment, a free name and a destination body the checker reads.
Inspect the assignment, the new `Round::ROUND_LIMIT` reference and both RBS edits. Here the
definitions share one file. For each cross-file `assumption`, load that reader in a fresh process
through its real entry point and exercise the read. Verify that the destination loads in time.
If load order is uncertain, stop. Otherwise repeat with `--write` and run the probe.

## 2. Retire the empty owner

```sh
bundle exec tydy delete-class Defaults --checker steep
```

Plan again after the move. Check for external references, serialized names, registrations and
side effects when the file loads. A class or module can have several declarations. Here the plan
edits both shared files and reports `removes: 0`. A file left with only comments can disappear
along with its `require` lines. Inspect every `remove.path` and `require` edit before using
`--write`. Keep the owner if any consumer still needs it.

## 3. Decide whether to change the receiver

```sh
bundle exec tydy refs 'Round#at_limit?' --checker steep
bundle exec tydy static 'Round#at_limit?' --checker steep
```

The public predicate reads its argument and a constant. It has one caller, no overrides and no
class method of the same name. Keep an instance method when it needs its receiver. Calls using
`&.` can skip evaluation and a computed receiver can have effects. Both can block the change.

If the class should answer the question, repeat only `static` with `--write`. Check for
`Round.at_limit?(@number)` in `next_step` and `self.at_limit?` in Ruby and RBS. The probe should
still pass, but existing callers of the instance method lose it. Review that API change separately
if they are supported. Any change to the limit itself belongs in a later behavior patch.

If you later want to ask a round about its own limit, check the first argument before considering
`instance`. Here `Round.at_limit?` takes an integer. The call supplies no round to become the
receiver. Keep this decision separate from changing the rule.
