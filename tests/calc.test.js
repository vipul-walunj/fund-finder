// Run: node --test tests/
const test = require('node:test'), assert = require('node:assert');
require('../web/calc.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const build = rets => rets.reduce((a, r) => [...a, a[a.length - 1] * (1 + r)], [100]);
const fund = (code, navs, o = {}) => ({ code, name: code, type: 'Equity', category: 'X', navs, ...o });
const W = { quartile: 35, sortino: 20, sharpe: 15, sd: 10, dd: 20 };

test('ratios on a hand-worked series: +3%, -1% alternating, rf 0', () => {
  const k = Calc.ratios(build(Array.from({ length: 36 }, (_, i) => i % 2 ? -.01 : .03)), 0);
  const sd = Math.sqrt(36 * .02 ** 2 / 35) * Math.sqrt(12);  // mean 1%, each month 2% away
  near(k.sd, sd); near(k.sharpe, .12 / sd); near(k.sortino, .12 / (Math.sqrt(.01 ** 2 / 2) * Math.sqrt(12)));
});
test('no month below the risk-free rate gives infinite Sortino', () => {
  assert.equal(Calc.ratios(build(Array.from({ length: 36 }, (_, i) => i % 2 ? .01 : .02)), 0).sortino, Infinity);
});
test('percentiles: best 100, worst 0, ties shared, infinity handled', () => {
  assert.deepEqual(Calc.percentiles([1, 3, 2], true), [0, 100, 50]);
  assert.deepEqual(Calc.percentiles([1, 3, 2], false), [100, 0, 50]);
  assert.deepEqual(Calc.percentiles([Infinity, Infinity, 1], true), [75, 75, 0]);
});
test('quartiles split 8 funds two to each, over 25 readings', () => {
  const r = Calc.quartileReadings(Array.from({ length: 8 }, (_, i) => fund('f' + i, build(Array(60).fill(.02 - i * .001)))));
  assert.deepEqual(r.map(x => x[0]), [1, 1, 2, 2, 3, 3, 4, 4]); assert.equal(r[0].length, 25);
});
test('short and gappy histories are not ranked', () => {
  const good = build(Array(60).fill(.01)), young = good.map((x, i) => i < 30 ? null : x), gap = good.map((x, i) => i === 50 ? null : x);
  const { ranked, unranked } = Calc.rank([fund('a', good), fund('b', young), fund('c', gap)], W, 0);
  assert.deepEqual(ranked.map(f => f.code), ['a']);
  assert.deepEqual(unranked.map(f => f.why), ['Only 30 months of history', 'Gap in NAV history']);
});
test('weights change the order', () => {
  const wild = build(Array.from({ length: 60 }, (_, i) => i % 2 ? -.04 : .08)), calm = build(Array.from({ length: 60 }, (_, i) => i % 2 ? .004 : .006));
  const top = w => Calc.rank([fund('wild', wild), fund('calm', calm)], w, 0).ranked[0].code;
  assert.equal(top({ quartile: 1, sortino: 0, sharpe: 0, sd: 0, dd: 0 }), 'wild');
  assert.equal(top({ quartile: 0, sortino: 0, sharpe: 0, sd: 1, dd: 0 }), 'calm');
});
test('largest fall is measured from the running peak', () => {
  const navs = [100, ...Array(25).fill(100), 120, 90, 110, 130, 104, 120, 121, 122, 123, 124, 125];
  near(Calc.ratios(navs, 0).dd, -0.25);  // 120 -> 90
});
test('smaller fall ranks better', () => {
  const calm = build(Array(60).fill(.01)), bumpy = build(Array.from({ length: 60 }, (_, i) => i === 50 ? -.2 : .015));
  assert.equal(Calc.rank([fund('b', bumpy), fund('c', calm)], { quartile: 0, sortino: 0, sharpe: 0, sd: 0, dd: 1 }, 0).ranked[0].code, 'c');
});
