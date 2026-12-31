import { test } from "node:test";
import assert from "node:assert/strict";
import { newState, stepHill, powderScore, newSnowDensity, blendBase, stepMadeBase, type Hour } from "./powder-score.ts";
const H = (o: Partial<Hour> = {}): Hour => ({ temp: -6, wind: 8, gust: 15, snowfallCm: 0, rainMm: 0, open: false, groom: false, ...o });
const run = (hs: Hour[], s = newState()) => hs.reduce(stepHill, s);
const rep = (n: number, o: Partial<Hour>) => Array.from({ length: n }, () => H(o));
const sc = (s: any, o: Partial<Hour> = {}, base = 60) => powderScore(s, H(o), base).score;

test("always finite and within 0-100 on random weather", () => {
  let s = newState(), x = 1; const R = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 50000; i++) {
    const h = H({ temp: R() * 50 - 35, wind: R() * 90, gust: R() * 130, snowfallCm: R() < .2 ? R() * 5 : 0, rainMm: R() < .1 ? R() * 10 : 0, open: R() < .5, groom: R() < .04 });
    s = stepHill(s, h); const v = powderScore(s, h, R() * 150).score;
    assert.ok(Number.isFinite(v) && v >= 0 && v <= 100);
  }
});
test("no base scores 0; full base with no fresh snow scores 50", () => {
  assert.equal(sc(newState(), {}, 10), 0); assert.equal(sc(newState(), {}, 60), 50);
});
test("more fresh snow never lowers the score", () => {
  let p = -1; for (const n of [0, 2, 5, 10, 20, 40]) { const v = sc(run(rep(n, { snowfallCm: 1 }))); assert.ok(v >= p); p = v; }
});
test("20 cm of cold smoke is a powder day", () => assert.ok(sc(run(rep(14, { snowfallCm: 1.2, temp: -9 }))) >= 80));
test("rain then freeze is worse than groomed snow", () => assert.ok(sc(run([...rep(6, { rainMm: 2, temp: 3 }), ...rep(12, {})])) < 35));
test("fresh snow buries ice", () => {
  const icy = run([...rep(6, { rainMm: 2, temp: 3 }), ...rep(12, {})]);
  assert.ok(sc(run(rep(12, { snowfallCm: 1.5 }), icy)) > sc(icy) + 20);
});
test("gusts, warmth and rain never help", () => {
  const s = run(rep(10, { snowfallCm: 1 }));
  assert.ok(sc(s, { gust: 80 }) < sc(s)); assert.ok(sc(s, { temp: 6 }) < sc(s)); assert.ok(sc(s, { rainMm: 2 }) < sc(s));
});
test("cold snow is lighter than warm snow; floor 50 kg/m3", () => {
  assert.ok(newSnowDensity(-12, 5) < newSnowDensity(-1, 5)); assert.equal(newSnowDensity(-30, 0), 50);
});
test("base blending and snowmaking", () => {
  assert.equal(blendBase(null, 0, 20), 20); assert.equal(blendBase(50, 0, 20), 50); assert.ok(blendBase(50, 30, 20) < 21);
  assert.ok(stepMadeBase(0, -8) > 0); assert.equal(stepMadeBase(0, -3), 0);
});
