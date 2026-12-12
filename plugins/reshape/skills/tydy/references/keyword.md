# Give an argument a role

A caller reads `room.record(score, name)`. Does the name belong to the voter, the room or the story?
The team says “five points by Aki”. Aim for `room.record(score, by: name)`. Changing the local
parameter and changing how callers pass it are two distinct operations.

For a plain `Data.define` whose constructor already accepts both forms, [label one call](data-keywords.md)
if the other callers should keep their positional arguments.

## Starting point

Only `Board#play` is a supported entry point in this example. Use a fresh scratch project with Steep
checking `lib` and loading `sig`.

`lib/game.rb`

```ruby
class Room
  def record(points, person)
    [person, points]
  end
end

class Board
  def play(room, name, score)
    room.record(score, name)
  end
end
```

`sig/game.rbs`

```rbs
class Room
  def record: (Integer points, String person) -> [String, Integer]
end

class Board
  def play: (Room room, String name, Integer score) -> [String, Integer]
end
```

Run the probe before the first operation and after each write. Check both the order of the returned values
and the identity of the player when the same score is recorded twice.

```ruby
require_relative "lib/game"

board = Board.new
room = Room.new
[ ["Aki", 5], ["Jo", 5], ["Jo", 0] ].each do |name, score|
  result = board.play(room, name, score)
  raise "unexpected record #{result.inspect}" unless result == [name, score]
end
```

## 1. Give the parameter its intended name

```sh
bundle exec tydy param 'Room#record' person by --checker steep
```

The plan should update the parameter, its local read and RBS. The positional call stays the same.
Inspect bindings and any reflective use of parameter names. Repeat with `--write` and check the probe.

## 2. Make the role visible at the call

```sh
bundle exec tydy keyword 'Room#record' by --checker steep
```

The last positional parameter becomes a required keyword. Check the definition, call and signature, then
repeat with `--write`. The probe should still pass through Board. Both operations returned `checked`.

To test the boundary assumption, try an old direct consumer, `Room.new.record(5, "Aki")`. It succeeds
before the conversion and raises `ArgumentError` afterwards. If callers like this are supported, keep the
signature change in the reviewed patch. Plan the migration of wrappers, external clients and queued calls
before removing the old form. Do not rely on a passing board test to justify the break.
