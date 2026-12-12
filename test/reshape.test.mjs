// Exercise the code people copy from the references. No test files ship with the plugin.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const references = new URL('../plugins/reshape/skills/domain-dialect/references/', import.meta.url);

function examples(file, language) {
  const md = readFileSync(new URL(file, references), 'utf8');
  return [...md.matchAll(/^```(\w+)\r?\n([\s\S]*?)^```\r?$/gm)]
    .filter(match => match[1] === language).map(match => match[2]).join('\n');
}

function run(program, args, options = {}) {
  const result = spawnSync(program, args, { encoding: 'utf8', timeout: 30_000, ...options });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return result.stdout;
}

// All 820 ordered hands up to three cards. The oracle uses distinct, sorted numeric faces.
const faces = ['0', '1', '2', '3', '5', '8', '13', '?', 'coffee'];
const hands = [[]];
for (const hand of hands) {
  if (hand.length < 3) for (const face of faces) hands.push([...hand, face]);
}

function expected(hand) {
  if (!hand.length) return [{ kind: 'waiting' }, 'Waiting for cards.'];
  if (hand.includes('coffee')) return [{ kind: 'break' }, 'Time for a break.'];
  const points = [...new Set(hand.filter(face => face !== '?').map(Number))].sort((a, b) => a - b);
  if (!points.length) return [{ kind: 'unsure' }, 'Nobody gave a number.'];
  const low = points[0], high = points.at(-1);
  if (points.length === 1) return [{ kind: 'agreed', on: low }, `Agreed on ${low}.`];
  return [{ kind: 'split', low, high }, `Split from ${low} to ${high}.`];
}

function checkHands(output) {
  const results = JSON.parse(output);
  assert.equal(results.length, hands.length);
  hands.forEach((hand, index) => assert.deepEqual(results[index], expected(hand), JSON.stringify(hand)));
}

