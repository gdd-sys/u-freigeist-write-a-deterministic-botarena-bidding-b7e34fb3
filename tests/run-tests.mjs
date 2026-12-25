// Validation for the BotArena bidding entry. Run: node tests/run-tests.mjs
// Kit examples are read from MAKEFUN_KIT_DIR if set, else the dated kit path;
// the exhaustive-combination checks need no kit and always run.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { decide, answerAll } from "../main.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const kit = process.env.MAKEFUN_KIT_DIR ??
  join(process.env.HOME, "workspace/makefun/fresh-kits/kits-20261225/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3");

let checks = 0;
function ok(cond, msg) { checks++; assert.ok(cond, msg); }

/** Validate one answer against its moment; returns true if it is a bid. */
function validate(m, ans, where) {
  const minBid = 3 * m.size + 1;
  const validExists = m.size <= m.capacity && m.ceiling >= minBid;
  if (ans === "pass") return false;
  ok(/^[0-9]+$/.test(ans) && !/^0[0-9]/.test(ans), `${where}: malformed bid "${ans}"`);
  const bid = Number(ans);
  ok(validExists, `${where}: bid ${bid} where no valid bid exists ${JSON.stringify(m)}`);
  ok(bid >= minBid && bid <= m.ceiling, `${where}: bid ${bid} outside [${minBid}, ${m.ceiling}]`);
  ok(m.size <= m.capacity, `${where}: bid without capacity`);
  return true;
}
function parseInput(text) {
  const nums = text.split(/\s+/).filter(Boolean).map(Number);
  const n = nums[0]; const moments = [];
  for (let i = 0; i < n; i++) {
    const [order, size, ceiling, capacity, seat] = nums.slice(1 + i * 5, 6 + i * 5);
    moments.push({ order, size, ceiling, capacity, seat });
  }
  return moments;
}
function validateRun(moments, outText, where) {
  const lines = outText.endsWith("\n") ? outText.slice(0, -1).split("\n") : outText.split("\n");
  ok(lines.length === moments.length, `${where}: ${lines.length} answers for ${moments.length} moments`);
  let bids = 0, requiredPasses = 0;
  moments.forEach((m, i) => {
    const noValid = m.size > m.capacity || m.ceiling < 3 * m.size + 1;
    if (noValid) { requiredPasses++; ok(lines[i] === "pass", `${where} line ${i + 1}: must pass, got "${lines[i]}"`); }
    if (validate(m, lines[i], `${where} line ${i + 1}`)) bids++;
  });
  return { bids, passes: moments.length - bids, requiredPasses };
}

// --- Unit behaviour -------------------------------------------------------
ok(decide({ order: 30, size: 5, ceiling: 15, capacity: 24, seat: 1 }) === "pass", "ceiling == cost passes");
ok(decide({ order: 1, size: 5, ceiling: 28, capacity: 4, seat: 1 }) === "pass", "short capacity passes");
ok(decide({ order: 30, size: 2, ceiling: 20, capacity: 2, seat: 2 }) === "7", "last order bids minimum");
const rich = { order: 1, size: 1, ceiling: 28, capacity: 24, seat: 1 };
ok(decide(rich) !== "pass", "rich order is bid on");
ok(Number(decide({ ...rich, seat: 2 })) === Number(decide(rich)) - 1, "seat 2 shades one point lower");
ok(decide({ order: 1, size: 5, ceiling: 16, capacity: 24, seat: 1 }) === "pass", "thin early order passed to preserve capacity");

// --- Exhaustive combinations: every size/ceiling/capacity/seat -----------
for (const order of [1, 10, 20, 29, 30]) {
  const moments = [];
  for (let size = 1; size <= 5; size++)
    for (let ceiling = 8; ceiling <= 28; ceiling++)
      for (let capacity = 0; capacity <= 24; capacity++)
        for (const seat of [1, 2]) moments.push({ order, size, ceiling, capacity, seat });
  const text = moments.length + "\n" + moments.map(m => `${m.order} ${m.size} ${m.ceiling} ${m.capacity} ${m.seat}`).join("\n") + "\n";
  const out1 = answerAll(text), out2 = answerAll(text);
  ok(out1 === out2, `order ${order}: rerun byte-identical`);
  const stats = validateRun(moments, out1, `exhaustive order ${order}`);
  ok(stats.bids > 0, `order ${order}: bids at least once on sweep`);
  console.log(`exhaustive order ${order}: ${moments.length} moments, ${stats.bids} bids, ${stats.passes} passes (${stats.requiredPasses} required)`);
}

