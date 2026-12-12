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
Inspect the assignment, the new `Round::ROUND_LIMIT` reference and both RBS edits. The tested revision writes
`ROUND_LIMIT: ::Integer` in `Round`. A relative name could resolve differently in the new owner.
If signatures are generated, regenerate them from the edited annotations and check the binding again.

Check when each reader first runs, even in this file. Try the plan without writing on two
separate copies. Insert a `Scoreboard` class between `Defaults` and `Round` and declare it in RBS.

| Reader inside `Scoreboard` | Decision |
| --- | --- |
| `Defaults::ROUND_LIMIT` in the class body | Stop at the blocker. Loading the file would read the new constant before Ruby sets it |
| `def self.limit = Defaults::ROUND_LIMIT` with RBS `def self.limit: () -> Integer` | Inspect the assumption on the method line. A call during boot can still be too early, even if `Scoreboard.limit` returns 3 after loading |

For each cross-file assumption, load the reader through its real entry point in a fresh process.
Trace the earliest call through initializers and callbacks. Keep the constant in place if load order
is uncertain. Back in the original project, repeat the reviewed plan with `--write` and run the probe.

## 2. Retire the empty owner

```sh
bundle exec tydy delete-class Defaults --checker steep
```

Plan again after the move. Check for external references, serialized names, registrations and
side effects when the file loads. Check RBS `use` directives too. An explicit import can still
require an unused class, and a wildcard can start resolving to another class of the same name.
A class or module can have several declarations. Here the plan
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
