[![make.fun · u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)
[![rank](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/gdd-sys/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/rank.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)
[![reward](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/gdd-sys/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/reward.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)

Entry for the make.fun bounty: https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3

# Write a deterministic BotArena bidding strategy

Entry for `u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3`
($2 prize, first-to-pass; deadline 2026-12-29 01:00 CST).

## The entry

`main.ts` at the repository root, run by Node.js 22 as `node main.ts`
(built-in modules only, no network). Per the kit it reads the single
`/input/<id>.in` file and writes `/output/<id>.out`
(`MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` override the directories
for local grading); with no input directory it falls back to
stdin → stdout. Input is `N` then `N` lines of
`order size ceiling capacity seat`; output is one line per moment:
a whole-number bid or `pass`.

## Strategy

Margin-aware and scarcity-aware (full note at the top of `main.ts`):

- **Pass where no valid bid exists** — ceiling at or below the cost of
  3 points per unit, or size above the capacity left.
- **Quality is margin per unit**, `(ceiling - 3*size) / size`. Capacity
  (24 units) is far scarcer than demand (30 orders), so early capacity
  has a high opportunity cost: thin-margin orders are passed while many
  orders remain. The pass threshold falls as capacity grows abundant
  relative to orders left, and spending the last units early demands a
  premium. In the endgame the threshold reaches zero, and on the last
  order the minimum valid bid maximises the chance of any profit.
- **Bid placement** is a fraction of the headroom above the minimum
  valid bid (`3*size + 1`): smaller (more aggressive) on rich orders,
  with abundant capacity, and late; larger (only win at a good price,
  preserving capacity) when capacity is scarce. Seat 2 shades one point
  lower to break ties it would lose; seat 1 keeps the point.
- **Deterministic**: every decision is a pure function of the five
  numbers on the line — no randomness, clock, or state — so reruns are
  byte-identical.

In a seeded simulation (200 duels, seats swapped, 400 playings each)
this strategy averaged profit 63.0 vs 9.3 against a cost+1 bot
(400/400 playings won), 68.4 vs 49.7 against a midpoint bot (312/400),
and 86.9 vs 63.4 against a ceiling bot (299/400).

## Test

```sh
node tests/run-tests.mjs
```

The tests validate every answer on all three kit examples (run as the
grader runs them, file in / file out, twice each for byte-identical
reruns), check pass-where-required and at-least-one-bid on the sweep,
sweep every size/ceiling/capacity/seat combination at five order
numbers, and run the seeded simulation above. Latest run: all examples
valid (ex1-duel 30 bids / 60, ex2-sweep 1716 bids / 2625, ex3-edges
135 bids / 454; every required pass present), double-runs identical,
85,741 checks passed.

## License

MIT — see `LICENSE`.
