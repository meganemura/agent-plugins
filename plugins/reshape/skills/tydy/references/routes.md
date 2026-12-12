# Keep the action a route calls

The team wants a name for the decision about revealing cards. A search finds no Ruby call to
`RoomsController#reveal`. Before deleting or renaming it, find out how a request reaches it.

## Starting point

Use the [scratch project](../SKILL.md#try-an-exercise). This small Ruby dispatcher models a route
that selects a public method by name. In a Rails project, exercise the real route with a request test.

`lib/game.rb`

```ruby
class RoomsController
  def initialize(voting, cards)
    @voting = voting
    @cards = cards
  end

  def reveal
    return :voting_closed unless @voting
    return :no_cards_yet if @cards.empty?
    :revealed
  end
end

ROUTES = { "/reveal" => "rooms#reveal" }.freeze
```

`sig/game.rbs`

```rbs
class RoomsController
  @voting: bool
  @cards: Array[Integer]
  def initialize: (bool voting, Array[Integer] cards) -> void
  def reveal: () -> Symbol
end

ROUTES: Hash[String, String]
```

Run this probe before the first plan and after each step. It starts at the URL, so a stale action
name or a change to private visibility fails even if the decision itself still works.

```ruby
require_relative "lib/game"

owner, action = ROUTES.fetch("/reveal").split("#")
controller = { "rooms" => RoomsController }.fetch(owner)
[ [false, [], :voting_closed], [true, [], :no_cards_yet], [true, [0], :revealed] ].each do |voting, cards, expected|
  actual = controller.new(voting, cards).public_send(action)
  raise "expected #{expected}, got #{actual}" unless actual == expected
end
```

## 1. Account for the caller outside the type checker

```sh
bundle exec tydy refs 'RoomsController#reveal' --checker steep
bundle exec tydy delete 'RoomsController#reveal' --checker steep
```

`refs` reports `complete: true` and lists just the definition and signature as references.
Read the assumptions too. The string `"rooms#reveal"` selects the action, and the probe dispatches
it with `public_send`. The delete plan exits 1 with the route as a blocker. Leave the route intact.

## 2. Inspect the rename without writing it

```sh
bundle exec tydy rename 'RoomsController#reveal' reveal_status --checker steep
bundle exec tydy rename 'RoomsController#reveal' reveal_status --strict --checker steep
```

The first plan exits 0 and proposes edits to Ruby and RBS. The route string would still send
`reveal` and the request would fail. The strict plan exits 1. **Do not write either rename.**
Changing the route or retiring the endpoint needs a separate decision.

## 3. Name the decision inside the action

```sh
bundle exec tydy extract lib/game.rb:8-10 reveal_status --checker steep
```

Check that the public action will call a private `reveal_status` and both guards will move together.
Repeat only the extraction with `--write`. Run the probe and Steep. A closed room with no cards
must still report `:voting_closed`, and a single zero must still count as a card.
