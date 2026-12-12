# Writing the dialect in TypeScript

Read this when you write or review domain code in a TypeScript project. The aim is code a person of the
domain can read aloud: every name is the domain's word, and every piece of grammar is TypeScript's own, used
with the meaning its readers already know. In TypeScript the types can say a large part of the domain, so a
wrong sentence often does not compile.

The code here compiles under `strict` with TypeScript 5.9.3. It was not yet used on a real project through
this skill.

## The same rule, twice

In the framework's words:

```ts
async function reveal(req: Request, res: Response) {
  const room = await db.rooms.findById(req.params.id);
  const item = room.items[room.currentIndex];
  if (room.status === 1 && item.estimates.filter((e: any) => e.round === item.round).length > 0) {
    await db.rooms.update(room.id, { status: 2 });
    res.redirect(`/rooms/${room.id}`);
  } else {
    res.status(400).send("Cannot reveal");
  }
}
```

In the dialect:

```ts
function reveal(room: VotingRoom): RevealedRoom | Refusal {
  if (isUnplayed(room.story)) return refuse("no_cards_yet");
  return { ...room, phase: "revealed", outcome: outcomeOf(room.story.cards) };
}
```

The second has no new mechanism. The type of the argument says the room is voting, the return type says what
can come back, and the names are the domain's. And the question about the story is asked of the story.

## First, who is asked

Words come second. A domain word in the wrong module is an extra hop for the reader, and nothing more. This
has domain words everywhere and is harder to read than the handler it replaced:

```ts
// policies/revealPolicy.ts
export const isRevealable = (room: any): boolean =>
  room.phase === "voting" && room.items[room.currentIndex].estimates.some((e: any) => e.round === room.round);

// services/roomRevealer.ts
export function revealRoom(room: any) {
  if (!isRevealable(room)) throw new Error("cannot_reveal");
  return { ...room, phase: "revealed" };
}
```

The reader opens three files to learn one rule. `isRevealable` knows the fields of a room, of a story and of
a card, so a change to any of them breaks it. Two refusals became one. Placed, the module of each type holds
the questions about that type, and a command asks them:

```ts
// story.ts
export const isUnplayed = (story: Story): boolean => story.cards.length === 0;

// room.ts
export function reveal(room: VotingRoom): RevealedRoom | Refusal {
  if (isUnplayed(room.story)) return refuse("no_cards_yet");
  return { ...room, phase: "revealed", outcome: outcomeOf(room.story.cards) };
}
```

Check the placing before you choose the words:

- **Ask the one that holds the facts.** A function sits in the module of the type whose fields it reads.
  When it reads another type's fields more than its own, it belongs there.
- **Ask a neighbour, not a neighbour's parts.** `isUnplayed(room.story)`, not
  `room.story.cards.filter((c) => c.round === room.story.round).length === 0`. The second line is the
  story's rule written in the room.
- **Every name hides something.** If the body is one call with the same arguments, the name is a hop with
  nothing behind it. Inline it.
- **A name promises what the body does, and no more.** An `is...` that writes, or a `reveal` that also sends
  mail, makes every later reader check the body.
- **A word seen once is not yet a word.** Keep the line where it is until the domain names it or a second
  place needs it. When an extracted function grows a parameter that switches what it does, inline it back.
- **One command reads in one place.** Guards, then the new value, top to bottom. Each thing it asks is one
  question. A rule spread over five small modules is not five times clearer.

## Where a domain word goes

| You want to say | TypeScript already has | Reads as |
| --- | --- | --- |
| A fixed set of words | An `as const` list and the union taken from it | `type Face = (typeof FACES)[number]` |
| The thing is in a state | A union of object types with a literal `phase` | `VotingRoom \| RevealedRoom` |
| A question that the compiler remembers | A type predicate | `isNumber(card)` narrows to `NumberCard` |
| A person does something | A function named by the domain's verb, typed by the states it joins | `reveal(room: VotingRoom): RevealedRoom \| Refusal` |
| Who, what, and with what | One object parameter with named roles | `recordEstimate(room, { by: aki, card })` |
| "No, because ..." | A returned value with a literal reason | `refuse("voting_closed")` |
| A decision with several answers | A union with a `kind`, read by a `switch` | `{ kind: "agreed", on: 5 }` |
| The same shape for each word | An object held with `satisfies Record<Word, ...>` | `SENTENCES` |
| A question about many things | Array methods with named predicates | `cards.every(isNumber)`, `cards.some(isBreak)` |
| A word built from words | A template literal type | `` type EventName = `story_${"opened" \| "agreed"}` `` |

## The forms, as code

### Words and values

```ts
const FACES = ["0", "1", "2", "3", "5", "8", "13", "?", "coffee"] as const;
type Face = (typeof FACES)[number];
type NumberFace = Exclude<Face, "?" | "coffee">;

type Card = { readonly face: Face };
type NumberCard = { readonly face: NumberFace };

const card = (face: Face): Card => ({ face });
const isNumber = (c: Card): c is NumberCard => c.face !== "?" && c.face !== "coffee";
const isBreak = (c: Card): boolean => c.face === "coffee";
const pointsOf = (c: NumberCard): number => Number(c.face);

const isUnplayed = (story: Story): boolean => story.cards.length === 0;

card("8");
// card("7") does not compile: "7" is not a Face.
```

### States

Each state is a type of its own, and holds only what is true in that state:

