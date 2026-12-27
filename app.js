(function () {
  'use strict';

  const Engine = window.NumberbombEngine;
  const Sound = window.NumberbombSound;

  const SETTINGS_STORAGE_KEY = 'numberbomb_settings_v1';
  const RANKINGS_STORAGE_KEY = 'numberbomb_rankings_v1';
  const LEGACY_SETTINGS_KEY = 'numerbumb_settings_v1';
  const LEGACY_RANKINGS_KEY = 'numerbumb_rankings_v1';

  // 3-character overlay coordinates locked to assets/chiikawa-trio.jpg (1079 x 461):
  // 0: 우사기 (~19%), 1: 치이카와 (~49%), 2: 하치와레 (~79%)
  const CHAR_ANCHORS = [
    { name: '우사기', centerX: 205, bombX: 292, bombY: 114 },
    { name: '치이카와', centerX: 530, bombX: 540, bombY: 82 },
    { name: '하치와레', centerX: 852, bombX: 948, bombY: 112 }
  ];

  // ===== Persistent State (Settings + TOP 5 Rankings only — NEVER restores finished/in-progress game screen!) =====
  const settings = loadSettings();
  let rankings = loadRankings();

  // ===== Ephemeral Runtime State (always starts fresh in 'ready' phase) =====
  const runtime = {
    phase: 'ready', // 'ready' | 'playing' | 'boom' | 'result'
    problem: null,
    prevKey: null,
    mixBag: Engine.createMixBag(),
    input: '',
    score: 0,
    attempts: 0,
    combo: 0,
    maxCombo: 0,
    holderIndex: 0,
    happyIndex: -1,
    happyUntil: 0,
    remainingMs: settings.duration * 1000,
    endTimestamp: 0,
    lastTickSecond: null,
    timerRafId: null,
    passRafId: null,
    boomTimeoutId: null,
    pendingRankResult: null,
    rankFilter: {
      mode: settings.mode,
      difficulty: settings.difficulty,
      duration: settings.duration
    },
    deferredInstallPrompt: null
  };

  // ===== DOM References =====
  const el = {
    timePillLabel: document.getElementById('timePillLabel'),
    btnTimeSetting: document.getElementById('btnTimeSetting'),
    btnSound: document.getElementById('btnSound'),
    iconSoundOn: document.getElementById('iconSoundOn'),
    iconSoundOff: document.getElementById('iconSoundOff'),
    btnRanking: document.getElementById('btnRanking'),
    btnInstall: document.getElementById('btnInstall'),

    relayCard: document.getElementById('relayCard'),
    relayChars: Array.from(document.querySelectorAll('.relay-char')),
    relayBomb: document.getElementById('relayBomb'),
    bombFuse: document.getElementById('bombFuse'),
    bombSpark: document.getElementById('bombSpark'),
    passTrail: document.getElementById('passTrail'),
    passTrailInner: document.getElementById('passTrailInner'),
    relayPopText: document.getElementById('relayPopText'),
    relayBoom: document.getElementById('relayBoom'),

    timerCard: document.getElementById('timerCard'),
    timerStatusLabel: document.getElementById('timerStatusLabel'),
    timerDisplay: document.getElementById('timerDisplay'),
    timerMs: document.getElementById('timerMs'),
    timerFill: document.getElementById('timerFill'),

    selectorStrip: document.querySelector('.selector-strip'),
    modeButtons: Array.from(document.querySelectorAll('#modeGroup [data-mode]')),
    diffButtons: Array.from(document.querySelectorAll('#diffGroup [data-diff]')),

    problemCard: document.getElementById('problemCard'),
    scoreDisplay: document.getElementById('scoreDisplay'),
    comboChip: document.getElementById('comboChip'),
    comboDisplay: document.getElementById('comboDisplay'),
    bestChip: document.getElementById('bestChip'),
    bestRecordLabel: document.getElementById('bestRecordLabel'),
    btnAbort: document.getElementById('btnAbort'),

    stageReady: document.getElementById('stageReady'),
    readySelectionSummary: document.getElementById('readySelectionSummary'),
    readySubText: document.getElementById('readySubText'),
    btnStart: document.getElementById('btnStart'),

    stagePlaying: document.getElementById('stagePlaying'),
    equationText: document.getElementById('equationText'),
    answerBox: document.getElementById('answerBox'),
    answerDisplay: document.getElementById('answerDisplay'),
    btnBackspace: document.getElementById('btnBackspace'),
    feedbackLine: document.getElementById('feedbackLine'),

    keypadCard: document.getElementById('keypadCard'),
    keypadButtons: Array.from(document.querySelectorAll('.key-btn')),

    timeModal: document.getElementById('timeModal'),
    timeModalValue: document.getElementById('timeModalValue'),
    btnTimeMinus: document.getElementById('btnTimeMinus'),
    btnTimePlus: document.getElementById('btnTimePlus'),
    timePresetBtns: Array.from(document.querySelectorAll('#timePresets [data-seconds]')),

    resultModal: document.getElementById('resultModal'),
    resultTag: document.getElementById('resultTag'),
    resultModalTitle: document.getElementById('resultModalTitle'),
    resultContext: document.getElementById('resultContext'),
    resScore: document.getElementById('resScore'),
    resAccuracy: document.getElementById('resAccuracy'),
    resCombo: document.getElementById('resCombo'),
    newRecordBadge: document.getElementById('newRecordBadge'),
    resultRankList: document.getElementById('resultRankList'),
    btnResultHome: document.getElementById('btnResultHome'),
    btnResultRetry: document.getElementById('btnResultRetry'),

    rankModal: document.getElementById('rankModal'),
    rankFilterModeBtns: Array.from(document.querySelectorAll('#rankFilterMode [data-rmode]')),
    rankFilterDiffBtns: Array.from(document.querySelectorAll('#rankFilterDiff [data-rdiff]')),
    rankFilterTime: document.getElementById('rankFilterTime'),
    rankModalList: document.getElementById('rankModalList'),

    toast: document.getElementById('toast')
  };

  let toastTimer = null;

  // ===== Storage Helpers =====
  function loadSettings() {
    const defaults = {
      mode: 'add',
      difficulty: 'easy',
      duration: Engine.DEFAULT_DURATION,
      muted: false
    };
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY) || localStorage.getItem(LEGACY_SETTINGS_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        mode: Engine.MODES.includes(parsed.mode) ? parsed.mode : defaults.mode,
        difficulty: Engine.DIFFICULTIES.includes(parsed.difficulty) ? parsed.difficulty : defaults.difficulty,
        duration: Engine.clampDuration(parsed.duration),
        muted: Boolean(parsed.muted)
      };
    } catch {
      return defaults;
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {}
  }

  function loadRankings() {
    try {
      const raw = localStorage.getItem(RANKINGS_STORAGE_KEY) || localStorage.getItem(LEGACY_RANKINGS_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveRankings() {
    try {
      localStorage.setItem(RANKINGS_STORAGE_KEY, JSON.stringify(rankings));
    } catch {}
  }

  function showToast(msg) {
    clearTimeout(toastTimer);
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 2000);
  }

  // ===== Native App Long-Press & Drag Guards (Allowing Inputs!) =====
  document.addEventListener('contextmenu', (e) => {
    if (!e.target || !e.target.closest('input, textarea')) {
      e.preventDefault();
    }
  });
  document.addEventListener('dragstart', (e) => {
    if (!e.target || !e.target.closest('input, textarea')) {
      e.preventDefault();
    }
  });

  // ===== Formatting Helpers =====
  function formatSelectionSummary(mode, difficulty, duration) {
    const mLabel = Engine.MODE_LABEL[mode] || '덧셈';
    const dMeta = Engine.DIFFICULTY_META[difficulty] || Engine.DIFFICULTY_META.easy;
    return `${mLabel} · ${dMeta.label} (${dMeta.grade}) · ${duration}초`;
  }

  function formatDateShort(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const m = d.getMonth() + 1;
    const day = d.getDate();
    return `${m}/${day}`;
  }

  // ===== Relay Overlay Control (3 Chiikawa Characters on 1079x461 Image) =====
  function getBombAnchorForChar(index) {
    const anchor = CHAR_ANCHORS[index % CHAR_ANCHORS.length];
    return { x: anchor.bombX, y: anchor.bombY };
  }

  function setBombPosition(x, y, rotationDeg = 0) {
    el.relayBomb.setAttribute('transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${rotationDeg.toFixed(1)})`);
  }

  function updateRelayCharacterStates(moodOverride = null) {
    const isPlaying = runtime.phase === 'playing';
    const urgent = isPlaying && runtime.remainingMs <= 10000;
    const now = performance.now();
    el.relayChars.forEach((charEl, idx) => {
      charEl.classList.remove('is-active', 'mood-holding', 'mood-happy', 'mood-tense', 'mood-dizzy');
      if (moodOverride === 'dizzy') {
        charEl.classList.add('mood-dizzy');
        return;
      }
      if (idx === runtime.holderIndex && runtime.phase !== 'boom') {
        charEl.classList.add('is-active');
      }
      if (isPlaying && idx === runtime.happyIndex && now < runtime.happyUntil) {
        charEl.classList.add('mood-happy');
      } else if (urgent) {
        charEl.classList.add('mood-tense');
      } else if (isPlaying && idx === runtime.holderIndex) {
        charEl.classList.add('mood-holding');
      }
    });
  }

  function updateFuseLength(ratio) {
    // Smoothly shorten fuse in 1079x461 coordinate space (ratio: 1 -> 0)
    const clamped = Math.max(0.12, Math.min(1, ratio));
    const endX = 16 + clamped * 38;
    const endY = -50 - clamped * 12;
    const ctrlX = 14 + clamped * 24;
    const ctrlY = -62 - clamped * 22;
    el.bombFuse.setAttribute('d', `M 6 -44 Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`);
    el.bombSpark.setAttribute('transform', `translate(${endX.toFixed(1)}, ${endY.toFixed(1)})`);
  }

  function animateBombPass(fromIndex, toIndex) {
    if (runtime.passRafId) {
      cancelAnimationFrame(runtime.passRafId);
      runtime.passRafId = null;
    }

    const from = getBombAnchorForChar(fromIndex);
    const to = getBombAnchorForChar(toIndex);
    const midX = (from.x + to.x) / 2;
    const peakY = Math.max(36, Math.min(from.y, to.y) - (Math.abs(toIndex - fromIndex) > 1 ? 92 : 68));
    const arcD = `M ${from.x} ${from.y} Q ${midX} ${peakY} ${to.x} ${to.y}`;

    el.passTrail.setAttribute('d', arcD);
    el.passTrail.setAttribute('opacity', '0.9');
    if (el.passTrailInner) {
      el.passTrailInner.setAttribute('d', arcD);
      el.passTrailInner.setAttribute('opacity', '0.85');
    }

    // Relieved happy badge on passer
    runtime.happyIndex = fromIndex;
    runtime.happyUntil = performance.now() + 520;
    updateRelayCharacterStates();

    // Pop "+1" above passer
    const passerX = CHAR_ANCHORS[fromIndex % CHAR_ANCHORS.length].centerX;
    el.relayPopText.setAttribute('x', String(passerX));
    el.relayPopText.setAttribute('y', '132');
    el.relayPopText.setAttribute('opacity', '1');

    const durationMs = 250;
    const startTime = performance.now();

    function step(now) {
      const t = Math.min(1, (now - startTime) / durationMs);
      const ease = 1 - Math.pow(1 - t, 2.2);
      const inv = 1 - ease;
      const x = inv * inv * from.x + 2 * inv * ease * midX + ease * ease * to.x;
      const y = inv * inv * from.y + 2 * inv * ease * peakY + ease * ease * to.y;
      const rot = (toIndex >= fromIndex ? 1 : -1) * Math.sin(ease * Math.PI) * 32;

      setBombPosition(x, y, rot);
      el.relayPopText.setAttribute('y', String(132 - ease * 58));
      el.relayPopText.setAttribute('opacity', String(Math.max(0, 1 - ease * 1.15)));
      const trailOp = String(Math.max(0, 0.9 * (1 - ease)));
      el.passTrail.setAttribute('opacity', trailOp);
      if (el.passTrailInner) el.passTrailInner.setAttribute('opacity', trailOp);

      if (t < 1) {
        runtime.passRafId = requestAnimationFrame(step);
      } else {
        runtime.passRafId = null;
        setBombPosition(to.x, to.y, 0);
        el.passTrail.setAttribute('opacity', '0');
        if (el.passTrailInner) el.passTrailInner.setAttribute('opacity', '0');
        el.relayPopText.setAttribute('opacity', '0');
        const catcherEl = el.relayChars[toIndex];
        if (catcherEl) {
          catcherEl.classList.remove('catch-pop');
          void catcherEl.offsetWidth;
          catcherEl.classList.add('catch-pop');
        }
      }
    }

    runtime.passRafId = requestAnimationFrame(step);
  }

  function resetRelayScene() {
    if (runtime.passRafId) {
      cancelAnimationFrame(runtime.passRafId);
      runtime.passRafId = null;
    }
    runtime.holderIndex = 0;
    runtime.happyIndex = -1;
    runtime.happyUntil = 0;
    el.relayBoom.classList.add('hidden');
    el.relayBomb.classList.remove('hidden');
    el.relayCard.classList.remove('urgent');
    el.passTrail.setAttribute('opacity', '0');
    if (el.passTrailInner) el.passTrailInner.setAttribute('opacity', '0');
    el.relayPopText.setAttribute('opacity', '0');
    const anchor = getBombAnchorForChar(0);
    setBombPosition(anchor.x, anchor.y, 0);
    updateFuseLength(1);
    updateRelayCharacterStates();
  }

  // ===== UI Sync =====
  function syncSettingsUI() {
    el.timePillLabel.textContent = `${settings.duration}초`;
    el.timeModalValue.textContent = String(settings.duration);

    el.btnSound.setAttribute('aria-pressed', String(settings.muted));
    el.iconSoundOn.classList.toggle('hidden', settings.muted);
    el.iconSoundOff.classList.toggle('hidden', !settings.muted);
    Sound.setMuted(settings.muted);

    el.modeButtons.forEach((btn) => {
      const active = btn.dataset.mode === settings.mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
    });

    el.diffButtons.forEach((btn) => {
      const active = btn.dataset.diff === settings.difficulty;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
    });

    el.timePresetBtns.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.seconds) === settings.duration);
    });

    el.readySelectionSummary.textContent = formatSelectionSummary(
      settings.mode,
      settings.difficulty,
      settings.duration
    );

    updateBestRecordBadge();

    if (runtime.phase === 'ready') {
      runtime.remainingMs = settings.duration * 1000;
      renderTimer(runtime.remainingMs, settings.duration * 1000);
    }
  }

  function updateBestRecordBadge() {
    const list = Engine.getBucketList(rankings, settings.mode, settings.difficulty, settings.duration);
    if (list.length > 0) {
      const top = list[0];
      el.bestRecordLabel.textContent = `1등 ${top.name} · ${top.score}문제`;
      el.readySubText.textContent = `최고 기록 ${top.score}문제 (${top.name})`;
    } else {
      el.bestRecordLabel.textContent = '기록 없음';
      el.readySubText.textContent = '정답 입력 시 폭탄 패스';
    }
  }

  function renderTimer(remainingMs, totalMs) {
    const clampedMs = Math.max(0, remainingMs);
    const ratio = totalMs > 0 ? clampedMs / totalMs : 0;
    const isPlaying = runtime.phase === 'playing';
    const isUrgent = isPlaying && clampedMs <= 10000 && clampedMs > 0;
    const sw = Engine.formatStopwatchParts(clampedMs);

    el.timerDisplay.textContent = sw.main;
    el.timerMs.textContent = `.${sw.ms}`;

    el.timerFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    el.timerCard.classList.toggle('running', isPlaying);
    el.timerCard.classList.toggle('urgent', isUrgent);
    el.relayCard.classList.toggle('urgent', isUrgent);
    el.timerStatusLabel.textContent = isUrgent ? 'HURRY!' : 'STOPWATCH';

    if (isPlaying) {
      updateFuseLength(ratio);
      updateRelayCharacterStates();
    }
  }

  function renderScoreAndCombo() {
    el.scoreDisplay.textContent = String(runtime.score);
    if (runtime.combo >= 2) {
      el.comboDisplay.textContent = String(runtime.combo);
      el.comboChip.classList.remove('hidden');
    } else {
      el.comboChip.classList.add('hidden');
    }
  }

  function renderInputDisplay() {
    const isEmpty = runtime.input.length === 0;
    if (isEmpty) {
      el.answerDisplay.textContent = '?';
      el.answerDisplay.classList.add('placeholder');
    } else {
      el.answerDisplay.textContent = runtime.input;
      el.answerDisplay.classList.remove('placeholder');
    }
    if (el.btnBackspace) {
      el.btnBackspace.disabled = isEmpty;
      el.btnBackspace.classList.toggle('is-empty', isEmpty);
    }
  }

  function setFeedback(text, kind = '') {
    el.feedbackLine.textContent = text;
    el.feedbackLine.className = `feedback-line${kind ? ` ${kind}` : ''}`;
  }

  // ===== Game Flow =====
  function enterReadyState() {
    stopTimers();
    runtime.phase = 'ready';
    runtime.input = '';
    runtime.score = 0;
    runtime.attempts = 0;
    runtime.combo = 0;
    runtime.maxCombo = 0;
    runtime.problem = null;
    runtime.prevKey = null;
    runtime.pendingRankResult = null;
    runtime.remainingMs = settings.duration * 1000;

    el.selectorStrip.classList.remove('locked');
    el.btnTimeSetting.disabled = false;
    el.stageReady.classList.remove('hidden');
    el.stagePlaying.classList.add('hidden');
    el.btnAbort.classList.add('hidden');
    el.bestChip.classList.remove('hidden');
    el.keypadCard.classList.add('idle-dim');
    el.timerCard.classList.remove('urgent');

    renderScoreAndCombo();
    renderTimer(runtime.remainingMs, settings.duration * 1000);
    resetRelayScene();
    syncSettingsUI();
  }

  function stopTimers() {
    if (runtime.timerRafId) {
      cancelAnimationFrame(runtime.timerRafId);
      runtime.timerRafId = null;
    }
    if (runtime.boomTimeoutId) {
      clearTimeout(runtime.boomTimeoutId);
      runtime.boomTimeoutId = null;
    }
  }

  function nextProblem() {
    runtime.problem = Engine.generateProblem(settings.mode, settings.difficulty, {
      prevKey: runtime.prevKey,
      mixBag: runtime.mixBag
    });
    runtime.prevKey = runtime.problem.key;
    runtime.input = '';
    el.equationText.textContent = runtime.problem.text;
    el.answerBox.classList.remove('wrong');
    renderInputDisplay();
  }

  function startGame() {
    Sound.unlock();
    Sound.playStart();
    closeAllModals();
    stopTimers();

    runtime.phase = 'playing';
    runtime.score = 0;
    runtime.attempts = 0;
    runtime.combo = 0;
    runtime.maxCombo = 0;
    runtime.prevKey = null;
    runtime.mixBag = Engine.createMixBag();
    runtime.pendingRankResult = null;

    const totalMs = settings.duration * 1000;
    runtime.remainingMs = totalMs;
    runtime.endTimestamp = performance.now() + totalMs;
    runtime.lastTickSecond = null;

    el.selectorStrip.classList.add('locked');
    el.btnTimeSetting.disabled = true;
    el.stageReady.classList.add('hidden');
    el.stagePlaying.classList.remove('hidden');
    el.btnAbort.classList.remove('hidden');
    el.bestChip.classList.add('hidden');
    el.keypadCard.classList.remove('idle-dim');

    resetRelayScene();
    renderScoreAndCombo();
    setFeedback('');
    nextProblem();
    renderTimer(totalMs, totalMs);

    function tick(now) {
      if (runtime.phase !== 'playing') return;
      const left = Math.max(0, runtime.endTimestamp - now);
      runtime.remainingMs = left;
      renderTimer(left, totalMs);

      if (left > 0 && left <= 10000) {
        const sec = Math.ceil(left / 1000);
        if (sec !== runtime.lastTickSecond) {
          runtime.lastTickSecond = sec;
          Sound.playTick(sec <= 3);
        }
      }

      if (left <= 0) {
        triggerBoom();
        return;
      }

      runtime.timerRafId = requestAnimationFrame(tick);
    }

    runtime.timerRafId = requestAnimationFrame(tick);
  }

  function triggerBoom() {
    stopTimers();
    runtime.phase = 'boom';
    runtime.remainingMs = 0;
    renderTimer(0, settings.duration * 1000);
    el.timerCard.classList.add('urgent');
    el.timerStatusLabel.textContent = 'BOOM!';

    el.relayBomb.classList.add('hidden');
    el.relayBoom.classList.remove('hidden');
    updateRelayCharacterStates('dizzy');
    Sound.playBoom();

    runtime.boomTimeoutId = setTimeout(() => {
      showResultModal();
    }, 680);
  }

  function handleDigitInput(digit) {
    if (runtime.phase !== 'playing') return;
    Sound.unlock();
    if (runtime.input.length >= 5) return;
    Sound.playKeyPop();
    runtime.input = runtime.input === '0' ? digit : runtime.input + digit;
    el.answerBox.classList.remove('wrong');
    renderInputDisplay();
  }

  function handleBackspace() {
    if (runtime.phase !== 'playing') return;
    Sound.unlock();
    if (runtime.input.length === 0) return;
    Sound.playBackspace();
    runtime.input = runtime.input.slice(0, -1);
    el.answerBox.classList.remove('wrong');
    renderInputDisplay();
  }

  function handleSubmit() {
    if (runtime.phase === 'ready') {
      startGame();
      return;
    }
    if (runtime.phase !== 'playing' || !runtime.problem) return;
    if (runtime.input.length === 0) {
      el.answerBox.classList.add('wrong');
      Sound.playWrong();
      setFeedback('숫자 입력', 'err');
      return;
    }

    Sound.unlock();
    const typed = Number(runtime.input);
    runtime.attempts += 1;

    if (typed === runtime.problem.answer) {
      runtime.score += 1;
      runtime.combo += 1;
      if (runtime.combo > runtime.maxCombo) {
        runtime.maxCombo = runtime.combo;
      }

      const fromIdx = runtime.holderIndex;
      const toIdx = (fromIdx + 1) % CHAR_ANCHORS.length;
      runtime.holderIndex = toIdx;

      Sound.playCorrect(runtime.combo);
      Sound.playBombPass();
      animateBombPass(fromIdx, toIdx);

      el.problemCard.classList.remove('flash-correct');
      void el.problemCard.offsetWidth;
      el.problemCard.classList.add('flash-correct');
      setTimeout(() => el.problemCard.classList.remove('flash-correct'), 240);

      renderScoreAndCombo();
      setFeedback(runtime.combo >= 3 ? `${runtime.combo} 콤보` : '정답', 'ok');
      nextProblem();
    } else {
      runtime.combo = 0;
      runtime.input = '';
      renderScoreAndCombo();
      renderInputDisplay();
      Sound.playWrong();

      el.answerBox.classList.add('wrong');
      el.problemCard.classList.remove('shake-wrong');
      void el.problemCard.offsetWidth;
      el.problemCard.classList.add('shake-wrong');
      setTimeout(() => el.problemCard.classList.remove('shake-wrong'), 360);
      setFeedback('오답', 'err');
    }
  }

  // ===== Arcade Punch-Machine TOP 5 Result Modal =====
  function showResultModal() {
    runtime.phase = 'result';
    const accuracy = Engine.computeAccuracy(runtime.score, runtime.attempts);
    const nowTs = Date.now();
    const qualifyingRank = Engine.getQualifyingRank(
      rankings,
      settings.mode,
      settings.difficulty,
      settings.duration,
      {
        score: runtime.score,
        accuracy,
        maxCombo: runtime.maxCombo,
        createdAt: nowTs
      }
    );

    runtime.pendingRankResult = {
      score: runtime.score,
      accuracy,
      maxCombo: runtime.maxCombo,
      createdAt: nowTs,
      qualifyingRank,
      savedRecordId: null
    };

    el.resultContext.textContent = formatSelectionSummary(
      settings.mode,
      settings.difficulty,
      settings.duration
    );
    el.resScore.textContent = `${runtime.score}문제`;
    el.resAccuracy.textContent = `${accuracy}%`;
    el.resCombo.textContent = `${runtime.maxCombo}`;

    const isTop5 = qualifyingRank >= 0;
    el.resultTag.textContent = isTop5 ? `TOP ${qualifyingRank + 1}` : 'TIME UP';
    el.resultModalTitle.textContent = isTop5 ? '신기록' : '시간 종료';
    el.newRecordBadge.classList.toggle('hidden', !isTop5);

    renderResultLeaderboard();
    el.resultModal.classList.remove('hidden');

    if (isTop5) {
      Sound.playFanfare();
      const inputEl = el.resultRankList.querySelector('.rank-name-input');
      if (inputEl) {
        setTimeout(() => inputEl.focus(), 80);
      }
    }
  }

  function renderResultLeaderboard() {
    const pending = runtime.pendingRankResult;
    const existing = Engine.getBucketList(rankings, settings.mode, settings.difficulty, settings.duration);
    el.resultRankList.innerHTML = '';

    // Build 5-slot display list (inserting inline input row if qualified & not yet saved)
    const slots = [];
    if (pending && pending.qualifyingRank >= 0 && !pending.savedRecordId) {
      const merged = existing.slice();
      merged.splice(pending.qualifyingRank, 0, {
        __inputRow: true,
        score: pending.score,
        accuracy: pending.accuracy,
        maxCombo: pending.maxCombo
      });
      for (let i = 0; i < Engine.TOP_LIMIT; i += 1) {
        slots.push(merged[i] || null);
      }
    } else {
      for (let i = 0; i < Engine.TOP_LIMIT; i += 1) {
        slots.push(existing[i] || null);
      }
    }

    slots.forEach((entry, idx) => {
      const li = document.createElement('li');
      const rankNum = idx + 1;
      const badgeClass = rankNum <= 3 ? ` r${rankNum}` : '';

      if (!entry) {
        li.className = 'arcade-row empty';
        li.innerHTML = `
          <span class="rank-num${badgeClass}">${rankNum}</span>
          <span class="rank-name">기록 없음</span>
          <span class="rank-sub">—</span>
        `;
        el.resultRankList.appendChild(li);
        return;
      }

      if (entry.__inputRow) {
        li.className = 'arcade-row is-new';
        const rankSpan = document.createElement('span');
        rankSpan.className = `rank-num${badgeClass}`;
        rankSpan.textContent = String(rankNum);

        const form = document.createElement('form');
        form.className = 'rank-entry-form';
        form.autocomplete = 'off';

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'rank-name-input';
        input.id = 'rankNameInput';
        input.maxLength = Engine.MAX_NAME_LENGTH;
        input.placeholder = '이름 입력';
        input.setAttribute('aria-label', '랭킹 이름 입력');
        input.setAttribute('enterkeyhint', 'done');

        const saveBtn = document.createElement('button');
        saveBtn.type = 'submit';
        saveBtn.className = 'rank-save-btn';
        saveBtn.textContent = '등록';

        // === Korean IME Composition-Safe Input Handling ===
        let isComposing = false;

        input.addEventListener('compositionstart', () => {
          isComposing = true;
        });

        input.addEventListener('compositionend', () => {
          isComposing = false;
          const chars = Array.from(input.value);
          if (chars.length > Engine.MAX_NAME_LENGTH) {
            input.value = chars.slice(0, Engine.MAX_NAME_LENGTH).join('');
          }
        });

        input.addEventListener('input', () => {
          // NEVER slice input.value mid-IME composition (breaks Hangul assembly!)
          if (isComposing) return;
          const chars = Array.from(input.value);
          if (chars.length > Engine.MAX_NAME_LENGTH) {
            input.value = chars.slice(0, Engine.MAX_NAME_LENGTH).join('');
          }
        });

        input.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' && (isComposing || ev.isComposing || ev.keyCode === 229)) {
            ev.preventDefault();
          }
        });

        form.addEventListener('submit', (ev) => {
          ev.preventDefault();
          if (isComposing) return;
          commitTop5Name(input.value);
        });

        form.appendChild(input);
        form.appendChild(saveBtn);

        const stats = document.createElement('span');
        stats.className = 'rank-stats';
        stats.innerHTML = `<span class="rank-score">${entry.score}문제</span>`;

        li.appendChild(rankSpan);
        li.appendChild(form);
        li.appendChild(stats);
        el.resultRankList.appendChild(li);
        return;
      }

      const isSavedHighlight = pending && pending.savedRecordId && entry.id === pending.savedRecordId;
      li.className = `arcade-row${isSavedHighlight ? ' is-saved' : ''}`;
      li.innerHTML = `
        <span class="rank-num${badgeClass}">${rankNum}</span>
        <span class="rank-name"></span>
        <span class="rank-stats">
          <span class="rank-score">${entry.score}문제</span>
          <span class="rank-sub">${entry.accuracy}%</span>
        </span>
      `;
      li.querySelector('.rank-name').textContent = entry.name;
      el.resultRankList.appendChild(li);
    });
  }

  function commitTop5Name(rawName) {
    const pending = runtime.pendingRankResult;
    if (!pending || pending.savedRecordId) return;

    const inserted = Engine.insertRankingEntry(
      rankings,
      settings.mode,
      settings.difficulty,
      settings.duration,
      {
        name: rawName,
        score: pending.score,
        accuracy: pending.accuracy,
        maxCombo: pending.maxCombo,
        createdAt: pending.createdAt
      }
    );

    rankings = inserted.store;
    saveRankings();
    pending.savedRecordId = inserted.record.id;

    Sound.playCorrect(4);
    updateBestRecordBadge();
    renderResultLeaderboard();
    showToast(`TOP ${inserted.rankIndex + 1} 저장`);
  }

  // ===== Standalone TOP 5 Ranking Modal =====
  function openRankingModal() {
    runtime.rankFilter = {
      mode: settings.mode,
      difficulty: settings.difficulty,
      duration: settings.duration
    };
    renderRankingModal();
    el.rankModal.classList.remove('hidden');
  }

  function collectDurationsForFilter(mode, difficulty) {
    const base = new Set([30, 60, 90, 120, settings.duration, runtime.rankFilter.duration]);
    const prefix = `${mode}__${difficulty}__`;
    Object.keys(rankings).forEach((k) => {
      if (k.startsWith(prefix) && Array.isArray(rankings[k]) && rankings[k].length > 0) {
        const dur = Number(k.slice(prefix.length));
        if (dur >= Engine.MIN_DURATION && dur <= Engine.MAX_DURATION) {
          base.add(dur);
        }
      }
    });
    return Array.from(base).sort((a, b) => a - b);
  }

  function renderRankingModal() {
    const { mode, difficulty, duration } = runtime.rankFilter;

    el.rankFilterModeBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.rmode === mode);
    });
    el.rankFilterDiffBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.rdiff === difficulty);
    });

    const durations = collectDurationsForFilter(mode, difficulty);
    el.rankFilterTime.innerHTML = '';
    durations.forEach((sec) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `time-filter-pill${sec === duration ? ' active' : ''}`;
      btn.textContent = `${sec}초`;
      btn.addEventListener('click', () => {
        runtime.rankFilter.duration = sec;
        renderRankingModal();
      });
      el.rankFilterTime.appendChild(btn);
    });

    const list = Engine.getBucketList(rankings, mode, difficulty, duration);
    el.rankModalList.innerHTML = '';

    for (let i = 0; i < Engine.TOP_LIMIT; i += 1) {
      const entry = list[i];
      const rankNum = i + 1;
      const badgeClass = rankNum <= 3 ? ` r${rankNum}` : '';
      const li = document.createElement('li');

      if (!entry) {
        li.className = 'arcade-row empty';
        li.innerHTML = `
          <span class="rank-num${badgeClass}">${rankNum}</span>
          <span class="rank-name">기록 없음</span>
          <span class="rank-sub">—</span>
        `;
      } else {
        li.className = 'arcade-row';
        li.innerHTML = `
          <span class="rank-num${badgeClass}">${rankNum}</span>
          <span class="rank-name"></span>
          <span class="rank-stats">
            <span class="rank-score">${entry.score}문제</span>
            <span class="rank-sub">${entry.accuracy}% · ${entry.maxCombo}콤보 · ${formatDateShort(entry.createdAt)}</span>
          </span>
        `;
        li.querySelector('.rank-name').textContent = entry.name;
      }
      el.rankModalList.appendChild(li);
    }
  }

  function closeAllModals() {
    el.timeModal.classList.add('hidden');
    el.resultModal.classList.add('hidden');
    el.rankModal.classList.add('hidden');
  }

  // ===== Event Bindings =====
  el.modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (runtime.phase === 'playing') return;
      Sound.unlock();
      Sound.playKeyPop();
      settings.mode = btn.dataset.mode;
      saveSettings();
      syncSettingsUI();
    });
  });

  el.diffButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (runtime.phase === 'playing') return;
      Sound.unlock();
      Sound.playKeyPop();
      settings.difficulty = btn.dataset.diff;
      saveSettings();
      syncSettingsUI();
    });
  });

  el.btnTimeSetting.addEventListener('click', () => {
    if (runtime.phase === 'playing') return;
    Sound.unlock();
    syncSettingsUI();
    el.timeModal.classList.remove('hidden');
  });

  el.btnTimeMinus.addEventListener('click', () => {
    Sound.playKeyPop();
    settings.duration = Engine.clampDuration(settings.duration - 10);
    saveSettings();
    syncSettingsUI();
  });

  el.btnTimePlus.addEventListener('click', () => {
    Sound.playKeyPop();
    settings.duration = Engine.clampDuration(settings.duration + 10);
    saveSettings();
    syncSettingsUI();
  });

  el.timePresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      Sound.playKeyPop();
      settings.duration = Engine.clampDuration(Number(btn.dataset.seconds));
      saveSettings();
      syncSettingsUI();
    });
  });

  el.btnSound.addEventListener('click', () => {
    settings.muted = !settings.muted;
    saveSettings();
    syncSettingsUI();
    if (!settings.muted) {
      Sound.unlock();
      Sound.playKeyPop();
    }
    showToast(settings.muted ? '사운드 끔' : '사운드 켬');
  });

  el.btnRanking.addEventListener('click', () => {
    if (runtime.phase === 'playing') return;
    Sound.unlock();
    openRankingModal();
  });

  el.bestChip.addEventListener('click', () => {
    if (runtime.phase === 'playing') return;
    openRankingModal();
  });

  el.rankFilterModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      runtime.rankFilter.mode = btn.dataset.rmode;
      renderRankingModal();
    });
  });

  el.rankFilterDiffBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      runtime.rankFilter.difficulty = btn.dataset.rdiff;
      renderRankingModal();
    });
  });

  el.btnStart.addEventListener('click', () => {
    startGame();
  });

  el.btnAbort.addEventListener('click', () => {
    Sound.playBackspace();
    enterReadyState();
  });

  el.btnResultHome.addEventListener('click', () => {
    closeAllModals();
    enterReadyState();
  });

  el.btnResultRetry.addEventListener('click', () => {
    startGame();
  });

  // Close modal buttons & backdrop tap
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-close-modal');
      const modal = document.getElementById(targetId);
      if (modal) modal.classList.add('hidden');
    });
  });

  [el.timeModal, el.rankModal].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.add('hidden');
    });
  });

  if (el.btnBackspace) {
    el.btnBackspace.addEventListener('click', () => {
      handleBackspace();
    });
  }

  // Keypad pointer/click events
  el.keypadButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.key !== undefined) {
        handleDigitInput(btn.dataset.key);
      } else if (btn.dataset.action === 'backspace') {
        handleBackspace();
      } else if (btn.dataset.action === 'submit') {
        handleSubmit();
      }
    });
  });

  // Physical Keyboard Support (digits, Backspace, Enter, Escape)
  function flashKeypadVisual(selector) {
    const btn = document.querySelector(selector);
    if (!btn) return;
    btn.classList.add('pressed');
    setTimeout(() => btn.classList.remove('pressed'), 100);
  }

  document.addEventListener('keydown', (e) => {
    // Ignore when typing inside an input/textarea (especially Korean IME rank name input)
    if (e.target && e.target.closest('input, textarea, select')) {
      return;
    }

    if (e.key === 'Escape') {
      if (!el.timeModal.classList.contains('hidden')) {
        el.timeModal.classList.add('hidden');
      } else if (!el.rankModal.classList.contains('hidden')) {
        el.rankModal.classList.add('hidden');
      }
      return;
    }

    // Do not intercept keys while modals are open
    const modalOpen =
      !el.timeModal.classList.contains('hidden') ||
      !el.resultModal.classList.contains('hidden') ||
      !el.rankModal.classList.contains('hidden');
    if (modalOpen) return;

    if (e.key >= '0' && e.key <= '9') {
      e.preventDefault();
      flashKeypadVisual(`.key-btn[data-key="${e.key}"]`);
      handleDigitInput(e.key);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      flashKeypadVisual('#btnBackspace');
      handleBackspace();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      flashKeypadVisual('.key-btn[data-action="submit"]');
      handleSubmit();
    }
  });

  // ===== PWA Install Prompt & Service Worker Registration =====
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    runtime.deferredInstallPrompt = e;
    el.btnInstall.classList.remove('hidden');
  });

  el.btnInstall.addEventListener('click', async () => {
    if (!runtime.deferredInstallPrompt) return;
    const promptEvent = runtime.deferredInstallPrompt;
    runtime.deferredInstallPrompt = null;
    promptEvent.prompt();
    try {
      await promptEvent.userChoice;
    } catch {}
    el.btnInstall.classList.add('hidden');
  });

  window.addEventListener('appinstalled', () => {
    runtime.deferredInstallPrompt = null;
    el.btnInstall.classList.add('hidden');
    showToast('앱 설치 완료');
  });

  if (
    'serviceWorker' in navigator &&
    (location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1')
  ) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // ===== Boot cleanly in Ready State =====
  enterReadyState();
})();
