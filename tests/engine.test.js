'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const Engine = require('../engine.js');

test('All JS source files parse cleanly without syntax errors', () => {
  const files = ['engine.js', 'sound.js', 'app.js', 'sw.js'];
  for (const file of files) {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotThrow(() => new Function(src), `Syntax error in ${file}`);
  }
});

test('Easy (1~2학년) arithmetic rules: sum<=50, non-negative sub, 2~5 mul/div exact', () => {
  for (let i = 0; i < 300; i += 1) {
    const add = Engine.generateProblem('add', 'easy');
    assert.equal(add.a + add.b, add.answer);
    assert.ok(add.answer <= 50, `Easy add sum exceeded 50: ${add.text}=${add.answer}`);

    const sub = Engine.generateProblem('sub', 'easy');
    assert.equal(sub.a - sub.b, sub.answer);
    assert.ok(sub.a <= 50, `Easy sub minuend exceeded 50: ${sub.text}`);
    assert.ok(sub.answer >= 0, `Easy sub negative: ${sub.text}=${sub.answer}`);

    const mul = Engine.generateProblem('mul', 'easy');
    assert.equal(mul.a * mul.b, mul.answer);
    assert.ok(mul.a >= 2 && mul.a <= 5, `Easy mul out of 2~5: ${mul.text}`);
    assert.ok(mul.b >= 1 && mul.b <= 9, `Easy mul multiplier out of 1~9: ${mul.text}`);

    const div = Engine.generateProblem('div', 'easy');
    assert.equal(div.a % div.b, 0, `Easy div had remainder: ${div.text}`);
    assert.equal(div.a / div.b, div.answer);
    assert.ok(div.b >= 2 && div.b <= 5, `Easy div divisor out of 2~5: ${div.text}`);
    assert.ok(div.answer >= 1 && div.answer <= 9);
  }
});

test('Normal (3~4학년) arithmetic rules: two-digit +/- non-negative, 2~9 mul/div exact', () => {
  let sawCarry = false;
  let sawBorrow = false;
  for (let i = 0; i < 300; i += 1) {
    const add = Engine.generateProblem('add', 'normal');
    assert.equal(add.a + add.b, add.answer);
    assert.ok(add.a >= 10 && add.a <= 99 && add.b >= 10 && add.b <= 99);
    if ((add.a % 10) + (add.b % 10) >= 10) sawCarry = true;

    const sub = Engine.generateProblem('sub', 'normal');
    assert.equal(sub.a - sub.b, sub.answer);
    assert.ok(sub.a >= 10 && sub.a <= 99 && sub.b >= 10 && sub.b <= 99);
    assert.ok(sub.answer >= 0, `Normal sub negative: ${sub.text}`);
    if ((sub.a % 10) < (sub.b % 10)) sawBorrow = true;

    const mul = Engine.generateProblem('mul', 'normal');
    assert.equal(mul.a * mul.b, mul.answer);
    assert.ok(mul.a >= 2 && mul.a <= 9 && mul.b >= 2 && mul.b <= 9);

    const div = Engine.generateProblem('div', 'normal');
    assert.equal(div.a % div.b, 0, `Normal div remainder: ${div.text}`);
    assert.equal(div.a / div.b, div.answer);
    assert.ok(div.b >= 2 && div.b <= 9 && div.answer >= 2 && div.answer <= 9);
  }
  assert.ok(sawCarry, 'Normal add should include carrying problems');
  assert.ok(sawBorrow, 'Normal sub should include borrowing problems');
});

test('Hard (5~6학년) arithmetic rules: 2~3 digit +/- non-negative, 2d*1d & 12~19 mul, 2~3d/1d exact', () => {
  for (let i = 0; i < 300; i += 1) {
    const add = Engine.generateProblem('add', 'hard');
    assert.equal(add.a + add.b, add.answer);
    assert.ok(add.a >= 10 && add.a <= 999 && add.b >= 10 && add.b <= 999);

    const sub = Engine.generateProblem('sub', 'hard');
    assert.equal(sub.a - sub.b, sub.answer);
    assert.ok(sub.answer >= 0, `Hard sub negative: ${sub.text}`);

    const mul = Engine.generateProblem('mul', 'hard');
    assert.equal(mul.a * mul.b, mul.answer);
    const isTwoByOne = mul.a >= 10 && mul.a <= 99 && mul.b >= 2 && mul.b <= 9;
    const isTeens = mul.a >= 12 && mul.a <= 19 && mul.b >= 2 && mul.b <= 19;
    assert.ok(isTwoByOne || isTeens, `Unexpected hard mul: ${mul.text}`);

    const div = Engine.generateProblem('div', 'hard');
    assert.equal(div.a % div.b, 0, `Hard div remainder: ${div.text}`);
    assert.equal(div.a / div.b, div.answer);
    assert.ok(div.a >= 20 && div.a <= 999, `Hard div dividend out of 2~3 digits: ${div.text}`);
    assert.ok(div.b >= 2 && div.b <= 9, `Hard div divisor not 1 digit: ${div.text}`);
  }
});