```ts
type Story = { readonly title: string; readonly round: number; readonly cards: readonly Card[] };

type LobbyRoom = { readonly phase: "lobby" };
type VotingRoom = { readonly phase: "voting"; readonly story: Story };
type RevealedRoom = { readonly phase: "revealed"; readonly story: Story; readonly outcome: Outcome };
type Room = LobbyRoom | VotingRoom | RevealedRoom;
```

A revealed room has an outcome. A lobby has no story to ask about. Nobody writes `room.outcome!`.

### Decisions

```ts
type Outcome =
  | { readonly kind: "waiting" }
  | { readonly kind: "break" }
  | { readonly kind: "agreed"; readonly on: number }
  | { readonly kind: "split"; readonly low: number; readonly high: number };

function outcomeOf(cards: readonly Card[]): Outcome {
  if (cards.length === 0) return { kind: "waiting" };
  if (cards.some(isBreak)) return { kind: "break" };

  const points = cards.filter(isNumber).map(pointsOf);
  const low = Math.min(...points);
  const high = Math.max(...points);
  return low === high ? { kind: "agreed", on: low } : { kind: "split", low, high };
}

function say(outcome: Outcome): string {
  switch (outcome.kind) {
    case "waiting":
      return "waiting for cards";
    case "break":
      return "time for a break";
    case "agreed":
      return `agreed on ${outcome.on}`;
    case "split":
      return `split from ${outcome.low} to ${outcome.high}`;
    default:
      return outcome satisfies never;
  }
}
```

`cards.filter(isNumber)` gives `NumberCard[]`, so `pointsOf` needs no check. A new kind of outcome stops the
build at `say` until someone gives it words.

### Commands and refusals

```ts
const REASONS = ["voting_closed", "no_cards_yet", "too_many_rounds", "not_in_room"] as const;
type Reason = (typeof REASONS)[number];
type Refusal = { readonly refused: Reason };

const refuse = (reason: Reason): Refusal => ({ refused: reason });
const isRefusal = (x: object): x is Refusal => "refused" in x;

const MAX_ROUNDS = 3;

function reveal(room: VotingRoom): RevealedRoom | Refusal {
  if (isUnplayed(room.story)) return refuse("no_cards_yet");
  return { ...room, phase: "revealed", outcome: outcomeOf(room.story.cards) };
}

function revote(room: RevealedRoom): VotingRoom | Refusal {
  if (room.story.round >= MAX_ROUNDS) return refuse("too_many_rounds");
  const { outcome, ...rest } = room;
  return { ...rest, phase: "voting", story: { ...room.story, round: room.story.round + 1, cards: [] } };
}

function recordEstimate(room: Room, { by, card }: { by: Participant; card: Card }): VotingRoom | Refusal {
  if (room.phase !== "voting") return refuse("voting_closed");
  if (!by.inRoom) return refuse("not_in_room");
  return { ...room, story: { ...room.story, cards: [...room.story.cards, card] } };
}

type Participant = { readonly name: string; readonly inRoom: boolean };
```

Each guard is one line that reads "if this, refuse with that". `reveal` takes a `VotingRoom`, so "reveal a
lobby" is not a refusal to write. It is a call that does not compile. Where the state is not known until the
code runs, as in `recordEstimate`, the guard and its word say it.

### One table per word

```ts
const SENTENCES = {
  voting_closed: "Voting is closed.",
  no_cards_yet: "Nobody has played a card yet.",
  too_many_rounds: "This story has had its three rounds.",
  not_in_room: "You are not in this room.",
} satisfies Record<Reason, string>;
```

A reason with no sentence does not compile. The same form holds a rule, a price, or a next state per word.

## Keep the meaning TypeScript readers already know

A dialect uses the host's grammar. It does not give that grammar a second meaning.

- A function that starts with `is` returns a boolean and changes nothing. When it can narrow, write the
  type predicate.
- A thrown error is for what no person caused: a bug, a lost connection. A refusal the domain expects is a
  returned value, so the caller's types hold it.
- `readonly` data and a returned new value. A command that changes its argument cannot be read as a sentence
  about before and after.
- `async` belongs to the edge that loads and saves. A rule or a command of plain values is asked without
  `await`.
- A literal union for a set of words, not `enum`: the word in the code is the word in the data, and Node's
  type stripping runs it.
- One spelling for a word in every layer. If the data says `voting_closed`, the code does not say
  `VotingClosed`.

## Words that are not the domain's

| Instead of | Say |
| --- | --- |
| `RoomManager`, `EstimateService`, `RevealHandler` | The verb as a function: `reveal(room)` |
| `process`, `handle`, `execute`, `run` | The domain's verb |
| `status`, `type`, `data`, `info`, `flag` | The domain's noun: `phase`, `kind`, `card` |
| `status === 2`, `type === "poker"` | A literal the domain says: `phase === "revealed"` |
| `reveal(room, true)` | A second verb, or a named role: `forceReveal(room)` |
| `outcome?: number` and `agreed: boolean` on one type | A union with a `kind` |
| `string` for an id, a face, a reason | The literal union or the branded type |
| `as Room`, `any`, `room.outcome!` | A type predicate, or a state type that has the field |
| A decorator, a `Proxy`, a key built with `+` | A plain function and an `as const` table |

When the code needs a word the domain does not have yet, stop and ask for the word. A name made of framework
words (`RoomStateTransitionValidator`) is a sign that the domain word is missing.
