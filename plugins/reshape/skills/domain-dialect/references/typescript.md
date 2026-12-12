# Writing the dialect in TypeScript

Use the vocabulary of this part of the application. Let the types carry what the caller knows, and give
runtime checks a home where untrusted values enter. The blocks below form one TypeScript module. Compile
with `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.

## Who should answer?

Two stories are voting in round 2. One has only an old estimate. The other has a current zero as well.
The first must refuse `no_cards_yet`. The second can reveal agreement on zero.

| Placement | What happens when estimates start retaining history? |
| --- | --- |
| Handler tests `room.story.estimates.length > 0` | An old vote can unlock reveal. Every caller must learn the storage rule |
| A service calls `isRevealable(room)` and writes a phase | The boolean loses the refusal reason. A second query may see different cards |
| `reveal(room)` asks `currentHand(story)`, then `outcomeOf(cards)` | One module selects the hand. One pure rule decides it. The room owns the phase and refusal order |

Keep the HTTP handler responsible for parsing, authorization, loading and conditional persistence. A module
earns its name by hiding a decision. A function like `currentHand` can be valuable even with one caller.
Keep a contractual adapter when it protects a client from representation changes.

## Where a word goes

| Meaning | TypeScript form | Example |
| --- | --- | --- |
| Allowed words | Literal tuple and indexed access | `type Face = (typeof FACES)[number]` |
| State with its own facts | Discriminated union | `VotingRoom \| RevealedRoom` |
| Command and roles | Named function and object argument | `recordEstimate(room, { by, card })` |
| Domain refusal | Value carrying a finite reason | `{ refused: "voting_closed" }` |
| Decision and payload | Tagged alternatives | `{ kind: "agreed", on: 0 }` |
| A sentence per reason | `satisfies Record<Reason, string>` | `sentences.en.no_cards_yet` |
| Query about a collection | Predicate and array methods | `estimates.filter(e => e.round === story.round)` |

## Parse at the edge

```ts
const FACES = ["0", "1", "2", "3", "5", "8", "13", "?", "coffee"] as const;
type Face = (typeof FACES)[number];
type Card = { readonly face: Face };

function parseCard(input: unknown): Card {
  const face = FACES.find(word => word === input);
  if (face === undefined) throw new RangeError("unknown card");
  return { face };
}
```

A literal such as `{ face: "7" }` cannot satisfy `Card`. A JSON value still needs parsing. Map malformed input
to the transport's input error. Validate persisted phases, positive integral rounds and ownership when
constructing a room as well. An explicit `x is Card` annotation can lie in either direction. Prefer returning
the checked value. Reserve predicates for tests that characterize the whole type, including the false branch.

## Decisions

Here coffee wins. A question mark abstains when numbers are present. All question marks mean `unsure`.
An empty hand is waiting. Confirm these example policies with the team before reusing them.

```ts
type Decision =
  | { readonly kind: "break" }
  | { readonly kind: "unsure" }
  | { readonly kind: "agreed"; readonly on: number }
  | { readonly kind: "split"; readonly low: number; readonly high: number };
type Outcome = { readonly kind: "waiting" } | Decision;

function outcomeOf(cards: readonly Card[]): Outcome {
  if (cards.length === 0) return { kind: "waiting" };
  let range: { low: number; high: number } | undefined;
  for (const { face } of cards) {
    if (face === "coffee") return { kind: "break" };
    if (face === "?") continue;
    const points = Number(face);
    if (range === undefined) range = { low: points, high: points };
    else {
      range.low = Math.min(range.low, points);
      range.high = Math.max(range.high, points);
    }
  }
  if (range === undefined) return { kind: "unsure" };
  const { low, high } = range;
  return low === high ? { kind: "agreed", on: low } : { kind: "split", low, high };
}

function describeOutcome(outcome: Outcome): string {
  switch (outcome.kind) {
    case "waiting": return "Waiting for cards.";
    case "break": return "Time for a break.";
    case "unsure": return "Nobody gave a number.";
    case "agreed": return `Agreed on ${outcome.on}.`;
    case "split": return `Split from ${outcome.low} to ${outcome.high}.`;
    default: return outcome satisfies never;
  }
}
```

Zero is a valid estimate. An explicit empty case avoids treating zero as missing or taking extrema of an
empty array. A new alternative breaks the exhaustive switch until it has a sentence.

## States

A revealed room must have a decision. A waiting result can never be that decision. A lobby has no story
to ask. Estimates retain history, so the story module selects the current hand.

```ts
type Estimate = { readonly round: number; readonly by: string; readonly card: Card };
type Story = { readonly round: number; readonly estimates: readonly Estimate[] };
type Roster = { readonly members: readonly string[] };
type VotingRoom = Roster & { readonly phase: "voting"; readonly story: Story };
type RevealedRoom = Roster & {
  readonly phase: "revealed";
  readonly story: Story;
  readonly outcome: Decision;
};
type Room = VotingRoom | RevealedRoom | (Roster & { readonly phase: "lobby" | "finished" });

