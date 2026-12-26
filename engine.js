(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NumberbombEngine = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MODES = ['add', 'sub', 'mul', 'div', 'mix'];
  const DIFFICULTIES = ['easy', 'normal', 'hard'];
  const BASIC_OPS = ['add', 'sub', 'mul', 'div'];
  const MIN_DURATION = 10;
  const MAX_DURATION = 300;
  const DEFAULT_DURATION = 60;
  const TOP_LIMIT = 5;
  const MAX_NAME_LENGTH = 8;

  const OP_SYMBOL = {
    add: '+',
    sub: '-',
    mul: '×',
    div: '÷'
  };

  const MODE_LABEL = {
    add: '덧셈',
    sub: '뺄셈',
    mul: '곱셈',
    div: '나눗셈',
    mix: '복합'
  };

  const DIFFICULTY_META = {
    easy: { label: '쉬움', grade: '1~2학년' },
    normal: { label: '보통', grade: '3~4학년' },
    hard: { label: '어려움', grade: '5~6학년' }
  };

  function randInt(min, max, rng = Math.random) {
    return Math.floor(rng() * (max - min + 1)) + min;
  }

  function clampDuration(seconds) {
    const parsed = Number(seconds);
    const num = Number.isFinite(parsed) ? Math.round(parsed) : DEFAULT_DURATION;
    const snapped = Math.round(num / 10) * 10;
    return Math.max(MIN_DURATION, Math.min(MAX_DURATION, snapped));
  }

  function generateSingleOp(op, difficulty, rng = Math.random) {
    let a = 0;
    let b = 0;
    let answer = 0;

    if (difficulty === 'easy') {
      // 1~2학년: + (합 50 이하), - (50 이하, 음수 절대 불가), × (2~5단), ÷ (2~5단 역산, 나머지 0)
      if (op === 'add') {
        a = randInt(2, 42, rng);
        const maxB = Math.min(48, 50 - a);
        b = randInt(1, Math.max(1, maxB), rng);
        answer = a + b;
      } else if (op === 'sub') {
        a = randInt(5, 50, rng);
        b = randInt(1, a - 1, rng);
        answer = a - b;
      } else if (op === 'mul') {
        a = randInt(2, 5, rng);
        b = randInt(1, 9, rng);
        answer = a * b;
      } else {
        // div: 2~5단 역산
        b = randInt(2, 5, rng);
        answer = randInt(1, 9, rng);
        a = b * answer;
      }
    } else if (difficulty === 'normal') {
      // 3~4학년: +/- (두 자리 받아올림/내림 포함, 음수 불가), × (2~9단 전체), ÷ (2~9단 역산, 나머지 0)
      if (op === 'add') {
        // ~75% 받아올림 포함 두 자리 덧셈
        if (rng() < 0.75) {
          const onesA = randInt(2, 9, rng);
          const onesB = randInt(10 - onesA, 9, rng);
          const tensA = randInt(1, 8, rng);
          const tensB = randInt(1, 8, rng);
          a = tensA * 10 + onesA;
          b = tensB * 10 + onesB;
        } else {
          a = randInt(12, 89, rng);
          b = randInt(11, 89, rng);
        }
        answer = a + b;
      } else if (op === 'sub') {
        // ~75% 받아내림 포함 두 자리 뺄셈, 음수 절대 불가
        if (rng() < 0.75) {
          const onesA = randInt(0, 8, rng);
          const onesB = randInt(onesA + 1, 9, rng);
          const tensA = randInt(2, 9, rng);
          const tensB = randInt(1, tensA - 1, rng);
          a = tensA * 10 + onesA;
          b = tensB * 10 + onesB;
        } else {
          a = randInt(21, 99, rng);
          b = randInt(11, a - 1, rng);
        }
        answer = a - b;
      } else if (op === 'mul') {
        a = randInt(2, 9, rng);
        b = randInt(2, 9, rng);
        answer = a * b;
      } else {
        b = randInt(2, 9, rng);
        answer = randInt(2, 9, rng);
        a = b * answer;
      }
    } else {
      // hard (5~6학년): +/- (두~세 자리, 음수 불가), × (두 자리×한 자리 및 12~19단), ÷ (두~세 자리 ÷ 한 자리, 나머지 0)
      if (op === 'add') {
        a = randInt(48, 499, rng);
        b = randInt(27, 399, rng);
        answer = a + b;
      } else if (op === 'sub') {
        a = randInt(105, 699, rng);
        b = randInt(28, a - 1, rng);
        answer = a - b;
      } else if (op === 'mul') {
        if (rng() < 0.5) {
          // 두 자리 × 한 자리
          a = randInt(13, 98, rng);
          b = randInt(3, 9, rng);
        } else {
          // 12~19단 (12~19 × 2~19, 핵심 12~19단 포함)
          a = randInt(12, 19, rng);
          b = rng() < 0.55 ? randInt(12, 19, rng) : randInt(3, 9, rng);
        }
        answer = a * b;
      } else {
        // 두~세 자리 ÷ 한 자리, 나머지 0
        b = randInt(2, 9, rng);
        const minQ = Math.max(11, Math.ceil(20 / b));
        const maxQ = Math.min(99, Math.floor(999 / b));
        answer = randInt(minQ, maxQ, rng);
        a = b * answer;
      }
    }

    const symbol = OP_SYMBOL[op];
    return {
      op,
      symbol,
      a,
      b,
      answer,
      text: `${a} ${symbol} ${b}`,
      key: `${op}:${a}:${b}`
    };
  }

  /**
   * Balanced shuffled bag for 'mix' mode so all 4 operators appear evenly.
   */
  function createMixBag(rng = Math.random) {
    let bag = [];
    function refill() {
      bag = BASIC_OPS.slice();
      for (let i = bag.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
    }
    return {
      nextOp() {
        if (bag.length === 0) refill();
        return bag.pop();
      },
      reset() {
        bag = [];
      }
    };
  }

  function generateProblem(mode, difficulty, options = {}) {
    const safeMode = MODES.includes(mode) ? mode : 'add';
    const safeDiff = DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
    const prevKey = options.prevKey || null;
    const rng = options.rng || Math.random;
    const mixBag = options.mixBag || null;

    let problem = null;
    for (let attempt = 0; attempt < 32; attempt += 1) {
      let op = safeMode;
      if (safeMode === 'mix') {
        op = mixBag ? mixBag.nextOp() : BASIC_OPS[randInt(0, BASIC_OPS.length - 1, rng)];
      }
      const candidate = generateSingleOp(op, safeDiff, rng);
      if (!prevKey || candidate.key !== prevKey) {
        problem = candidate;
        break;
      }
      problem = candidate;
    }
    return problem;
  }

  // ===== Ranking System (Arcade Punch-Machine Style TOP 5) =====

  function getBucketKey(mode, difficulty, duration) {
    const safeMode = MODES.includes(mode) ? mode : 'add';
    const safeDiff = DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
    const safeDur = clampDuration(duration);
    return `${safeMode}__${safeDiff}__${safeDur}`;
  }

  function sanitizeNickname(raw) {
    const trimmed = String(raw || '').replace(/[\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim();
    const chars = Array.from(trimmed).slice(0, MAX_NAME_LENGTH).join('');
    return chars || '익명';
  }

  function compareRankingEntries(a, b) {
    if ((b.score || 0) !== (a.score || 0)) {
      return (b.score || 0) - (a.score || 0);
    }
    if ((b.accuracy || 0) !== (a.accuracy || 0)) {
      return (b.accuracy || 0) - (a.accuracy || 0);
    }
    return (b.createdAt || 0) - (a.createdAt || 0);
  }

  function getBucketList(store, mode, difficulty, duration) {
    const key = getBucketKey(mode, difficulty, duration);
    const list = store && Array.isArray(store[key]) ? store[key].slice() : [];
    return list.sort(compareRankingEntries).slice(0, TOP_LIMIT);
  }

  function getQualifyingRank(store, mode, difficulty, duration, candidate) {
    const score = Number(candidate && candidate.score) || 0;
    if (score <= 0) return -1;
    const list = getBucketList(store, mode, difficulty, duration);
    const probe = {
      score,
      accuracy: Number(candidate.accuracy) || 0,
      maxCombo: Number(candidate.maxCombo) || 0,
      createdAt: Number(candidate.createdAt) || Date.now(),
      __probe: true
    };
    const merged = list.concat([probe]).sort(compareRankingEntries);
    const idx = merged.findIndex((item) => item.__probe);
    return idx >= 0 && idx < TOP_LIMIT ? idx : -1;
  }

  function insertRankingEntry(store, mode, difficulty, duration, entry) {
    const nextStore = Object.assign({}, store || {});
    const key = getBucketKey(mode, difficulty, duration);
    const existing = getBucketList(nextStore, mode, difficulty, duration);
    const record = {
      id: entry.id || `r_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: sanitizeNickname(entry.name),
      score: Math.max(0, Math.round(Number(entry.score) || 0)),
      accuracy: Math.max(0, Math.min(100, Math.round(Number(entry.accuracy) || 0))),
      maxCombo: Math.max(0, Math.round(Number(entry.maxCombo) || 0)),
      createdAt: Number(entry.createdAt) || Date.now()
    };
    const updated = existing.concat([record]).sort(compareRankingEntries).slice(0, TOP_LIMIT);
    nextStore[key] = updated;
    const rankIndex = updated.findIndex((item) => item.id === record.id);
    return {
      store: nextStore,
      list: updated,
      record,
      rankIndex
    };
  }

  function computeAccuracy(correct, attempts) {
    if (!attempts || attempts <= 0) return 0;
    return Math.round((correct / attempts) * 100);
  }

  function formatStopwatchParts(ms) {
    const clamped = Math.max(0, Math.floor(Number(ms) || 0));
    const totalCs = Math.floor(clamped / 10);
    const cs = totalCs % 100;
    const totalSec = Math.floor(totalCs / 100);
    const sec = totalSec % 60;
    const min = Math.floor(totalSec / 60);
    const mm = String(min).padStart(2, '0');
    const ss = String(sec).padStart(2, '0');
    const frac = String(cs).padStart(2, '0');
    return {
      main: `${mm}:${ss}`,
      ms: frac,
      full: `${mm}:${ss}.${frac}`
    };
  }

  return {
    MODES,
    DIFFICULTIES,
    BASIC_OPS,
    OP_SYMBOL,
    MODE_LABEL,
    DIFFICULTY_META,
    MIN_DURATION,
    MAX_DURATION,
    DEFAULT_DURATION,
    TOP_LIMIT,
    MAX_NAME_LENGTH,
    clampDuration,
    createMixBag,
    generateProblem,
    getBucketKey,
    sanitizeNickname,
    compareRankingEntries,
    getBucketList,
    getQualifyingRank,
    insertRankingEntry,
    computeAccuracy,
    formatStopwatchParts
  };
}));