// --- Kit examples, run as the grader runs it (file in, file out) ----------
if (existsSync(join(kit, "examples/input"))) {
  for (const file of readdirSync(join(kit, "examples/input")).filter(f => f.endsWith(".in")).sort()) {
    const id = file.replace(/\.in$/, "");
    const moments = parseInput(readFileSync(join(kit, "examples/input", file), "utf8"));
    const runs = [];
    for (let run = 0; run < 2; run++) {
      const inDir = mkdtempSync(join(tmpdir(), "botarena-in-"));
      const outDir = mkdtempSync(join(tmpdir(), "botarena-out-"));
      writeFileSync(join(inDir, file), readFileSync(join(kit, "examples/input", file)));
      execFileSync(process.execPath, [join(root, "main.ts")], {
        env: { ...process.env, MAKEFUN_INPUT_DIR: inDir, MAKEFUN_OUTPUT_DIR: outDir },
        timeout: 3000,
      });
      runs.push(readFileSync(join(outDir, `${id}.out`)));
    }
    ok(runs[0].equals(runs[1]), `${id}: double-run byte-identical`);
    const stats = validateRun(moments, runs[0].toString("utf8"), id);
    if (id.includes("sweep")) ok(stats.bids > 0, `${id}: at least one bid on sweep`);
    console.log(`${id}: ${moments.length} moments, ${stats.bids} bids, ${stats.passes} passes (${stats.requiredPasses} required), double-run identical`);
  }
} else {
  console.log(`kit examples not found at ${kit} — skipped (set MAKEFUN_KIT_DIR)`);
}

// --- Deterministic simulation sanity vs simple reference-style bots -------
// Seeded PRNG (mulberry32); 200 duels, seats swapped, profit = bid - 3*size.
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const opponents = {
  "cost+1": m => (m.size <= m.capacity && m.ceiling >= 3 * m.size + 1 ? 3 * m.size + 1 : null),
  "midpoint": m => (m.size <= m.capacity && m.ceiling >= 3 * m.size + 1 ? 3 * m.size + 1 + Math.floor((m.ceiling - 3 * m.size - 1) / 2) : null),
  "ceiling": m => (m.size <= m.capacity && m.ceiling >= 3 * m.size + 1 ? m.ceiling : null),
};
for (const [name, opp] of Object.entries(opponents)) {
  let myProfit = 0, oppProfit = 0, wins = 0;
  for (let duel = 0; duel < 200; duel++) {
    const rand = rng(1000 + duel);
    const orders = Array.from({ length: 30 }, () => ({ size: 1 + Math.floor(rand() * 5), ceiling: 8 + Math.floor(rand() * 21) }));
    for (const mySeat of [1, 2]) {
      let myCap = 24, oppCap = 24, myP = 0, oppP = 0;
      orders.forEach((o, i) => {
        const mine = decide({ order: i + 1, ...o, capacity: myCap, seat: mySeat });
        const theirs = opp({ order: i + 1, ...o, capacity: oppCap, seat: 3 - mySeat });
        const myBid = mine === "pass" ? null : Number(mine);
        if (myBid !== null && (theirs === null || myBid < theirs || (myBid === theirs && mySeat === 1))) {
          myP += myBid - 3 * o.size; myCap -= o.size;
        } else if (theirs !== null) { oppP += theirs - 3 * o.size; oppCap -= o.size; }
      });
      myProfit += myP; oppProfit += oppP; if (myP > oppP) wins++;
    }
  }
  console.log(`sim vs ${name}: 400 playings, avg profit ${(myProfit / 400).toFixed(1)} vs ${(oppProfit / 400).toFixed(1)}, won ${wins}/400`);
  ok(myProfit > 0, `sim vs ${name}: positive profit`);
}

console.log(`ALL TESTS PASSED (${checks} checks)`);
