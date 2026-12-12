# The dialect in TypeScript

Read this when the project is TypeScript. It says which slot of the language holds each kind of domain word,
and what the check reads from that slot. These forms come from TypeScript's own grammar and compile under
`strict` (TypeScript 5.9.3). This skill's check was developed on a Rails app, so no row here was run through a finished check
yet: prove yours with the table in SKILL.md before you trust it.

The compiler already holds a part of the dialect: which words exist. It does not hold where each word is
said. `tsc` passes when a command starts to refuse in one more situation. The check still runs the app.

## Which form says what

| The domain says | Say it with | Not with | The check reads |
| --- | --- | --- | --- |
| A person does something to the thing | A function named by the domain's verb that returns what happened: `reveal(room)` | `updateRoom(room, { phase })`, a setter | One line per command and situation: `ok` |
| "No, because ..." | A returned member of a union with a literal reason: `{ ok: false, reason: "voting_closed" }` | `throw new Error("...")`, `null`, `false` | `refuse:voting_closed` |
| The sentence the page shows for a refusal (the error message) | One object per locale, keyed by the reason, held to the reasons with `satisfies Record<Reason, string>` | A string beside the `return`, a key built with `+` | One line per reason and locale |
| Where the thing is in its life | One `as const` table of transitions, the phase type taken from it, and one function that reads it | Assignments to `room.phase` in many functions | The source rule "only `transition` makes a phase" |
| A decision with more than two answers | A union with a `kind` field, read by a `switch` that ends in `never` | Optional fields, a pair of booleans | One line per input: `agreed on 5` |
| A fixed set of kinds | `const FACES = [...] as const` and `type Face = (typeof FACES)[number]` | `enum`, a bare `string` | Every member appears as an input |
| An id, or a number with a unit or a range | A branded type with one function that makes it | A bare `string` or `number`, a cast with `as` | A refused construction is a line too |
| The same shape for each kind | An object keyed by the kind, held with `satisfies Record<Kind, Rule>` | A `Proxy`, a decorator, a key built from strings | The word is in the source, so the source rules can find it |
| Data from outside | One function at the edge that turns `unknown` into a domain value or a refusal | `as Room` on parsed JSON | A line per bad input |

## The forms, as code

Words, a refusal, and the table of the thing's life:

```ts
const REASONS = ["already_revealed", "story_not_open", "illegal_transition", "points_out_of_range"] as const;
type Reason = (typeof REASONS)[number];

type Outcome<T> = { ok: true; value: T } | { ok: false; reason: Reason };
const refuse = (reason: Reason): { ok: false; reason: Reason } => ({ ok: false, reason });

const TRANSITIONS = {
  lobby: ["voting"],
  voting: ["revealed"],
  revealed: ["voting", "finished"],
  finished: [],
} as const;
type Phase = keyof typeof TRANSITIONS;

type Room = { readonly phase: Phase; readonly storyOpen: boolean };

function transition(room: Room, to: Phase): Outcome<Room> {
  const next: readonly Phase[] = TRANSITIONS[room.phase];
  return next.includes(to) ? { ok: true, value: { ...room, phase: to } } : refuse("illegal_transition");
}

function reveal(room: Room): Outcome<Room> {
  if (room.phase === "revealed") return refuse("already_revealed");
  if (!room.storyOpen) return refuse("story_not_open");
  return transition(room, "revealed");
}
```

A reason and its sentences. A reason with no sentence does not compile:

```ts
const en = {
  already_revealed: "The cards are already on the table.",
  story_not_open: "This story is not open.",
  illegal_transition: "The room cannot do that now.",
  points_out_of_range: "Points are 0 to 100.",
} satisfies Record<Reason, string>;
```

A decision, and a reader that the compiler holds to every answer:

```ts
type RoundOutcome = { kind: "waiting" } | { kind: "agreed"; on: number } | { kind: "split"; low: number; high: number };

function say(outcome: RoundOutcome): string {
  switch (outcome.kind) {
    case "waiting":
      return "waiting";
    case "agreed":
      return `agreed on ${outcome.on}`;
    case "split":
      return `split ${outcome.low} to ${outcome.high}`;
    default: {
      const missed: never = outcome;
      return missed;
    }
  }
}
```

A value that cannot be wrong:

```ts
type Points = number & { readonly __brand: "Points" };

function points(value: number): Outcome<Points> {
  return Number.isInteger(value) && value >= 0 && value <= 100
    ? { ok: true, value: value as Points }
    : refuse("points_out_of_range");
}
```

`points` holds the one `as` of the type. The source rule of the check is "no other file casts to `Points`".

## How to choose

- A new refusal is a new member of `REASONS` and a new sentence in every locale. The compiler then names each
  reader that does not know the word yet.
- Return a refusal the domain expects. Throw only for what no person caused: a bug, a lost connection. A
  `catch` gets `unknown`, so a thrown reason has left the types.
- Name the reason by what is true of the thing (`voting_closed`), not by what the caller did wrong
  (`invalid_request`) and not by the mechanism (`validation_failed`).
- One spelling for a word in every layer. If the database says `voting_closed`, the union says
  `"voting_closed"`, and no mapper turns it into `VotingClosed`.
- Keep the decision in a function of plain values. A function that awaits the database cannot be asked every
  question in seconds.
- A class is fine where the framework has one. The rule is the same: the method is the domain's verb, and what
  it returns is one of the words.

## What TypeScript does that you must know

- Types are gone when the code runs. A reason that arrives from JSON, a database or another service is any
  string. Check it at the edge against `REASONS`, the same list the type comes from.
- `as`, `any`, `!` and `@ts-expect-error` let a word past the compiler. Count them in the source rules of the
  check, keep the count in a file, and let it only go down.
- A `switch` with no `never` in its `default` stays green when a member is added. So does an `if` chain.
- `enum`, `namespace` and constructor parameter properties are not erasable syntax. Node's type stripping
  refuses them, and `erasableSyntaxOnly` (TypeScript 5.8) makes the compiler refuse them too. An `as const`
  list says the same set.
- `satisfies` (TypeScript 4.9) checks an object against a type and keeps its literal types. A type annotation
  (`const en: Record<Reason, string>`) replaces the object's own type, so its literal values are lost.
- An object type takes extra keys from a variable without a word. A sentence for a reason that no longer
  exists stays in a locale unless the check compares the keys with `REASONS` when it runs.
- `readonly` holds only in the types. The check asks the app after each command, so a write that slipped past
  a cast still shows as a changed line.
- Run each question on a fresh copy of the state, or inside a transaction that rolls back. Module state
  (a cache, a singleton) carries one question's answer into the next.