test('Mix mode balances all 4 operations and prevents consecutive duplicates', () => {
  const mixBag = Engine.createMixBag();
  const counts = { add: 0, sub: 0, mul: 0, div: 0 };
  let prevKey = null;
  for (let i = 0; i < 80; i += 1) {
    const p = Engine.generateProblem('mix', 'normal', { prevKey, mixBag });
    assert.notEqual(p.key, prevKey, 'Generated consecutive duplicate problem');
    counts[p.op] += 1;
    prevKey = p.key;
  }
  for (const op of ['add', 'sub', 'mul', 'div']) {
    assert.equal(counts[op], 20, `Mix bag should balance ${op} evenly (got ${counts[op]})`);
  }
});

test('Stopwatch formatter and duration clamping behave accurately', () => {
  assert.equal(Engine.clampDuration(0), 10);
  assert.equal(Engine.clampDuration(-20), 10);
  assert.equal(Engine.clampDuration(10), 10);
  assert.equal(Engine.clampDuration(350), 300);
  assert.equal(Engine.clampDuration(undefined), 60);
  assert.deepEqual(Engine.formatStopwatchParts(0), { main: '00:00', ms: '00', full: '00:00.00' });
  assert.deepEqual(Engine.formatStopwatchParts(9876), { main: '00:09', ms: '87', full: '00:09.87' });
  assert.deepEqual(Engine.formatStopwatchParts(60000), { main: '01:00', ms: '00', full: '01:00.00' });
  assert.deepEqual(Engine.formatStopwatchParts(125430), { main: '02:05', ms: '43', full: '02:05.43' });
  assert.deepEqual(Engine.formatStopwatchParts(300000), { main: '05:00', ms: '00', full: '05:00.00' });
});

test('TOP 5 Ranking: separates buckets, sorts by score -> accuracy -> newest, caps at 5', () => {
  let store = {};
  const entries = [
    { name: '민준', score: 15, accuracy: 90, maxCombo: 5, createdAt: 1000 },
    { name: '서연', score: 20, accuracy: 85, maxCombo: 7, createdAt: 2000 },
    { name: '도윤', score: 20, accuracy: 95, maxCombo: 9, createdAt: 1500 },
    { name: '하윤', score: 20, accuracy: 95, maxCombo: 8, createdAt: 3000 },
    { name: '지호', score: 12, accuracy: 100, maxCombo: 12, createdAt: 4000 },
    { name: '수아', score: 10, accuracy: 100, maxCombo: 10, createdAt: 5000 }
  ];

  for (const e of entries) {
    store = Engine.insertRankingEntry(store, 'add', 'easy', 60, e).store;
  }

  // Different bucket stays cleanly isolated
  store = Engine.insertRankingEntry(store, 'mul', 'hard', 90, {
    name: '별도버킷',
    score: 99,
    accuracy: 100,
    maxCombo: 99,
    createdAt: 6000
  }).store;

  const list = Engine.getBucketList(store, 'add', 'easy', 60);
  assert.equal(list.length, 5);
  assert.deepEqual(
    list.map((x) => x.name),
    ['하윤', '도윤', '서연', '민준', '지호']
  );

  const otherBucket = Engine.getBucketList(store, 'mul', 'hard', 90);
  assert.equal(otherBucket.length, 1);
  assert.equal(otherBucket[0].name, '별도버킷');

  // Qualifying rank checks
  assert.equal(Engine.getQualifyingRank(store, 'add', 'easy', 60, { score: 0, accuracy: 0 }), -1);
  assert.equal(Engine.getQualifyingRank(store, 'add', 'easy', 60, { score: 11, accuracy: 100 }), -1);
  assert.equal(Engine.getQualifyingRank(store, 'add', 'easy', 60, { score: 25, accuracy: 100 }), 0);
  assert.equal(Engine.getQualifyingRank(store, 'add', 'easy', 60, { score: 16, accuracy: 80 }), 3);
});

test('Nickname sanitizer trims, caps at 8 chars, and defaults empty to 익명', () => {
  assert.equal(Engine.sanitizeNickname('   '), '익명');
  assert.equal(Engine.sanitizeNickname('초등수학천재왕김철수'), '초등수학천재왕김');
  assert.equal(Engine.sanitizeNickname('  Sunni  '), 'Sunni');
});