function currentHand(story: Story): readonly Card[] {
  return story.estimates.filter(e => e.round === story.round).map(e => e.card);
}
```

## Commands and refusals

Give a command the narrowest state its caller can guarantee. Here the caller can load any phase, so commands
take `Room` and return precise refusals. After narrowing, the compiler knows when a story exists. The example
retains each submission. Use the application's actual replacement rules and authenticated identity.

```ts
type Reason = "voting_closed" | "not_in_room" | "already_revealed"
  | "no_cards_yet" | "not_revealed" | "too_many_rounds";
type Refusal = { readonly refused: Reason };
const MAX_ROUNDS = 3;

function recordEstimate(room: Room, { by, card }: { by: string; card: Card }): VotingRoom | Refusal {
  if (room.phase !== "voting") return { refused: "voting_closed" };
  if (!room.members.includes(by)) return { refused: "not_in_room" };
  const { story } = room;
  const estimate = { round: story.round, by, card };
  return { ...room, story: { ...story, estimates: [...story.estimates, estimate] } };
}

function reveal(room: Room): RevealedRoom | Refusal {
  if (room.phase === "revealed") return { refused: "already_revealed" };
  if (room.phase !== "voting") return { refused: "voting_closed" };
  const outcome = outcomeOf(currentHand(room.story));
  if (outcome.kind === "waiting") return { refused: "no_cards_yet" };
  return { ...room, phase: "revealed", outcome };
}

function revote(room: Room): VotingRoom | Refusal {
  if (room.phase !== "revealed") return { refused: "not_revealed" };
  if (room.story.round >= MAX_ROUNDS) return { refused: "too_many_rounds" };
  const story = { ...room.story, round: room.story.round + 1 };
  return { phase: "voting", members: room.members, story };
}
```

The new voting room deliberately leaves the old outcome out. A spread of the whole revealed room could leak
that property into serialized data despite the return type. `readonly` also permits changes through mutable
aliases. Check the actual output keys and the original input after each command.

## Sentences and effects

```ts
type Locale = "en" | "ja";
const sentences = {
  en: {
    voting_closed: "Voting is closed.",
    not_in_room: "You are not in this room.",
    already_revealed: "The cards are already visible.",
    no_cards_yet: "Nobody has played a card yet.",
    not_revealed: "Reveal the cards before voting again.",
    too_many_rounds: `A story can have at most ${MAX_ROUNDS} rounds.`,
  },
  ja: {
    voting_closed: "投票は締め切られました。",
    not_in_room: "この部屋に参加していません。",
    already_revealed: "カードはすでに公開されています。",
    no_cards_yet: "まだ誰もカードを出していません。",
    not_revealed: "再投票の前にカードを公開してください。",
    too_many_rounds: `投票は1件につき${MAX_ROUNDS}回までです。`,
  },
} satisfies Record<Locale, Record<Reason, string>>;
```

For `const result = reveal(room)`, test `"refused" in result` on that known union. Return
`sentences[locale][result.refused]` on refusal. Verify actual rendered text too. The key check permits an
empty string and cannot check an external translation file.

On success, persist against the version you read. If the version changed, reload and re-evaluate the rule
before retrying when the operation permits retries. Test two competing writers and duplicate delivery.
Keep network errors distinct from domain refusals. Emit effects only for a successful write and use the
project's transaction or outbox protocol where delivery matters.

## Review prompts

- Can a caller construct a revealed room without a decision? Does the parser reject invalid data at runtime?
- If a visitor tries to vote after reveal, which refusal wins? Does an earlier round affect the new hand?
- Try zero, all `?`, coffee plus a number, and round 3. Check the state, payload and rendered sentence.
- For a language-service rename, inspect string keys, routes, serialized values and consumers outside the
  TypeScript project. Check the emitted API and wire data before treating it as a local refactoring.

## Sources

[Parse, don’t validate](https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/),
[Easy domain modelling with types](https://blog.ploeh.dk/2016/11/28/easy-domain-modelling-with-types/),
[TypeScript narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html),
[readonly properties](https://www.typescriptlang.org/docs/handbook/2/objects.html#readonly-properties),
[satisfies](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html) and
[type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html).