test('TypeScript reference checks the hand, command sequence and original input', t => {
  const dir = mkdtempSync(join(tmpdir(), 'reshape-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'example.ts');
  const code = examples('typescript.md', 'ts') + `
function check(condition: boolean, expectation: string): asserts condition {
  if (!condition) throw new Error(expectation);
}

// @ts-expect-error A revealed room cannot still be waiting.
const invalid: Decision = { kind: "waiting" };
let rejected = false;
try { parseCard("7"); } catch (e) { rejected = e instanceof RangeError; }
check(rejected, "reject unknown face 7");

const card = parseCard("0");
const room: VotingRoom = { phase: "voting", members: ["A"],
  story: { round: 2, estimates: [{ round: 1, by: "A", card: parseCard("8") }] } };
const original = JSON.stringify(room);
const empty = reveal(room);
check("refused" in empty && empty.refused === "no_cards_yet", "an old vote cannot unlock reveal");
const visitor = recordEstimate(room, { by: "B", card });
check("refused" in visitor && visitor.refused === "not_in_room", "visitors cannot vote");
const played = recordEstimate(room, { by: "A", card });
check(!("refused" in played), "a member can play zero");
const shown = reveal(played);
check(!("refused" in shown) && shown.outcome.kind === "agreed" && shown.outcome.on === 0, "zero agrees despite a previous round of eight");
const again = reveal(shown);
check("refused" in again && again.refused === "already_revealed", "a second reveal fails with already_revealed");
const afterReveal = recordEstimate(shown, { by: "B", card });
check("refused" in afterReveal && afterReveal.refused === "voting_closed", "phase guard comes before membership");
const next = revote(shown);
check(!("refused" in next) && next.story.round === 3 && !("outcome" in next), "revote starts round 3 without the old outcome");
check(currentHand(next.story).length === 0 && next.story.estimates.length === 2, "revote keeps history but clears the hand");
const last = recordEstimate(next, { by: "A", card });
check(!("refused" in last), "a member can vote in round 3");
const final = reveal(last);
check(!("refused" in final), "round 3 can be revealed");
const limit = revote(final);
check("refused" in limit && limit.refused === "too_many_rounds", "round 3 must refuse revote with too_many_rounds");
const legacy = revote({ ...final, story: { ...final.story, round: 4 } });
check("refused" in legacy && legacy.refused === "too_many_rounds", "a stored round 4 still refuses");
check(JSON.stringify(room) === original && shown.story.round === 2, "commands must preserve the original room and previously revealed story");
for (const table of Object.values(sentences)) {
  check(Object.values(table).every(s => s.trim() !== ""), "all reason sentences must have content");
}

const hands: string[][] = ${JSON.stringify(hands)};
console.log(JSON.stringify(hands.map(hand => {
  const result = outcomeOf(hand.map(parseCard));
  return [result, describeOutcome(result)];
})));
`;
  writeFileSync(file, code);
  if (spawnSync('tsc', ['--version']).error?.code === 'ENOENT') {
    if (!process.features.typescript) return t.skip('requires tsc or Node with TypeScript support');
    t.diagnostic('tsc unavailable, running examples without type checking');
    checkHands(run(process.execPath, [file]));
  } else {
    run('tsc', ['--strict', '--noUncheckedIndexedAccess', '--exactOptionalPropertyTypes',
      '--target', 'ES2022', '--noEmitOnError', file], { cwd: dir });
    checkHands(run(process.execPath, [join(dir, 'example.js')]));
  }
});

const ruby = examples('ruby-rails.md', 'ruby');
const rubyVersion = spawnSync('ruby', ['-e', 'exit(defined?(Data) ? 0 : 1)']);
const needsRuby = rubyVersion.status === 0 ? false : 'requires Ruby 3.2+';

test('Ruby reference handles every hand and protects card values', { skip: needsRuby }, () => {
  const [values] = ruby.split('class Participant < ApplicationRecord');
  checkHands(run('ruby', ['-rjson', '-e', values + `
face = +"8"
card = Card[face]
face.replace("7")
raise unless card.face == "8" && card.face.frozen?
begin
  Card["7"]
  raise "accepted invalid card"
rescue ArgumentError
end
puts JSON.generate(JSON.parse(STDIN.read).map do |hand|
  result = PokerRound.new(hand.map { |f| Card[f] }).outcome
  [result, describe_outcome(result)]
end)
`], { input: JSON.stringify(hands) }));
});

test('Active Record reference preserves history and rolls back failed transitions', { skip: needsRuby }, t => {
  const gems = ['-ractive_record', '-rsqlite3'];
  const probe = spawnSync('ruby', [...gems, '-e', ''], { encoding: 'utf8' });
  if (probe.stderr.includes('cannot load such file')) return t.skip('requires Active Record and sqlite3');
  run('ruby', [...gems, '-'], { input: `
ActiveRecord::Base.establish_connection(adapter: "sqlite3", database: ":memory:")
ActiveRecord::Schema.define do
  create_table(:rooms) { |t| t.string :phase }
  create_table(:participants) { |t| t.references :room }
  create_table(:stories) { |t| t.references :room, index: { unique: true }; t.integer :round }
  create_table(:estimates) do |t|
    t.references :story
    t.references :participant
    t.integer :round
    t.string :face
  end
end
class ApplicationRecord < ActiveRecord::Base
  primary_abstract_class
end
${ruby}
def expect_refusal(reason)
  yield
  raise "expected refusal #{reason}"
rescue Room::Refused => error
  raise "expected #{reason}, got #{error.reason}" unless error.reason == reason
end

room = Room.create!(phase: :voting)
story = room.create_current_story!(round: 2)
member = room.participants.create!
visitor = Room.create!(phase: :lobby).participants.create!
story.estimates.create!(participant: member, round: 1, face: "8")
expect_refusal(:no_cards_yet) { room.reveal! }
expect_refusal(:not_in_room) { room.record_estimate!(by: visitor, card: Card["0"]) }
room.record_estimate!(by: member, card: Card["0"])
raise "expected agreement on zero" unless room.reveal! == { kind: :agreed, on: 0 }
expect_refusal(:already_revealed) { room.reveal! }
expect_refusal(:voting_closed) { room.record_estimate!(by: visitor, card: Card["5"]) }
block_transition = -> { throw :abort if voting? }
Room.before_update(block_transition)
begin
  room.revote!
  raise "transition should fail"
rescue ActiveRecord::RecordNotSaved
  raise "failed transition left changes" unless story.reload.round == 2 && room.reload.revealed?
end
Room.skip_callback(:update, :before, block_transition)
room.revote!
raise "revote lost history" unless room.reload.voting? && story.reload.round == 3 && story.estimates.count == 2
expect_refusal(:no_cards_yet) { room.reveal! }
room.record_estimate!(by: member, card: Card["?"])
raise "expected unsure" unless room.reveal! == { kind: :unsure }
expect_refusal(:too_many_rounds) { room.revote! }
raise "refusal changed state" unless story.reload.round == 3 && room.reload.revealed?
story.update!(round: 4)
expect_refusal(:too_many_rounds) { room.revote! }
` });
});
