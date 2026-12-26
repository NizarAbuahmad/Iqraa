/* مختبر كثيرات الحدود — Grade 10 Mathematics, Unit 5, Lesson 1 (u5_l1).
   Plain canvas + WebAudio, no libraries, no voice-over. Function names, x and digits are Latin, as in the
   NCCD student book (S2, pp.8-17). The curve families in stage 2 are chosen so that every turning value is
   exact (x^2-4, x^3-3x, x^4-4x^2): no reading on screen is a rounded one. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var $ = function (s) { return document.querySelector(s); };
  var MINUS = '\u2212';

  /* ------------------------------------------------------------- data */
  // e: tokens. 's' text | ['^', power] | ['r', radicand] | ['f', numerator, denominator]
  var CARDS = [
    { e: ['6 \u2212 x', ['^', '4']], ok: true, why: 'الأسس صفر و 4، وكلاهما عدد صحيح غير سالب. الدرجة 4.' },
    { e: ['x', ['^', '\u22122'], ' + 3'], ok: false, why: 'أس المتغير سالب، والشرط أن يكون عددًا صحيحًا غير سالب.' },
    { e: [['r', '5'], ' x', ['^', '2']], ok: true, why: 'الجذر على العدد 5 لا على المتغير. المعامل قد يكون أي عدد حقيقي.' },
    { e: [['f', '4', 'x']], ok: false, why: 'المتغير في المقام، أي أن أسه سالب واحد.' },
    { e: ['7'], ok: true, why: 'العدد الثابت كثير حدود درجته صفر.' },
    { e: [['r', 'x + 1']], ok: false, why: 'المتغير تحت الجذر، أي أن الأس نصف، وليس عددًا صحيحًا.' },
    { e: [['f', '1', '2'], ' x', ['^', '3'], ' \u2212 x'], ok: true, why: 'المعامل كسر، وهذا مسموح. الأسس 3 و 1. الدرجة 3.' },
    { e: ['2', ['^', 'x']], ok: false, why: 'المتغير نفسه في موضع الأس، فليس كثير حدود.' },
    { e: [['f', 'x\u00B2 + 3x', 'x']], ok: false, why: 'الاقتران غير معرّف عند x = 0، أما كثير الحدود فمعرّف لكل عدد حقيقي. لذلك لا يساوي x + 3 تمامًا.' },
    { e: ['x', ['^', '2'], ' \u2212 3x', ['^', '5']], ok: true, why: 'الترتيب لا يهم. أكبر أس هو 5، فالدرجة 5 والمعامل الرئيس سالب 3.' }
  ];
  var FAM = {
    1: { c: [0, 1], f: function (x) { return x; }, crit: [] },
    2: { c: [-4, 0, 1], f: function (x) { return x * x - 4; }, crit: [[0, -4]] },
    3: { c: [0, -3, 0, 1], f: function (x) { return x * x * x - 3 * x; }, crit: [[-1, 2], [1, -2]] },
    4: { c: [0, 0, -4, 0, 1], f: function (x) { return x * x * x * x - 4 * x * x; }, crit: [[-Math.SQRT2, -4], [0, 0], [Math.SQRT2, -4]] }
  };
  var DOM = [-1, 2];
  var MO = [
    { name: 's(t) = t\u00B2 \u2212 6t + 5', f: function (t) { return t * t - 6 * t + 5; }, turn: [3], T: 6 },
    { name: 's(t) = \u2212t\u00B2 + 4t', f: function (t) { return -t * t + 4 * t; }, turn: [2], T: 5 },
    { name: 's(t) = t\u00B3 \u2212 6t\u00B2 + 9t', f: function (t) { return t * t * t - 6 * t * t + 9 * t; }, turn: [1, 3], T: 4 }
  ];

  /* ---------------------------------------------------------------- state */
  var st = {
    stage: 0, t: 0, playing: true, started: false,
    ci: 0, order: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], pickd: null, pickT: 0, score: 0, done: 0,
    deg: 3, a: 1, d: 0, closed: false,
    mo: 0, mt: 0, hold: 0,
    music: true, sfx: true, visited: {}, quiz: null
  };

  /* ---------------------------------------------------------------- text */
  var STAGES = [
    { name: 'كثير حدود أم لا؟', title: 'افرز المقادير',
      say: 'انظر إلى أس المتغير في كل حد. إن كان عددًا صحيحًا غير سالب فالمقدار كثير حدود. لا تنخدع بشكل المعامل: قد يكون سالبًا أو كسرًا أو جذرًا. فكّر أولًا، ثم اختر، ثم اقرأ السبب.' },
    { name: 'شكل المنحنى', title: 'الدرجة والمعامل الرئيس والمدى',
      say: 'اختر الدرجة، ثم غيّر المعامل الرئيس a والحد الثابت. ماذا يحدث لطرفي المنحنى عندما يصبح a سالبًا؟ وماذا يحدث للدرجة عندما يصبح a صفرًا؟ بعد ذلك اختر فترة مغلقة وراقب كيف يتغير المدى.' },
    { name: 'اقتران الموقع', title: 'أين الجسم الآن؟',
      say: 'الجسم في الأعلى يتحرك على خط مستقيم فقط. المنحنى في الأسفل ليس طريقه، بل يخبرنا بموقعه عند كل لحظة. إذا كان الموقع سالبًا فالجسم في الجهة السالبة من نقطة الأصل. أوقف الحركة، وحرّك الزمن بيدك، وابحث عن لحظات المرور بنقطة الأصل.' },
    { name: 'اختبر نفسك', title: 'اختبر نفسك', say: 'ستة أسئلة قصيرة. تتغير الأرقام في كل محاولة، ويظهر سبب الإجابة بعد كل سؤال.' }
  ];

  /* --------------------------------------------------------------- format */
  function fmt(x, d) {
    var s = Math.abs(+x).toFixed(d == null ? 2 : d);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return (x < 0 && +s !== 0 ? MINUS : '') + s;
  }
  function ltr(s) { return '<span class="ltr">' + s + '</span>'; }
  var SUPS = { 2: '\u00B2', 3: '\u00B3', 4: '\u2074' };
  // coefficients (index = power) -> "2x³ − 6x + 1"
  function poly(c, v) {
    var out = '';
    for (var p = c.length - 1; p >= 0; p--) {
      var k = c[p]; if (!k) continue;
      var m = Math.abs(k), body = (p && m === 1 ? '' : fmt(m)) + (p ? (v || 'x') + (p > 1 ? (SUPS[p] || '^' + p) : '') : '');
      out += out ? (k < 0 ? ' ' + MINUS + ' ' : ' + ') + body : (k < 0 ? MINUS : '') + body;
    }
    return out || '0';
  }

  /* ===================================================================== AUDIO */
  var A = { ctx: null };
  function ensureAudio() {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var c = new AC(); A.ctx = c;
    A.master = c.createGain(); A.master.gain.value = 0.9; A.master.connect(c.destination);
    A.musicBus = c.createGain(); A.musicBus.gain.value = st.music ? 0.5 : 0; A.musicBus.connect(A.master);
    A.sfxBus = c.createGain(); A.sfxBus.gain.value = st.sfx ? 0.8 : 0; A.sfxBus.connect(A.master);

    var dl = c.createDelay(1.0); dl.delayTime.value = 0.42;
    var fb = c.createGain(); fb.gain.value = 0.35;
    var wet = c.createGain(); wet.gain.value = 0.5;
    dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(A.musicBus);
    A.echo = dl;

    // position tone: its pitch follows s(t) in stage 3
    A.th = c.createOscillator(); A.th.type = 'triangle'; A.th.frequency.value = 300;
    A.thGain = c.createGain(); A.thGain.gain.value = 0;
    A.th.connect(A.thGain); A.thGain.connect(A.sfxBus); A.th.start();

    startMusic();
  }
  function setBus(g, v) { if (A.ctx) g.gain.setTargetAtTime(v, A.ctx.currentTime, 0.08); }
  function applyBuses() {
    if (!A.ctx) return;
    setBus(A.musicBus, st.music ? 0.5 : 0);
    setBus(A.sfxBus, st.sfx ? 0.8 : 0);
  }
  function midi(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  var M = { next: 0, pluck: 0, i: 0, timer: null };
  var CH = [[57, 60, 64, 67, 71], [53, 57, 60, 64, 67], [48, 52, 55, 59, 62], [55, 59, 62, 66, 69]];
  var PENT = [69, 72, 74, 76, 79, 81, 84];
  function startMusic() {
    if (M.timer) return;
    M.next = A.ctx.currentTime + 0.1; M.pluck = A.ctx.currentTime + 1.5;
    M.timer = setInterval(musicTick, 300); musicTick();
  }
  function pad(t, notes, dur) {
    var c = A.ctx;
    notes.forEach(function (m, k) {
      var o = c.createOscillator(); o.type = k === 0 ? 'sine' : 'triangle';
      o.frequency.value = midi(k === 0 ? m - 12 : m);
      o.detune.value = (Math.random() - 0.5) * 8;
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1000;
      var g = c.createGain(); var peak = k === 0 ? 0.07 : 0.03;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 2.2);
      g.gain.setValueAtTime(peak, t + dur - 2.2);
      g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.5);
      o.connect(lp); lp.connect(g); g.connect(A.musicBus);
      o.start(t); o.stop(t + dur + 1.6);
    });
  }
  function bell(t, m) {
    var c = A.ctx, o = c.createOscillator(), o2 = c.createOscillator();
    o.type = 'sine'; o.frequency.value = midi(m); o2.type = 'sine'; o2.frequency.value = midi(m) * 2.76;
    var g = c.createGain(), g2 = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    g2.gain.setValueAtTime(0.0001, t); g2.gain.linearRampToValueAtTime(0.018, t + 0.01); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g); o2.connect(g2); g.connect(A.musicBus); g2.connect(A.musicBus); g.connect(A.echo);
    o.start(t); o.stop(t + 2.5); o2.start(t); o2.stop(t + 0.7);
  }
  function musicTick() {
    var c = A.ctx; if (!c) return;
    while (M.next < c.currentTime + 1.2) { pad(M.next, CH[M.i % CH.length], 8); M.i++; M.next += 8; }
    while (M.pluck < c.currentTime + 1.2) {
      bell(M.pluck, PENT[Math.floor(Math.random() * PENT.length)]);
      M.pluck += 1.3 + Math.random() * 2.6;
    }
  }

  function blip(freq, dur, type, vol, when) {
    if (!A.ctx || !st.sfx) return;
    var c = A.ctx, t = c.currentTime + (when || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.15, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(A.sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function sweep(f1, f2, dur, vol) {
    if (!A.ctx || !st.sfx) return;
    var c = A.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1);
    o.connect(g); g.connect(A.sfxBus); o.start(t); o.stop(t + dur + 0.2);
  }
  var lastTick = 0;
  function sfxTick() { blip(900, 0.06, 'triangle', 0.1); }
  function sfxSlider(norm) {
    var n = performance.now(); if (n - lastTick < 70) return; lastTick = n;
    blip(300 + norm * 700, 0.09, 'sine', 0.09);
  }
  function sfxOk() { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { blip(f, 0.45, 'sine', 0.13, i * 0.09); }); }
  function sfxNo() { blip(150, 0.35, 'sawtooth', 0.09); blip(110, 0.4, 'sine', 0.14, 0.08); }
  function sfxDone() { [392, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { blip(f, 0.7, 'triangle', 0.12, i * 0.12); }); }
  function sfxPos(on, v) { if (!A.ctx) return; var n = A.ctx.currentTime; A.th.frequency.setTargetAtTime(320 + v * 22, n, 0.05); A.thGain.gain.setTargetAtTime(on ? 0.05 : 0, n, 0.12); }

  /* ================================================================== CANVAS */
  var cv = $('#cv'), g = cv.getContext('2d'), cw = 0, ch = 0, dpr = 1;
  var FONT = '"IBM Plex Sans Arabic","Segoe UI",Tahoma,Arial,sans-serif';
  var CYAN = '#4fd1e8', AMBER = '#f5b94a', GREEN = '#6ee7a0', RED = '#ff7a7f', DIM = '#93b3c7', INK = '#e8f3f9';
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    var r = cv.getBoundingClientRect(); cw = r.width; ch = r.height;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  function txt(s, x, y, size, color, align, isLtr, weight) {
    g.font = (weight || 600) + ' ' + size + 'px ' + FONT;
    g.fillStyle = color || '#e8f3f9'; g.textAlign = align || 'center'; g.textBaseline = 'middle';
    g.direction = isLtr ? 'ltr' : 'rtl';
    g.fillText(s, x, y);
  }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function ease(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function arrow(x1, y1, x2, y2, color, w) {
    var a = Math.atan2(y2 - y1, x2 - x1), h = 9;
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = w || 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.beginPath(); g.moveTo(x2, y2);
    g.lineTo(x2 - h * Math.cos(a - 0.45), y2 - h * Math.sin(a - 0.45));
    g.lineTo(x2 - h * Math.cos(a + 0.45), y2 - h * Math.sin(a + 0.45)); g.closePath(); g.fill();
  }
  function clear() {
    var gr = g.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, '#0a1b2b'); gr.addColorStop(1, '#06101a');
    g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
  }

  /* ------------------------------------------------- maths tokens on canvas */
  function mFont(sz) { g.font = '600 ' + sz + 'px ' + FONT; }
  function mWidth(e, sz) {
    var w = 0;
    e.forEach(function (k) {
      if (typeof k === 'string') { mFont(sz); w += g.measureText(k).width; }
      else if (k[0] === '^') { mFont(sz * 0.6); w += g.measureText(k[1]).width + 2; }
      else if (k[0] === 'r') { mFont(sz); w += g.measureText(k[1]).width + sz * 0.62; }
      else { mFont(sz * 0.8); w += Math.max(g.measureText(k[1]).width, g.measureText(k[2]).width) + sz * 0.3; }
    });
    return w;
  }
  function drawMath(e, cx, cy, sz, color) {
    var x = cx - mWidth(e, sz) / 2;
    g.direction = 'ltr'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = color; g.strokeStyle = color; g.lineWidth = Math.max(1.5, sz / 16);
    e.forEach(function (k) {
      var w;
      if (typeof k === 'string') { mFont(sz); g.fillText(k, x, cy); x += g.measureText(k).width; }
      else if (k[0] === '^') { mFont(sz * 0.6); g.fillText(k[1], x + 1, cy - sz * 0.42); x += g.measureText(k[1]).width + 2; }
      else if (k[0] === 'r') {
        mFont(sz); w = g.measureText(k[1]).width;
        g.beginPath(); g.moveTo(x, cy + sz * 0.05); g.lineTo(x + sz * 0.14, cy); g.lineTo(x + sz * 0.3, cy + sz * 0.45); g.lineTo(x + sz * 0.46, cy - sz * 0.58); g.lineTo(x + sz * 0.56 + w, cy - sz * 0.58); g.stroke();
        g.fillText(k[1], x + sz * 0.5, cy); x += w + sz * 0.62;
      } else {
        mFont(sz * 0.8); var a = g.measureText(k[1]).width, b = g.measureText(k[2]).width; w = Math.max(a, b) + sz * 0.16;
        g.fillText(k[1], x + sz * 0.07 + (w - a) / 2, cy - sz * 0.56); g.fillText(k[2], x + sz * 0.07 + (w - b) / 2, cy + sz * 0.56);
        g.beginPath(); g.moveTo(x + sz * 0.07, cy); g.lineTo(x + sz * 0.07 + w, cy); g.stroke(); x += w + sz * 0.14;
      }
    });
  }
  function box(x, y, w, h, r, fill, line, lw) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (line) { g.strokeStyle = line; g.lineWidth = lw || 2; g.stroke(); }
  }

  /* --------------------------------------------------------- stage 0: sorting */
  function cur() { return CARDS[st.order[st.ci]]; }
  function drawSort() {
    clear();
    var phone = cw < 560, bw = cw * (phone ? 0.42 : 0.3), bh = ch * 0.24, by = ch - bh - 16;
    var yes = { x: cw - 16 - bw, c: GREEN, n: 'كثير حدود' }, no = { x: 16, c: RED, n: 'ليس كثير حدود' };
    [yes, no].forEach(function (b) {
      box(b.x, by, bw, bh, 14, 'rgba(18,48,74,.75)', b.c, 2);
      txt(b.n, b.x + bw / 2, by + bh / 2, phone ? 15 : 19, b.c, 'center', false, 700);
    });
    txt('البطاقة ' + Math.min(st.ci + 1, CARDS.length) + ' من ' + CARDS.length, cw / 2, 22, 14, DIM, 'center', false, 500);
    var w = phone ? cw * 0.72 : Math.min(420, cw * 0.46), h = ch * 0.36, x0 = cw / 2, y0 = ch * 0.1 + h / 2 + 12, k = 0, c = cur(), line = CYAN;
    if (st.pickd !== null) {
      k = ease(st.pickT / 0.7); line = c.ok ? GREEN : RED;
      var tb = c.ok ? yes : no; x0 = lerp(x0, tb.x + bw / 2, k); y0 = lerp(y0, by - h * 0.32, k * 0.6);
    } else y0 += Math.sin(st.t * 1.8) * 3;
    var sc = 1 - 0.22 * k; x0 = clamp(x0, w * sc / 2 + 8, cw - w * sc / 2 - 8);
    box(x0 - w * sc / 2, y0 - h * sc / 2, w * sc, h * sc, 16, '#12304a', line, 2.5);
    drawMath(c.e, x0, y0, (phone ? 34 : 46) * sc, INK);
  }
  function choose(v) {
    if (st.pickd !== null) return;
    ensureAudio(); st.pickd = v; st.pickT = 0; st.done++;
    var c = cur(), ok = v === c.ok; if (ok) { st.score++; sfxOk(); } else sfxNo();
    $('#fb').innerHTML = (ok ? '<b style="color:#6ee7a0">صحيح.</b> ' : '<b style="color:#ff9a9d">ليس كذلك.</b> ') + c.why;
    $('#bY').disabled = $('#bN').disabled = true;
    var n = $('#bNext'); n.hidden = false; n.textContent = st.ci === CARDS.length - 1 ? 'ابدأ الفرز من جديد' : 'البطاقة التالية'; n.focus({ preventScroll: true });
  }
  function nextCard() {
    if (st.ci === CARDS.length - 1) { st.ci = 0; st.score = 0; st.done = 0; shuffle(st.order); } else st.ci++;
    st.pickd = null; sfxTick(); buildControls();
  }

  /* ----------------------------------------------------------- stage 1: shape */
  function f1(x) { return st.a * FAM[st.deg].f(x) + st.d; }
  function coeffs() { var c = FAM[st.deg].c.map(function (k) { return k * st.a; }); c[0] += st.d; return c; }
  function zeros() {
    if (!st.a) return [];
    var turns = FAM[st.deg].crit.map(function (c) { return [c[0], st.a * c[1] + st.d]; }), z = [], i;
    turns.forEach(function (p) { if (p[1] === 0) z.push(p[0]); });
    var ends = [-20].concat(turns.map(function (p) { return p[0]; }), [20]);
    for (i = 0; i < ends.length - 1; i++) {
      var lo = ends[i], hi = ends[i + 1], fl = i === 0 ? f1(lo) : turns[i - 1][1], fh = i === ends.length - 2 ? f1(hi) : turns[i][1];
      if (fl * fh >= 0) continue;
      for (var n = 0; n < 60; n++) { var m = (lo + hi) / 2; if (f1(m) * fl > 0) lo = m; else hi = m; }
      z.push((lo + hi) / 2);
    }
    return z.filter(function (x) { return !st.closed || (x > DOM[0] - 1e-9 && x < DOM[1] + 1e-9); }).sort(function (p, q) { return p - q; });
  }
  function range() {
    if (!st.a) return '{' + fmt(st.d) + '}';
    var v = FAM[st.deg].crit.filter(function (c) { return !st.closed || (c[0] > DOM[0] && c[0] < DOM[1]); }).map(function (c) { return st.a * c[1] + st.d; });
    if (st.closed) { v.push(f1(DOM[0]), f1(DOM[1])); return '[' + fmt(Math.min.apply(null, v)) + ', ' + fmt(Math.max.apply(null, v)) + ']'; }
    if (st.deg % 2) return '(' + MINUS + '\u221E, \u221E)';
    return st.a > 0 ? '[' + fmt(Math.min.apply(null, v)) + ', \u221E)' : '(' + MINUS + '\u221E, ' + fmt(Math.max.apply(null, v)) + ']';
  }
  function axes(px, py, pw, ph, x0, x1, y0, y1, sx, sy, lx, ly) {
    var X = function (x) { return px + (x - x0) / (x1 - x0) * pw; }, Y = function (y) { return py + ph - (y - y0) / (y1 - y0) * ph; }, i;
    g.lineWidth = 1;
    for (i = Math.ceil(x0 / sx) * sx; i <= x1 + 1e-9; i += sx) {
      g.strokeStyle = Math.abs(i) < 1e-9 ? 'rgba(200,225,240,.75)' : 'rgba(160,205,230,.13)'; g.beginPath(); g.moveTo(X(i), py); g.lineTo(X(i), py + ph); g.stroke();
      if (Math.abs(i) > 1e-9) txt(fmt(i), X(i), clamp(Y(0) + 12, py, py + ph + 12), 11, DIM, 'center', true, 500);
    }
    for (i = Math.ceil(y0 / sy) * sy; i <= y1 + 1e-9; i += sy) {
      g.strokeStyle = Math.abs(i) < 1e-9 ? 'rgba(200,225,240,.75)' : 'rgba(160,205,230,.13)'; g.beginPath(); g.moveTo(px, Y(i)); g.lineTo(px + pw, Y(i)); g.stroke();
      if (Math.abs(i) > 1e-9) txt(fmt(i), X(Math.max(0, x0)) - 6, Y(i), 11, DIM, 'right', true, 500);
    }
    txt(lx, px + pw - 4, Y(0) - 12, 14, INK, 'right', true); txt(ly, X(Math.max(0, x0)) + 8, py + 8, 14, INK, 'left', true);
    return { X: X, Y: Y };
  }
  function curve(P, f, a, b, color, w) {
    g.strokeStyle = color; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath();
    for (var i = 0; i <= 240; i++) { var x = a + (b - a) * i / 240, y = P.Y(f(x)); if (i) g.lineTo(P.X(x), y); else g.moveTo(P.X(x), y); }
    g.stroke();
  }
  function dot(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = '#06101a'; g.lineWidth = 2; g.stroke(); }
  function drawShape() {
    clear();
    var px = 14, py = 44, pw = cw - 28, ph = ch - 62, P;
    txt('f(x) = ' + poly(coeffs()), cw / 2, 22, cw < 560 ? 18 : 21, AMBER, 'center', true, 700);
    P = axes(px, py, pw, ph, -4, 4, -13, 13, 1, 4, 'x', 'y');
    g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip();
    if (st.closed) { g.fillStyle = 'rgba(79,209,232,.08)'; g.fillRect(P.X(DOM[0]), py, P.X(DOM[1]) - P.X(DOM[0]), ph); curve(P, f1, -4, 4, 'rgba(79,209,232,.25)', 2); curve(P, f1, DOM[0], DOM[1], CYAN, 3.5); }
    else curve(P, f1, -4, 4, CYAN, 3.5);
    if (st.closed) DOM.forEach(function (x) { dot(P.X(x), P.Y(f1(x)), 6, CYAN); });
    zeros().forEach(function (x) { dot(P.X(x), P.Y(0), 6, AMBER); });
    g.restore();
  }

  /* -------------------------------------------------------- stage 2: position */
  function drawPos() {
    clear();
    var m = MO[st.mo], s = m.f(st.mt), phone = cw < 560, y = ch * 0.17, x0 = 26, x1 = cw - 26, lo = -6, hi = 6;
    var X = function (v) { return x0 + (v - lo) / (hi - lo) * (x1 - x0); };
    g.strokeStyle = 'rgba(200,225,240,.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0 - 12, y); g.lineTo(x1 + 12, y); g.stroke();
    for (var i = lo; i <= hi; i++) {
      g.strokeStyle = i ? DIM : AMBER; g.lineWidth = i ? 1.5 : 3; g.beginPath(); g.moveTo(X(i), y - (i ? 6 : 11)); g.lineTo(X(i), y + (i ? 6 : 11)); g.stroke();
      if (!phone || i % 2 === 0) txt(fmt(i), X(i), y + 20, 12, i ? DIM : AMBER, 'center', true, 500);
    }
    txt('نقطة الأصل', X(0), y + 37, 12, AMBER, 'center', false, 500);
    // side labels sit away from the body so they never cover it
    txt('الجهة السالبة', X(-4), y + 37, 12, DIM, 'center', false, 500); txt('الجهة الموجبة', X(4), y + 37, 12, DIM, 'center', false, 500);
    var bx = X(s);
    g.strokeStyle = 'rgba(79,209,232,.55)'; g.lineWidth = 7; g.beginPath(); g.moveTo(X(0), y); g.lineTo(bx, y); g.stroke();
    dot(bx, y, 12, CYAN); txt(fmt(s, 1), bx, y - 24, 14, CYAN, 'center', true, 700);
    var py = ch * 0.36, ph = ch * 0.6, P = axes(phone ? 30 : 40, py, cw - (phone ? 44 : 60), ph, 0, m.T, -6, 6, 1, 2, 't', 's(t)');
    curve(P, m.f, 0, m.T, 'rgba(245,185,74,.35)', 2.5); if (st.mt > 0) curve(P, m.f, 0, st.mt, AMBER, 3.5);
    var gx = P.X(st.mt), gy = P.Y(s); g.setLineDash([5, 5]); g.strokeStyle = 'rgba(79,209,232,.8)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(gx, P.Y(0)); g.lineTo(gx, gy); g.lineTo(P.X(0), gy); g.stroke(); g.setLineDash([]);
    dot(gx, gy, 8, CYAN);
    return s;
  }

  /* ============================================================ STEPS + UI */
  var stepsEl = $('#steps');
  STAGES.forEach(function (s, i) {
    var b = document.createElement('button'); b.type = 'button';
    b.innerHTML = '<b>' + (i + 1) + '</b>' + s.name;
    b.addEventListener('click', function () { goStage(i, true); });
    stepsEl.appendChild(b);
  });
  function refreshSteps() {
    Array.prototype.forEach.call(stepsEl.children, function (b, i) {
      if (i === st.stage) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.classList.toggle('done', !!st.visited[i] && i !== st.stage);
    });
  }

  var ctlEl = $('#controls'), roEl = $('#readouts');
  function slider(id, label, min, max, step, val, unit, onInput, show) {
    var d = document.createElement('div'); d.className = 'ctl';
    d.innerHTML = '<label for="' + id + '"><span>' + label + '</span><span class="v" id="' + id + 'V"></span></label>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '">';
    ctlEl.appendChild(d);
    var inp = d.querySelector('input'), out = d.querySelector('.v');
    var upd = function () { out.innerHTML = ltr((show ? show(+inp.value) : fmt(inp.value)) + ' ' + unit); };
    inp.addEventListener('input', function () { upd(); onInput(+inp.value); sfxSlider((inp.value - min) / (max - min)); });
    upd(); return inp;
  }
  function seg(label, opts, cur, onPick, wide) {
    var d = document.createElement('div'); d.className = 'ctl'; d.innerHTML = '<label><span>' + label + '</span></label><div class="seg' + (wide ? ' wide' : '') + '"></div>';
    var box = d.querySelector('.seg');
    opts.forEach(function (o) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = o[1]; b.setAttribute('aria-pressed', o[0] === cur ? 'true' : 'false');
      b.addEventListener('click', function () { Array.prototype.forEach.call(box.children, function (x) { x.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', 'true'); onPick(o[0]); sfxTick(); });
      box.appendChild(b);
    });
    ctlEl.appendChild(d);
  }
  function chips(list) {
    roEl.innerHTML = list.map(function (c) { return '<div class="chip' + (c.hot ? ' hot' : '') + '"><small>' + c.label + '</small><span id="' + c.id + '">\u2014</span></div>'; }).join('');
  }
  function setRO(id, html) { var e = document.getElementById(id); if (e) e.innerHTML = html; }

  function buildControls() {
    ctlEl.innerHTML = '';
    if (st.stage === 0) {
      chips([{ id: 'r1', label: 'إجابات صحيحة', hot: true }, { id: 'r2', label: 'بطاقات مكتملة' }]);
      var d = document.createElement('div'); d.className = 'ctl'; d.style.gridColumn = '1/-1';
      d.innerHTML = '<div class="seg"><button type="button" id="bY">كثير حدود</button><button type="button" id="bN">ليس كثير حدود</button></div>';
      ctlEl.appendChild(d);
      var f = document.createElement('div'); f.className = 'ctl'; f.id = 'fb'; f.setAttribute('aria-live', 'polite'); f.textContent = 'انظر إلى أس المتغير، ثم اختر.'; ctlEl.appendChild(f);
      var n = document.createElement('button'); n.type = 'button'; n.className = 'big'; n.id = 'bNext'; n.hidden = true; ctlEl.appendChild(n);
      $('#bY').onclick = function () { choose(true); }; $('#bN').onclick = function () { choose(false); }; n.onclick = nextCard;
    } else if (st.stage === 1) {
      chips([{ id: 'r1', label: 'الدرجة', hot: true }, { id: 'r2', label: 'المعامل الرئيس' }, { id: 'r3', label: 'المجال' }, { id: 'r4', label: 'المدى', hot: true }, { id: 'r5', label: 'عدد الأصفار' }]);
      seg('اختر الدرجة', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], st.deg, function (v) { st.deg = v; });
      slider('sA', 'المعامل الرئيس', -2, 2, 0.5, st.a, '', function (v) { st.a = v; });
      slider('sD', 'إزاحة المنحنى رأسيًّا', -4, 4, 1, st.d, '', function (v) { st.d = v; });
      seg('المجال', [[false, 'كل الأعداد الحقيقية'], [true, 'الفترة من ' + MINUS + '1 إلى 2']], st.closed, function (v) { st.closed = v; }, true);
    } else if (st.stage === 2) {
      chips([{ id: 'r1', label: 'الزمن t' }, { id: 'r2', label: 'الموقع s(t)', hot: true }, { id: 'r3', label: 'أين الجسم؟', hot: true }, { id: 'r4', label: 'اتجاه الحركة' }]);
      seg('اختر اقتران الموقع', MO.map(function (m, i) { return [i, m.name]; }), st.mo, function (i) { st.mo = i; st.mt = 0; st.hold = 0; buildControls(); }, true);
      Array.prototype.forEach.call(ctlEl.querySelectorAll('.seg button'), function (b) { b.dir = 'ltr'; });
      slider('sT', 'حرّك الزمن بيدك', 0, MO[st.mo].T, 0.1, st.mt, 's', function (v) { st.mt = v; setPlay(false); });
    } else roEl.innerHTML = '';
  }

  /* ================================================================= QUIZ */
  var $q = $('#quiz');
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function P2(c, v) { return ltr(poly(c, v)); }
  // the first option of every question is the right one; order is shuffled below
  function makeQuiz() {
    var qs = [], k, n, q;
    k = pick([['3x\u2074 \u2212 \u221A2 x', 'الجذر على العدد 2 فقط، والأسس 4 و 1'], ['x\u00B2/5 + 1', 'القسمة على العدد 5 تعني أن المعامل خُمس، والأسس 2 و 0'], ['\u22128', 'العدد الثابت كثير حدود درجته صفر']]);
    qs.push({ q: 'أيّ الآتية كثير حدود؟', opts: [ltr(k[0]), ltr('5/x + 2'), ltr('\u221Ax + 1'), ltr('3<sup>x</sup> \u2212 1')], why: k[1] + '. أما البقية ففيها المتغير في المقام أو تحت الجذر أو في الأس.' });
    n = pick([3, 4]); k = pick([2, 3, 5]);
    var c = [7, 6, 0, 0, 0]; c[n] = -k; c.length = n + 1;
    qs.push({ q: 'ما المعامل الرئيس لكثير الحدود ' + ltr('6x + 7 \u2212 ' + poly([0].concat(Array(n - 1).fill(0), [k]))) + '؟', opts: [MINUS + k, '6', '7', '' + k].map(ltr), why: 'نرتّب من الأكبر أسًّا إلى الأصغر: ' + P2(c) + '. معامل أول حد هو ' + ltr(MINUS + k) + '، والإشارة جزء منه.' });
    q = pick([4, 6, 7, 9]);
    qs.push({ q: 'ما ناتج ' + ltr('(x\u00B2 + 2x) \u2212 (3x \u2212 ' + q + ')') + '؟', opts: [[q, -1, 1], [-q, -1, 1], [-q, 5, 1], [q, 5, 1]].map(function (o) { return P2(o); }), why: 'نغيّر إشارة كل حد في القوس الثاني: ' + ltr('x\u00B2 + 2x \u2212 3x + ' + q) + '، والناتج ' + P2([q, -1, 1]) + '.' });
    k = pick([[3, 2], [4, 3], [5, 2]]);
    qs.push({ q: 'كثير حدود درجته ' + ltr(k[0]) + ' ضُرب في كثير حدود درجته ' + ltr(k[1]) + '. ما درجة الناتج؟', opts: [k[0] + k[1], k[0] * k[1], k[0], k[0] - k[1]].map(function (v) { return ltr(v); }), why: 'عند ضرب الحدين الرئيسين نجمع الأسين: ' + ltr(k[0] + ' + ' + k[1] + ' = ' + (k[0] + k[1])) + '.' });
    k = pick([2, 3, 4]); n = k * k - 6 * k + 5;
    var side = function (v, neg) { return 'على بُعد ' + ltr(v + ' m') + ' في الجهة ' + (neg ? 'السالبة' : 'الموجبة'); };
    qs.push({ q: 'يتحرك جسم وفق ' + ltr('s(t) = t\u00B2 \u2212 6t + 5') + ' بالأمتار. أين يكون عند ' + ltr('t = ' + k + ' s') + '؟', opts: [side(-n, true), side(-n, false), side(5, false), 'عند نقطة الأصل'], why: ltr('s(' + k + ') = ' + k * k + ' \u2212 ' + 6 * k + ' + 5 = ' + MINUS + (-n)) + '. الإشارة السالبة تدل على الجهة، والمسافة عن نقطة الأصل ' + ltr(-n + ' m') + '.' });
    qs.push({ q: 'منحنى الموقع مع الزمن نزل ثم صعد. ماذا نستنتج عن الجسم المتحرك على خط مستقيم؟', opts: ['تحرك في اتجاه ثم رجع', 'سار في طريق منحنٍ', 'نزل عن مرتفع ثم صعد', 'توقف طوال الوقت'], why: 'المنحنى يربط الموقع بالزمن ولا يرسم الطريق. نقصان الموقع ثم زيادته يعني أن الجسم غيّر اتجاهه على الخط نفسه.' });
    qs.forEach(function (q) {
      var idx = q.opts.map(function (_, i) { return i; }); shuffle(idx);
      q.shown = idx.map(function (i) { return q.opts[i]; }); q.correct = idx.indexOf(0);
    });
    return { qs: qs, i: 0, score: 0, answered: false };
  }
  function renderQuiz() {
    var Q = st.quiz, q = Q.qs[Q.i];
    if (Q.i >= Q.qs.length) {
      var s = Q.score, n = Q.qs.length;
      $q.innerHTML = '<div class="qn">النتيجة النهائية</div><div class="score">' + ltr(s + ' / ' + n) + '</div><div class="qt">' +
        (s === n ? 'ممتاز! أجبت عن كل الأسئلة إجابة صحيحة.' : s >= 4 ? 'جيد جدًا. راجع الأسئلة التي أخطأت فيها وجرّب مرة أخرى.' : 'ارجع إلى المراحل السابقة وجرّب مرة أخرى، ثم أعد المحاولة.') +
        '</div><div class="nav"><button type="button" id="again">أعد الاختبار</button><button type="button" class="primary" id="back">العودة إلى المختبر</button></div>';
      $('#again').onclick = function () { st.quiz = makeQuiz(); renderQuiz(); sfxTick(); };
      $('#back').onclick = function () { goStage(1, true); };
      sfxDone();
      return;
    }
    $q.innerHTML = '<div class="qn">السؤال ' + ltr((Q.i + 1) + ' / ' + Q.qs.length) + '</div><div class="qt">' + q.q + '</div><div class="opts" id="opts"></div><div class="why" id="why" hidden></div><div class="nav" id="qnav" hidden><button type="button" class="primary" id="qnext">' + (Q.i === Q.qs.length - 1 ? 'اعرض النتيجة' : 'السؤال التالي') + '</button></div>';
    var box = $('#opts');
    q.shown.forEach(function (o, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.innerHTML = o;
      b.addEventListener('click', function () {
        if (Q.answered) return; Q.answered = true; ensureAudio();
        var ok = i === q.correct; if (ok) { Q.score++; sfxOk(); b.classList.add('ok'); } else { sfxNo(); b.classList.add('no'); box.children[q.correct].classList.add('ok'); }
        var w = $('#why'); w.hidden = false; w.innerHTML = (ok ? '<b style="color:#6ee7a0">صحيح.</b> ' : '<b style="color:#ff9a9d">ليست صحيحة.</b> ') + q.why;
        $('#qnav').hidden = false;
      });
      box.appendChild(b);
    });
    $('#qnext').onclick = function () { Q.i++; Q.answered = false; sfxTick(); renderQuiz(); };
  }

  /* ============================================================== STAGE SWITCH */
  function setPlay(on) { st.playing = on; $('#pp').textContent = on ? 'إيقاف مؤقت' : 'تشغيل'; }
  function goStage(i) {
    i = clamp(i, 0, STAGES.length - 1);
    st.stage = i; st.visited[i] = true;
    var quiz = i === STAGES.length - 1;
    $('#labView').hidden = quiz; $q.hidden = !quiz;
    $('#tools').hidden = i !== 2; $('#relaunch').hidden = i !== 2;
    if (quiz) { st.quiz = makeQuiz(); renderQuiz(); }
    else { if (i === 0) st.pickd = null; if (i === 2) { st.mt = 0; st.hold = 0; setPlay(true); } buildControls(); resize(); }
    $('#sayTitle').textContent = STAGES[i].title; $('#sayText').textContent = STAGES[i].say;
    $('#prev').disabled = i === 0; $('#prev').style.opacity = i === 0 ? '.4' : '1';
    $('#next').textContent = quiz ? 'من البداية' : 'التالي';
    refreshSteps(); var sb = stepsEl.children[i]; stepsEl.scrollTo({ left: sb.offsetLeft - (stepsEl.clientWidth - sb.offsetWidth) / 2 }); if (st.started) { sfxTick(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }

  /* ================================================================== LOOP */
  var last = 0;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - last) / 1000 || 0), sounding = false; last = ts;
    if (st.started) { st.t += dt; if (st.pickd !== null) st.pickT += dt; }
    if (!$('#labView').hidden && cw > 0) {
      if (st.stage === 0) {
        drawSort(); setRO('r1', ltr(st.score + ' / ' + st.done)); setRO('r2', ltr(st.done + ' / ' + CARDS.length));
      } else if (st.stage === 1) {
        drawShape(); var zero = !st.a && !st.d;
        setRO('r1', zero ? 'غير معرّفة' : ltr(st.a ? st.deg : 0)); setRO('r2', ltr(zero ? '0' : fmt(st.a || st.d)));
        setRO('r3', st.closed ? ltr('[' + MINUS + '1, 2]') : 'كل الأعداد الحقيقية'); setRO('r4', ltr(range())); setRO('r5', zero ? 'لا نهائي' : ltr(zeros().length));
      } else if (st.stage === 2) {
        var m = MO[st.mo];
        if (st.playing && st.started) {
          if (st.mt >= m.T) { st.hold += dt; if (st.hold > 1.5) { st.mt = 0; st.hold = 0; } }
          else { st.mt = Math.min(m.T, st.mt + dt * 0.7); sounding = true; }
          var inp = $('#sT'); if (inp) { inp.value = st.mt; $('#sTV').innerHTML = ltr(fmt(st.mt, 1) + ' s'); }
        }
        var s = drawPos(), near = Math.abs(s) < 0.05, up = m.f(st.mt + 1e-3) > s, turning = m.turn.some(function (t) { return Math.abs(t - st.mt) < 0.04; });
        setRO('r1', ltr(fmt(st.mt, 1) + ' s')); setRO('r2', ltr(fmt(s, 2) + ' m'));
        setRO('r3', near ? 'عند نقطة الأصل' : s > 0 ? 'في الجهة الموجبة' : 'في الجهة السالبة');
        setRO('r4', st.mt >= m.T ? 'انتهت الحركة' : turning ? 'يغيّر اتجاهه' : up ? 'نحو الموجب' : 'نحو السالب');
        sfxPos(sounding, s);
      }
    }
    if (st.stage !== 2) sfxPos(false, 0);
    requestAnimationFrame(frame);
  }

  /* ================================================================ WIRING */
  function setTog(btn, key, on) { st[key] = on; btn.setAttribute('aria-pressed', on); applyBuses(); }
  $('#tgMusic').onclick = function () { ensureAudio(); setTog(this, 'music', !st.music); };
  $('#tgSfx').onclick = function () { ensureAudio(); setTog(this, 'sfx', !st.sfx); if (st.sfx) sfxTick(); };
  $('#pp').onclick = function () { setPlay(!st.playing); sfxTick(); };
  $('#relaunch').onclick = function () { st.mt = 0; st.hold = 0; setPlay(true); sfxTick(); };
  $('#prev').onclick = function () { goStage(st.stage - 1); };
  $('#next').onclick = function () { goStage(st.stage === STAGES.length - 1 ? 0 : st.stage + 1); };
  $('#go').onclick = function () {
    ensureAudio(); st.started = true; $('#start').hidden = true;
    blip(523.25, 0.4, 'sine', 0.12); blip(783.99, 0.5, 'sine', 0.1, 0.12);
  };
  document.addEventListener('visibilitychange', function () {
    if (!A.ctx) return; if (document.hidden) A.ctx.suspend(); else if (st.started) A.ctx.resume();
  });
  // a lesson link may ask for a stage: ?s=2
  var qm = /[?&]s=(\d)/.exec(location.search);
  goStage(qm ? +qm[1] : 0); requestAnimationFrame(frame);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
  // test hook used by the headless check
  window.__poly = { st: st, goStage: goStage, CARDS: CARDS, MO: MO, FAM: FAM, range: range, zeros: zeros, makeQuiz: makeQuiz, A: A };
})();
