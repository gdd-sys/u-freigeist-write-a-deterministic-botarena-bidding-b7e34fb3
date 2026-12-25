/*
 * Strategy note — margin-aware, scarcity-aware sealed bidding.
 *
 * Cost is 3 points per capacity unit, so an order's quality is its
 * margin per unit at the ceiling: (ceiling - 3*size) / size. Capacity
 * (24 units) is far scarcer than total demand (30 orders averaging
 * 3 units), so early capacity has a high opportunity cost: thin-margin
 * orders are passed while many orders remain, and the pass threshold
 * falls as capacity grows abundant relative to the orders left, reaching
 * "bid on anything profitable" in the endgame, where unused capacity is
 * worthless. When bidding, the bid sits a fraction of the headroom above
 * the minimum valid bid (3*size + 1): the fraction is smaller (more
 * aggressive, likelier to win) on high-margin orders and when capacity
 * is abundant or the duel is ending, and larger (only win at a good
 * price, preserving capacity) when capacity is scarce. Seat 2 shades
 * one point lower to break ties it would otherwise lose; seat 1 keeps
 * the point, since ties already go its way. On the last order the
 * minimum valid bid maximises the chance of taking any profit at all.
 * Every decision is a pure function of the five numbers on the line —
 * no randomness, no clock, no state — so reruns are byte-identical.
 * Where no valid bid exists (ceiling at or below cost, or size above
 * the capacity left) the answer is always "pass".
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export interface Moment {
  order: number;
  size: number;
  ceiling: number;
  capacity: number;
  seat: number;
}

const COST_PER_UNIT = 3;
const ORDERS_PER_DUEL = 30;

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** Decide one moment: a valid whole-number bid, or "pass". Pure and deterministic. */
export function decide(m: Moment): string {
  const cost = COST_PER_UNIT * m.size;
  const minBid = cost + 1;
  // No valid bid exists: ceiling not above cost, or not enough capacity.
  if (m.size > m.capacity || m.ceiling < minBid) return "pass";

  const remaining = clamp(ORDERS_PER_DUEL + 1 - m.order, 1, ORDERS_PER_DUEL);
  // Last order: unused capacity is worthless, take maximum win chance.
  if (remaining === 1) return String(minBid);

  const marginPerUnit = (m.ceiling - cost) / m.size;
  const capacityPerOrder = m.capacity / remaining;

  // Selectivity: require more margin per unit the scarcer capacity is
  // relative to the orders still to come. Spending the very last units
  // early demands an extra premium, since it forfeits every later order.
  let threshold = Math.max(0, 2.3 - 1.05 * capacityPerOrder);
  if (m.capacity === m.size && remaining > 5) threshold += 0.5;
  if (marginPerUnit < threshold) return "pass";

  // Bid placement: a fraction of the headroom above the minimum bid.
  // Aggressive (small fraction) on rich orders, with abundant capacity,
  // and late; patient (large fraction) when capacity is scarce.
  const scarcityAdj = clamp(0.18 * (0.8 - capacityPerOrder), -0.18, 0.18);
  const endgameAdj = remaining <= 3 ? -0.07 * (4 - remaining) : 0;
  const fraction = clamp(
    0.78 - 0.04 * Math.min(marginPerUnit, 5) + scarcityAdj + endgameAdj,
    0.05,
    0.9,
  );
  const headroom = m.ceiling - minBid;
  let bid = minBid + Math.floor(fraction * headroom);

  // Seat 2 loses ties, so undercut by one where there is room; seat 1
  // wins ties and keeps the point.
  if (m.seat === 2 && bid > minBid) bid -= 1;

  // Belt and braces: never emit anything outside the valid range.
  bid = clamp(bid, minBid, m.ceiling);
  return String(bid);
}

/** Parse the whole input text (N, then N lines of five integers) and answer each line. */
export function answerAll(text: string): string {
  const nums = text.split(/\s+/).filter((s) => s.length > 0).map(Number);
  if (nums.length === 0) return "";
  const n = Math.trunc(nums[0]);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const base = 1 + i * 5;
    const [order, size, ceiling, capacity, seat] = nums.slice(base, base + 5);
    if ([order, size, ceiling, capacity, seat].some((v) => v === undefined || Number.isNaN(v))) {
      out.push("pass");
    } else {
      out.push(decide({ order, size, ceiling, capacity, seat }));
    }
  }
  return out.length === 0 ? "" : out.join("\n") + "\n";
}

function main(): void {
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  if (existsSync(inputDir)) {
    const inputs = readdirSync(inputDir).filter((f) => f.endsWith(".in")).sort();
    if (inputs.length > 0) {
      mkdirSync(outputDir, { recursive: true });
      for (const file of inputs) {
        const text = readFileSync(join(inputDir, file), "utf8");
        writeFileSync(join(outputDir, file.replace(/\.in$/, ".out")), answerAll(text));
      }
      return;
    }
  }
  // Fallback for local use: read stdin, write stdout.
  const text = readFileSync(0, "utf8");
  process.stdout.write(answerAll(text));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
