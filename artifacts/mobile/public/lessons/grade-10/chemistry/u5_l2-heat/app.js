/* مختبر الحرارة النوعية — Grade 10 Chemistry, Unit 5, Lesson 2 (u5_l2).
   Plain canvas + WebAudio, no libraries. Digits are shown Western (0-9) inside LTR spans.
   What comes from the NCCD book (student book S2, pp.54-61): the specific heats of Table 1
   (J/g.C at 25 C), the relation q = s x m x dT with dT = t2 - t1 (negative q = heat emitted),
   the three worked examples (418 J, 337.5 J, -19 J), and the calorimeter experiment that measures
   copper's specific heat (hot ball into 100 mL of water). The masses, start temperatures, the
   energy supplied in stage 1 and the heat loss in stage 3 are ILLUSTRATIVE, and the screen says so. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var $ = function (s) { return document.querySelector(s); };
  var MINUS = '\u2212';
  var T0 = 25;                      // starting temperature, deg C
  var CW = 4.18;                    // water, J/g.C

  /* ------------------------------------------------------------- data */
  var SUBS = [
    { id: 'water', name: 'الماء', s: 4.18, col: '#4fa8d8' },
    { id: 'eth', name: 'الإيثانول', s: 2.44, col: '#b79ae0' },
    { id: 'al', name: 'الألمنيوم', s: 0.89, col: '#c3cbd1' },
    { id: 'fe', name: 'الحديد', s: 0.45, col: '#7b8590' },
    { id: 'cu', name: 'النحاس', s: 0.38, col: '#c8793a' },
    { id: 'ag', name: 'الفضة', s: 0.24, col: '#dfe5ea' },
    { id: 'au', name: 'الذهب', s: 0.13, col: '#e2b53c' }
  ];
  var EX = [
    { n: 'مثال 1: ماء', sub: 0, m: 20, t2: 30 },
    { n: 'مثال 2: حديد', sub: 3, m: 50, t2: 40 },
    { n: 'مثال 3: نحاس', sub: 4, m: 5, t2: 15 }
  ];

  /* ---------------------------------------------------------------- state */
  var st = {
    stage: 0, t: 0, playing: true, started: false,
    // stage 0
    subA: 3, m0: 100, q0: 500, heated: false, heatT: 0,
    // stage 1
    sub1: 0, m1: 20, t2: 30,
    // stage 2
    mCu: 100, loss: 0, drop: false, dropT: 0,
    music: true, sfx: true, voice: true,
    visited: {}, quiz: null
  };

  /* ---------------------------------------------------------------- text */
  var STAGES = [
    { name: 'جرّب بنفسك', title: 'من يسخن أسرع؟',
      say: 'اختر مادة من الجدول، ثم غيّر الكتلة وكمية الطاقة، واضغط «سخّن». ستحصل المادة وكتلة مساوية من الماء على الطاقة نفسها. راقب الميزانين الحراريين: ترتفع حرارة الفلز أكثر بكثير من حرارة الماء، وستسمع نغمة الفلز ترتفع أسرع. السبب أن الحرارة النوعية للماء كبيرة، فهو يحتاج إلى طاقة أكبر ليرتفع كل جرام منه درجة واحدة. الحرارة النوعية من جدول الكتاب، أما الكتلة والطاقة فقيم توضيحية.' },
    { name: 'المعادلة', title: 'كمية الحرارة: q = s × m × Δt',
      say: 'كمية الحرارة التي تمتصها المادة أو تنبعث منها تساوي الحرارة النوعية مضروبة في الكتلة مضروبة في التغير في درجة الحرارة. والتغير يساوي درجة الحرارة النهائية ناقص الابتدائية. إذا سخنت المادة كان الناتج موجبًا، أي امتصت طاقة. وإذا بردت كان الناتج سالبًا، أي أطلقت طاقة. جرّب أمثلة الكتاب الثلاثة، ثم غيّر المادة والكتلة ودرجة الحرارة النهائية بنفسك.' },
    { name: 'المسعر', title: 'قياس الحرارة النوعية للنحاس',
      say: 'المسعر وعاء معزول نضع فيه كمية معروفة من الماء. نسخّن كرة نحاس في ماء يغلي، ثم ننقلها إلى مئة جرام من الماء البارد. الطاقة التي تفقدها الكرة هي نفسها التي يكتسبها الماء. اضغط «أسقط الكرة»، واقرأ أعلى درجة حرارة يبلغها الماء، ثم احسب الحرارة النوعية للنحاس وقارنها بالجدول. وإذا ضاع جزء من الطاقة إلى المحيط، قلّت القيمة المحسوبة عن قيمة الجدول، فجرّب ذلك بالمنزلق. الكتل ودرجات الحرارة هنا توضيحية.' },
    { name: 'اختبر نفسك', title: 'اختبر نفسك',
      say: 'حان وقت الاختبار. ستة أسئلة قصيرة. اختر الإجابة الصحيحة، وستسمع النتيجة فورًا.' }
  ];
  var WELCOME = 'مرحبًا بك في مختبر الحرارة النوعية. سنكتشف معًا لماذا يسخن الفلز أسرع من الماء، وكيف نحسب كمية الحرارة. ';

  /* --------------------------------------------------------------- format */
  function fmt(x, d) {
    var s = (+x).toFixed(d == null ? 2 : d);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }
  function ltr(s) { return '<span class="ltr">' + s + '</span>'; }
  function signed(v, d) { return (v > 0 ? '+' : v < 0 ? MINUS : '') + fmt(Math.abs(v), d); }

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

    // sizzle: bright noise, loud when the hot ball hits the water
    var n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200;
    A.fizz = c.createGain(); A.fizz.gain.value = 0;
    src.connect(hp); hp.connect(A.fizz); A.fizz.connect(A.sfxBus); src.start();

    // two thermal tones: one for the chosen substance, one for the water
    A.th = c.createOscillator(); A.th.type = 'triangle'; A.th.frequency.value = 300;
    A.thGain = c.createGain(); A.thGain.gain.value = 0;
    A.th.connect(A.thGain); A.thGain.connect(A.sfxBus); A.th.start();
    A.th2 = c.createOscillator(); A.th2.type = 'sine'; A.th2.frequency.value = 200;
    A.th2Gain = c.createGain(); A.th2Gain.gain.value = 0;
    A.th2.connect(A.th2Gain); A.th2Gain.connect(A.sfxBus); A.th2.start();

    startMusic();
  }
  function setBus(g, v) { if (A.ctx) g.gain.setTargetAtTime(v, A.ctx.currentTime, 0.08); }
  function applyBuses() {
    if (!A.ctx) return;
    setBus(A.musicBus, st.music ? (A.duck ? 0.16 : 0.5) : 0);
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
  function sfxHeat() { sweep(300, 900, 0.9, 0.12); }
  function sfxSplash() { sweep(900, 180, 0.35, 0.14); blip(220, 0.25, 'sine', 0.12, 0.05); }

  // continuous sounds that follow the scene; called every frame (f = live numbers of the stage)
  function liveAudio(f) {
    if (!A.ctx) return;
    var now = A.ctx.currentTime, f0 = f || {};
    var on = st.sfx && !!f0.on;
    A.fizz.gain.setTargetAtTime(on && f0.sizzle ? f0.sizzle : 0, now, 0.08);
    A.th.frequency.setTargetAtTime(180 + 700 * (f0.fa || 0), now, 0.1);
    A.thGain.gain.setTargetAtTime(on ? 0.03 : 0, now, 0.2);
    A.th2.frequency.setTargetAtTime(140 + 700 * (f0.fw || 0), now, 0.1);
    A.th2Gain.gain.setTargetAtTime(on && f0.two ? 0.03 : 0, now, 0.2);
  }

  /* ===================================================================== VOICE */
  var V = { voice: null, has: false };
  function pickVoice() {
    if (!('speechSynthesis' in window)) return;
    var vs = speechSynthesis.getVoices() || [];
    var ar = vs.filter(function (v) { return /^ar([-_]|$)/i.test(v.lang); });
    V.voice = ar.filter(function (v) { return /ar[-_]SA/i.test(v.lang); })[0] || ar[0] || null;
    V.has = !!V.voice;
    $('#sayNote').hidden = V.has || !st.voice || !st.started;
  }
  if ('speechSynthesis' in window) {
    pickVoice();
    if (speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', pickVoice);
  }
  function duck(on) { A.duck = on; applyBuses(); }
  function stopVoice() { if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); } catch (e) { } } duck(false); }
  function speak(text) {
    stopVoice();
    if (!st.voice || !('speechSynthesis' in window)) return;
    pickVoice();
    if (!V.has) return;
    var parts = text.match(/[^.؟!]+[.؟!]?/g) || [text]; // no lookbehind: older Safari cannot parse it
    parts.forEach(function (p, i) {
      var u = new SpeechSynthesisUtterance(p);
      u.lang = V.voice.lang; u.voice = V.voice; u.rate = 0.92; u.pitch = 1;
      if (i === 0) u.onstart = function () { duck(true); };
      if (i === parts.length - 1) { u.onend = function () { duck(false); }; u.onerror = function () { duck(false); }; }
      speechSynthesis.speak(u);
    });
  }

  /* ================================================================== CANVAS */
  var cv = $('#cv'), g = cv.getContext('2d'), cw = 0, ch = 0, dpr = 1;
  var FONT = '"IBM Plex Sans Arabic","Segoe UI",Tahoma,Arial,sans-serif';
  var HOT = '#ff8a3d', COLD = '#5cc8ff';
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
  function rrect(x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  // "how hot" 0..1 for glow on a block, from its temperature
  function hotness(T) { return clamp((T - T0) / 80, 0, 1); }
  function block(x, y, w, h, sub, T) {
    g.save();
    rrect(x, y, w, h, 8); g.fillStyle = sub.col; g.fill();
    var k = hotness(T);
    if (k > 0.02) { rrect(x, y, w, h, 8); g.fillStyle = 'rgba(255,110,40,' + (0.62 * k) + ')'; g.fill(); }
    rrect(x, y, w, h, 8); g.strokeStyle = 'rgba(232,243,249,.7)'; g.lineWidth = 2; g.stroke();
    g.restore();
  }
  // a thermometer between lo and hi; returns nothing
  function thermo(x, ty, th, T, lo, hi, color) {
    g.fillStyle = 'rgba(255,255,255,.1)'; g.strokeStyle = 'rgba(200,230,245,.7)'; g.lineWidth = 2;
    g.beginPath(); g.rect(x - 7, ty, 14, th); g.fill(); g.stroke();
    g.beginPath(); g.arc(x, ty + th + 11, 13, 0, TAU); g.fill(); g.stroke();
    var h = clamp((T - lo) / (hi - lo), 0, 1) * th;
    g.fillStyle = color; g.fillRect(x - 4, ty + th - h, 8, h + 4);
    g.beginPath(); g.arc(x, ty + th + 11, 10, 0, TAU); g.fill();
    for (var k = 0; k <= 4; k++) {
      var v = lo + (hi - lo) * k / 4, yy = ty + th - th * k / 4;
      g.strokeStyle = 'rgba(200,230,245,.6)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x + 7, yy); g.lineTo(x + 15, yy); g.stroke();
      txt(fmt(v, hi - lo > 30 ? 0 : 1), x + 19, yy, 11, '#93b3c7', 'left', true, 500);
    }
  }

  /* ---------------------------------------------------------- stage 0: the race */
  function raceNumbers() {
    var a = SUBS[st.subA], dA = st.q0 / (a.s * st.m0), dW = st.q0 / (CW * st.m0);
    return { a: a, dA: dA, dW: dW };
  }
  function drawRace() {
    clear();
    var r = raceNumbers(), small = cw < 520;
    var p = ease(st.heatT / 3.5), tA = T0 + r.dA * p, tW = T0 + r.dW * p;
    var span = Math.max(5, Math.max(r.dA, r.dW) * 1.1), hi = T0 + span;
    var th = ch * (small ? 0.36 : 0.4), ty = ch * 0.29;
    var xA = cw * 0.7, xW = cw * 0.3, bw = small ? 62 : 84, bh = small ? 30 : 38, by = ty + th + 34;
    var cols = [[xA, r.a, tA, r.dA], [xW, SUBS[0], tW, r.dW]];
    cols.forEach(function (c) {
      var x = c[0], sub = c[1], T = c[2];
      txt(sub.name, x, ch * 0.14, small ? 15 : 18, '#e8f3f9', 'center', false, 700);
      txt(fmt(st.m0, 0) + ' g', x, ch * 0.14 + (small ? 20 : 24), 12, '#93b3c7', 'center', true, 500);
      thermo(x - (small ? 8 : 14), ty, th, T, T0, hi, T > T0 ? (hotness(T) > 0.3 ? '#ff6a3d' : '#e8a24a') : '#e24b4b');
      block(x - bw / 2, by, bw, bh, sub, T);
      txt(fmt(T, 1) + ' \u00B0C', x, by + bh + 18, small ? 14 : 16, '#ffd29a', 'center', true, 700);
    });
    // heat arrows pouring onto both blocks while heating
    if (st.heated && p < 0.98) {
      for (var i = 0; i < 3; i++) {
        var off = (st.t * 50 + i * 16) % 48;
        [xA, xW].forEach(function (x) {
          g.globalAlpha = 0.85;
          arrow(x - bw / 2 + 10 + i * (bw - 20) / 2, by - 30 + off * 0.4, x - bw / 2 + 10 + i * (bw - 20) / 2, by - 4 + off * 0.1, HOT, 3);
          g.globalAlpha = 1;
        });
      }
    }
    if (!st.heated) txt('اضغط «سخّن»', cw * 0.5, ch * 0.5, small ? 15 : 17, '#f5b94a', 'center');
    txt('q = ' + fmt(st.q0, 0) + ' J لكل منهما', cw * 0.5, ch * 0.045, small ? 13 : 15, '#f5b94a', 'center', true, 700);
    txt('الكتلة والطاقة قيم توضيحية', cw * 0.5, ch * 0.965, 11, '#93b3c7', 'center', false, 500);
    return { r: r, tA: tA, tW: tW, p: p, hi: hi };
  }

  /* ---------------------------------------------------------- stage 1: the equation */
  function eqNumbers() {
    var sub = SUBS[st.sub1], dt = st.t2 - T0, q = sub.s * st.m1 * dt;
    return { sub: sub, dt: dt, q: q };
  }
  function drawEq() {
    clear();
    var e = eqNumbers(), small = cw < 520, sub = e.sub;
    var T = lerp(T0, st.t2, ease((st.t * 0.5) % 2.4 / 1.4)); // slow loop from t1 up/down to t2
    var bx = cw * (small ? 0.12 : 0.14), by = ch * 0.16, bw = cw * (small ? 0.32 : 0.28), bh = ch * 0.2;
    block(bx, by, bw, bh, sub, T);
    txt(sub.name, bx + bw / 2, by + bh / 2 - 8, small ? 14 : 17, '#0a1b2b', 'center', false, 700);
    txt(fmt(st.m1, 0) + ' g', bx + bw / 2, by + bh / 2 + 12, 13, '#0a1b2b', 'center', true, 700);
    // heat arrows: in when q > 0 (absorbed), out when q < 0 (emitted)
    var absorb = e.q >= 0, col = absorb ? HOT : COLD, k = (st.t * 40) % 40, i;
    g.globalAlpha = 0.9;
    for (i = 0; i < 3; i++) {
      var yy = by + bh * (0.2 + 0.3 * i);
      if (absorb) arrow(bx + bw + 52 - k * 0.5, yy, bx + bw + 8 - k * 0.5 + 10, yy, col, 3);
      else arrow(bx + bw + 8 + k * 0.5, yy, bx + bw + 52 + k * 0.5, yy, col, 3);
    }
    g.globalAlpha = 1;
    txt(absorb ? 'تمتصّ طاقة' : 'تُطلق طاقة', bx + bw / 2, by + bh + 22, 13, col, 'center');
    // thermometer showing t1 -> t2
    var tx = cw * (small ? 0.78 : 0.74), ty = ch * 0.12, th = ch * 0.36, lo = 0, hi = 70;
    thermo(tx, ty, th, T, lo, hi, absorb ? '#ff6a3d' : '#5cc8ff');
    var y1 = ty + th - th * (T0 - lo) / (hi - lo), y2 = ty + th - th * (clamp(st.t2, lo, hi) - lo) / (hi - lo);
    g.setLineDash([4, 4]); g.strokeStyle = '#f5b94a'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(tx - 28, y1); g.lineTo(tx - 8, y1); g.stroke();
    g.beginPath(); g.moveTo(tx - 28, y2); g.lineTo(tx - 8, y2); g.stroke(); g.setLineDash([]);
    txt('t1', tx - 40, y1, 12, '#f5b94a', 'center', true, 700);
    txt('t2', tx - 40, y2 + (Math.abs(y2 - y1) < 14 ? 12 : 0), 12, col, 'center', true, 700);
    // the written equation
    var fs = small ? 14 : 18, ex = cw * 0.5, ey = ch * 0.66;
    txt('q = s \u00D7 m \u00D7 (t2 ' + MINUS + ' t1)', ex, ey, fs, '#93b3c7', 'center', true, 600);
    txt('q = ' + fmt(sub.s) + ' \u00D7 ' + fmt(st.m1, 0) + ' \u00D7 (' + fmt(st.t2, 0) + ' ' + MINUS + ' ' + fmt(T0, 0) + ')', ex, ey + fs * 1.7, fs, '#e8f3f9', 'center', true, 600);
    txt('q = ' + signed(e.q, 3) + ' J', ex, ey + fs * 3.5, fs * 1.35, col, 'center', true, 700);
    txt('t1 = 25 \u00B0C ثابتة. المعادلة والجدول من الكتاب.', cw * 0.5, ch * 0.965, 11, '#93b3c7', 'center', false, 500);
    return { e: e };
  }

  /* ---------------------------------------------------------- stage 2: the calorimeter */
  var MW = 100;                                  // grams of water in the cup (100 mL)
  var CU = SUBS[4];
  function calNumbers() {
    var t1 = T0, t2 = 100, L = st.loss / 100, mc = st.mCu;
    var ks = (1 - L) * mc * CU.s, kw = MW * CW;
    var t3 = (kw * t1 + ks * t2) / (kw + ks);
    var sMeas = kw * (t3 - t1) / (mc * (t2 - t3));
    return { t1: t1, t2: t2, t3: t3, sMeas: sMeas, mc: mc };
  }
  function tempColor(T) { var k = hotness(T) * 1.1; return 'rgba(' + Math.round(200 + 55 * clamp(k, 0, 1)) + ',' + Math.round(121 - 35 * clamp(k, 0, 1)) + ',' + Math.round(58 - 10 * clamp(k, 0, 1)) + ',1)'; }
  function drawCal() {
    clear();
    var c = calNumbers(), small = cw < 520;
    var dt = st.drop ? st.dropT : 0;
    var u = ease(dt / 1.4);                                  // ball travel
    var w = ease((dt - 1.4) / 4.2);                          // water warming
    var tW = lerp(c.t1, c.t3, w), tBall = st.drop ? lerp(c.t2, c.t3, w) : c.t2;
    // hot beaker (left) with boiling water
    var hx = cw * 0.1, hy = ch * 0.34, hw = cw * (small ? 0.26 : 0.2), hh = ch * 0.32;
    g.fillStyle = 'rgba(92,160,210,.5)'; g.fillRect(hx + 2, hy + hh * 0.3, hw - 4, hh * 0.7 - 2);
    g.strokeStyle = 'rgba(200,230,245,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx, hy + hh); g.lineTo(hx + hw, hy + hh); g.lineTo(hx + hw, hy); g.stroke();
    for (var i = 0; i < 6; i++) {
      var ph = (st.t * (0.4 + i * 0.07) + i * 0.3) % 1;
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.3;
      g.beginPath(); g.arc(hx + 10 + (hw - 20) * ((i * 0.37) % 1), hy + hh - 6 - ph * hh * 0.65, 2 + (i % 3), 0, TAU); g.stroke();
    }
    txt('ماء يغلي', hx + hw / 2, hy + hh + 20, 13, '#e8f3f9', 'center');
    txt('t2 = ' + fmt(c.t2, 0) + ' \u00B0C', hx + hw / 2, hy + hh + 40, 13, HOT, 'center', true, 700);
    // cup (right): polystyrene
    var cx0 = cw * (small ? 0.5 : 0.52), cy0 = ch * 0.36, cwid = cw * (small ? 0.24 : 0.2), chh = ch * 0.3;
    var lvlY = cy0 + chh * 0.28;
    g.fillStyle = 'rgba(79,168,216,.55)'; g.fillRect(cx0 + 2, lvlY, cwid - 4, cy0 + chh - lvlY - 2);
    if (w > 0.02) { g.fillStyle = 'rgba(255,120,60,' + (0.1 * (tW - c.t1) / Math.max(1, c.t3 - c.t1)) + ')'; g.fillRect(cx0 + 2, lvlY, cwid - 4, cy0 + chh - lvlY - 2); }
    g.strokeStyle = 'rgba(240,240,240,.85)'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx0 - 4, cy0); g.lineTo(cx0 + 4, cy0 + chh); g.lineTo(cx0 + cwid - 4, cy0 + chh); g.lineTo(cx0 + cwid + 4, cy0); g.stroke();
    txt('كأس رغوة (مسعر)', cx0 + cwid / 2, cy0 + chh + 20, 13, '#e8f3f9', 'center');
    txt(fmt(MW, 0) + ' g ماء', cx0 + cwid / 2, cy0 + chh + 40, 12, '#93b3c7', 'center');
    // the copper ball: from the hot beaker, over an arc, into the cup
    var bx0 = hx + hw / 2, by0 = hy + hh * 0.75, bx1 = cx0 + cwid / 2, by1 = cy0 + chh - 14;
    var bxx = lerp(bx0, bx1, u), byy = lerp(by0, by1, u) - Math.sin(u * Math.PI) * ch * 0.22;
    g.fillStyle = tempColor(tBall); g.beginPath(); g.arc(bxx, byy, small ? 11 : 14, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; g.stroke();
    if (u < 0.98) txt('كرة نحاس ' + fmt(c.mc, 0) + ' g', bxx, byy - (small ? 20 : 24), 12, '#ffd29a', 'center', false, 600);
    // thermometer for the cup water
    var tx = cw * 0.86, ty = ch * 0.14, th = ch * 0.4;
    thermo(tx, ty, th, tW, c.t1, c.t1 + Math.max(3, (c.t3 - c.t1) * 1.15), '#ff6a3d');
    txt(fmt(tW, 1) + ' \u00B0C', tx, ty + th + 38, small ? 14 : 16, '#ffd29a', 'center', true, 700);
    txt('t1 = ' + fmt(c.t1, 0) + ' \u00B0C', cx0 + cwid / 2, cy0 - 18, 13, '#93b3c7', 'center', true, 700);
    // heat flow arrow from ball to water after contact
    if (st.drop && w > 0.05 && w < 0.98) {
      g.globalAlpha = 0.9; arrow(bx1 + 14, by1 - 4, bx1 + cwid * 0.4, by1 - 26, HOT, 3); g.globalAlpha = 1;
    }
    if (!st.drop) txt('اضغط «أسقط الكرة»', cw * 0.5, ch * 0.08, small ? 15 : 17, '#f5b94a', 'center');
    // the calculation, once the water has settled
    if (st.drop && w > 0.98) {
      var fs = small ? 12 : 15;
      txt('s = (' + fmt(MW, 0) + ' \u00D7 ' + fmt(CW) + ' \u00D7 ' + fmt(c.t3 - c.t1, 2) + ') / (' + fmt(c.mc, 0) + ' \u00D7 ' + fmt(c.t2 - c.t3, 2) + ')', cw * 0.5, ch * 0.83, fs, '#e8f3f9', 'center', true, 600);
      txt('s = ' + fmt(c.sMeas, 3) + ' J/g\u00B7\u00B0C', cw * 0.5, ch * 0.83 + fs * 1.8, fs * 1.2, '#6ee7a0', 'center', true, 700);
    }
    txt('الكتل ودرجات الحرارة توضيحية', cw * 0.5, ch * 0.975, 11, '#93b3c7', 'center', false, 500);
    return { c: c, w: w, tW: tW, done: st.drop && w > 0.98 };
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
  // a row of buttons; pressed = the current choice (cur === null: plain buttons, nothing stays pressed)
  function seg(label, opts, cur, onPick, cls) {
    var d = document.createElement('div'); d.className = 'ctl'; d.innerHTML = '<label><span>' + label + '</span></label><div class="seg' + (cls ? ' ' + cls : '') + '"></div>';
    var box = d.querySelector('.seg');
    opts.forEach(function (o) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = o[1]; b.setAttribute('aria-pressed', cur !== null && o[0] === cur ? 'true' : 'false');
      b.addEventListener('click', function () {
        if (cur !== null) { Array.prototype.forEach.call(box.children, function (x) { x.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', 'true'); }
        onPick(o[0]); sfxTick();
      });
      box.appendChild(b);
    });
    ctlEl.appendChild(d);
  }
  function chips(list) {
    roEl.innerHTML = list.map(function (c) { return '<div class="chip' + (c.hot ? ' hot' : '') + '"><small>' + c.label + '</small><span id="' + c.id + '">\u2014</span></div>'; }).join('');
  }
  function setRO(id, html) { var e = document.getElementById(id); if (e) e.innerHTML = html; }

  function resetHeat() { st.heated = false; st.heatT = 0; var b = document.getElementById('heatBtn'); if (b) { b.setAttribute('aria-pressed', 'false'); b.textContent = 'سخّن'; } }
  function doHeat() {
    ensureAudio();
    if (st.heated) { resetHeat(); sfxTick(); return; }
    st.heated = true; st.heatT = 0;
    var b = document.getElementById('heatBtn'); if (b) { b.setAttribute('aria-pressed', 'true'); b.textContent = 'أعد التجربة'; }
    sfxHeat();
  }
  function resetDrop() { st.drop = false; st.dropT = 0; var b = document.getElementById('dropBtn'); if (b) { b.setAttribute('aria-pressed', 'false'); b.textContent = 'أسقط الكرة'; } }
  function doDrop() {
    ensureAudio();
    if (st.drop) { resetDrop(); sfxTick(); return; }
    st.drop = true; st.dropT = 0;
    var b = document.getElementById('dropBtn'); if (b) { b.setAttribute('aria-pressed', 'true'); b.textContent = 'أعد التجربة'; }
    sfxSplash(); setTimeout(function () { if (st.drop) sfxSplash(); }, 1300);
  }

  function bigButton(id, text, pressed, fn) {
    var d = document.createElement('div'); d.className = 'ctl';
    d.innerHTML = '<button class="big" id="' + id + '" type="button" aria-pressed="' + pressed + '">' + text + '</button>';
    ctlEl.appendChild(d); d.querySelector('button').addEventListener('click', fn);
  }
  function buildControls() {
    ctlEl.innerHTML = '';
    if (st.stage === 0) {
      chips([{ id: 'r1', label: 'ارتفاع حرارة المادة' }, { id: 'r2', label: 'ارتفاع حرارة الماء' }, { id: 'r3', label: 'الفلز أسرع بمقدار', hot: true }, { id: 'r4', label: 'الحرارة النوعية s' }]);
      seg('اختر المادة', SUBS.slice(1).map(function (s, i) { return [i + 1, s.name]; }), st.subA, function (i) { st.subA = i; resetHeat(); }, 't3');
      slider('sM', 'الكتلة (توضيحية)', 50, 200, 10, st.m0, 'g', function (v) { st.m0 = v; resetHeat(); });
      slider('sQ', 'الطاقة المعطاة (توضيحية)', 100, 1000, 100, st.q0, 'J', function (v) { st.q0 = v; resetHeat(); });
      bigButton('heatBtn', st.heated ? 'أعد التجربة' : 'سخّن', st.heated, doHeat);
    } else if (st.stage === 1) {
      chips([{ id: 'r1', label: 'الحرارة النوعية s' }, { id: 'r2', label: 'التغير في الحرارة \u0394t' }, { id: 'r3', label: 'كمية الحرارة q', hot: true }, { id: 'r4', label: 'اتجاه الطاقة' }]);
      seg('أمثلة الكتاب', EX.map(function (x, i) { return [i, x.n]; }), null, function (i) {
        var x = EX[i]; st.sub1 = x.sub; st.m1 = x.m; st.t2 = x.t2; buildControls();
      }, 't3');
      seg('المادة', SUBS.map(function (s, i) { return [i, s.name]; }), st.sub1, function (i) { st.sub1 = i; }, 't4');
      slider('sM1', 'الكتلة m', 5, 100, 5, st.m1, 'g', function (v) { st.m1 = v; });
      slider('sT2', 'درجة الحرارة النهائية t2', 5, 60, 1, st.t2, '\u00B0C', function (v) { st.t2 = v; });
    } else if (st.stage === 2) {
      chips([{ id: 'r1', label: 'أعلى حرارة للماء t3' }, { id: 'r2', label: 's المحسوبة للنحاس', hot: true }, { id: 'r3', label: 's في جدول الكتاب' }, { id: 'r4', label: 'الفرق عن الجدول' }]);
      slider('sMc', 'كتلة كرة النحاس (توضيحية)', 50, 200, 10, st.mCu, 'g', function (v) { st.mCu = v; resetDrop(); });
      slider('sL', 'الطاقة الضائعة إلى المحيط (توضيحية)', 0, 15, 1, st.loss, '%', function (v) { st.loss = v; resetDrop(); });
      bigButton('dropBtn', st.drop ? 'أعد التجربة' : 'أسقط الكرة', st.drop, doDrop);
    } else roEl.innerHTML = '';
  }

  /* ================================================================= QUIZ */
  var $q = $('#quiz');
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function uniq(list) { var seen = {}, out = []; list.forEach(function (x) { var k = fmt(x, 3); if (!seen[k]) { seen[k] = 1; out.push(x); } }); return out; }
  function makeQuiz() {
    var qs = [], sub, m, dt, q, opts, a, b, t1, d;
    // 1: compute q
    sub = pick([SUBS[3], SUBS[4], SUBS[2], SUBS[5]]); m = pick([20, 40, 50, 100]); dt = pick([5, 10, 15, 20]); q = sub.s * m * dt;
    opts = uniq([q, sub.s * dt, m * dt, sub.s * m, q * 2]).slice(0, 4);
    if (opts.indexOf(q) < 0) opts[0] = q;
    qs.push({ q: 'سُخّن ' + ltr(m + ' g') + ' من ' + sub.name + ' وارتفعت حرارتها ' + ltr(dt + ' \u00B0C') + '، والحرارة النوعية لها ' + ltr(fmt(sub.s) + ' J/g\u00B7\u00B0C') + '. كم جول امتصّت؟',
      opts: opts.map(function (x) { return ltr(fmt(x, 3) + ' J'); }),
      why: 'q = s \u00D7 m \u00D7 \u0394t = ' + ltr(fmt(sub.s) + ' \u00D7 ' + m + ' \u00D7 ' + dt + ' = ' + fmt(q, 3) + ' J') + '.', ans: opts.indexOf(q) });
    // 2: which rises more
    sub = pick([SUBS[2], SUBS[3], SUBS[4], SUBS[5], SUBS[6]]);
    qs.push({ q: 'سُخّنت كتلتان متساويتان، إحداهما من الماء والأخرى من ' + sub.name + '، بالطاقة نفسها. أيهما ترتفع حرارتها أكثر؟',
      opts: [sub.name, 'الماء', 'ترتفعان بالمقدار نفسه', 'لا يمكن تحديد ذلك'], ans: 0,
      why: 'عند تساوي الكتلة والطاقة يكون الارتفاع \u0394t = q / (s \u00D7 m)، فكلما قلّت الحرارة النوعية زاد الارتفاع. الحرارة النوعية للماء ' + ltr('4.18') + ' وهي أكبر من ' + ltr(fmt(sub.s)) + '.' });
    // 3: meaning of a negative q
    q = pick([19, 120, 240, 337.5]);
    qs.push({ q: 'في تجربة كانت قيمة q تساوي ' + ltr(MINUS + fmt(q) + ' J') + '. ماذا يعني ذلك؟',
      opts: ['أطلقت المادة طاقة وبردت', 'امتصّت المادة طاقة وسخنت', 'لم يتغير شيء في المادة', 'كتلة المادة سالبة'], ans: 0,
      why: 'q = s \u00D7 m \u00D7 \u0394t، والحرارة النوعية والكتلة موجبتان. فإذا كانت q سالبة كانت \u0394t سالبة، أي برُدت المادة وانبعثت منها الطاقة.' });
    // 4: final temperature (silver 0.24 g.C, 50 g)
    t1 = pick([45, 65, 85]); d = pick([10, 20, 30]); q = 0.24 * 50 * d;
    a = uniq([t1 - d, t1 + d, d, t1 - 2 * d]);
    qs.push({ q: 'تنبعث من ' + ltr('50 g') + ' من الفضة طاقة مقدارها ' + ltr(fmt(q, 0) + ' J') + ' فتبرد من ' + ltr(t1 + ' \u00B0C') + '. الحرارة النوعية للفضة ' + ltr('0.24 J/g\u00B7\u00B0C') + '. ما درجة حرارتها النهائية؟',
      opts: a.map(function (x) { return ltr(fmt(x, 0) + ' \u00B0C'); }), ans: 0,
      why: 'q = ' + ltr(MINUS + fmt(q, 0)) + ' = 0.24 \u00D7 50 \u00D7 (t2 ' + MINUS + ' ' + t1 + ')، فتكون \u0394t = ' + ltr(MINUS + d) + ' و t2 = ' + ltr(t1 + ' ' + MINUS + ' ' + d + ' = ' + (t1 - d) + ' \u00B0C') + '.' });
    // 5: why metals heat faster
    qs.push({ q: 'لماذا ترتفع حرارة قطعة الحديد أسرع من حرارة كتلة مساوية من الماء عند تسخينهما بالطاقة نفسها؟',
      opts: ['لأن الحرارة النوعية للحديد أقل', 'لأن الحرارة النوعية للحديد أكبر', 'لأن الحديد يمتص طاقة أكثر', 'لأن كتلة الحديد أكبر'], ans: 0,
      why: 'الحرارة النوعية هي الطاقة اللازمة لرفع جرام واحد درجة واحدة. الحديد يحتاج ' + ltr('0.45 J') + ' فقط والماء يحتاج ' + ltr('4.18 J') + '، فترتفع حرارة الحديد أكثر.' });
    // 6: calorimeter heat loss
    qs.push({ q: 'في تجربة المسعر خرجت قيمة الحرارة النوعية للنحاس أقل قليلًا من قيمة الجدول. ما التفسير المناسب؟',
      opts: ['ضاع جزء من الطاقة إلى المحيط فاكتسب الماء أقل', 'اكتسب الماء طاقة أكثر مما فقدته الكرة', 'الماء يغلي عند الدرجة نفسها دائمًا', 'كتلة الماء أصبحت صفرًا'], ans: 0,
      why: 'نفترض أن كل الطاقة التي فقدتها الكرة اكتسبها الماء. فإذا ضاع جزء منها إلى الكأس والهواء، ارتفعت حرارة الماء أقل، فخرجت القيمة المحسوبة أقل من قيمة الجدول.' });
    qs.forEach(function (x) {
      var idx = x.opts.map(function (_, i) { return i; }); shuffle(idx);
      x.shown = idx.map(function (i) { return x.opts[i]; }); x.correct = idx.indexOf(x.ans);
    });
    return { qs: qs, i: 0, score: 0, answered: false };
  }
  function renderQuiz() {
    var Q = st.quiz, q = Q.qs[Q.i];
    if (Q.i >= Q.qs.length) {
      var s = Q.score, n = Q.qs.length;
      $q.innerHTML = '<div class="qn">النتيجة النهائية</div><div class="score">' + ltr(s + ' / ' + n) + '</div><div class="qt">' +
        (s === n ? 'ممتاز! أجبت عن كل الأسئلة إجابة صحيحة.' : s >= 4 ? 'جيد جدًا. راجع الأسئلة التي أخطأت فيها وجرّب مرة أخرى.' : 'ارجع إلى المراحل السابقة وجرّب التجارب مرة أخرى، ثم أعد المحاولة.') +
        '</div><div class="nav"><button type="button" id="again">أعد الاختبار</button><button type="button" class="primary" id="back">العودة إلى المختبر</button></div>';
      $('#again').onclick = function () { st.quiz = makeQuiz(); renderQuiz(); sfxTick(); };
      $('#back').onclick = function () { goStage(1, true); };
      sfxDone(); speak('أنهيتَ الاختبار. نتيجتك ' + s + ' من ' + n + '.');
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
        speak((ok ? 'صحيح. ' : 'ليست صحيحة. ') + q.why.replace(/<[^>]+>/g, ''));
      });
      box.appendChild(b);
    });
    $('#qnext').onclick = function () { Q.i++; Q.answered = false; stopVoice(); sfxTick(); renderQuiz(); };
  }

  /* ============================================================== STAGE SWITCH */
  function goStage(i, speakIt) {
    i = Math.max(0, Math.min(STAGES.length - 1, i));
    st.stage = i; st.visited[i] = true;
    var quiz = i === STAGES.length - 1;
    $('#labView').hidden = quiz; $q.hidden = !quiz;
    $('#relaunch').hidden = !(i === 0 || i === 2);
    if (quiz) { st.quiz = makeQuiz(); renderQuiz(); stopVoice(); }
    else { buildControls(); resize(); }
    $('#sayTitle').textContent = STAGES[i].title; $('#sayText').textContent = STAGES[i].say;
    $('#prev').disabled = i === 0; $('#prev').style.opacity = i === 0 ? '.4' : '1';
    $('#next').textContent = i === STAGES.length - 1 ? 'من البداية' : 'التالي';
    refreshSteps(); if (st.started) sfxTick();
    if (speakIt) speak(STAGES[i].say);
    if (st.started) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ================================================================== LOOP */
  var last = 0;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
    if (st.playing && st.started) {
      st.t += dt;
      if (st.heated) st.heatT = Math.min(60, st.heatT + dt);
      if (st.drop) st.dropT = Math.min(60, st.dropT + dt);
    }
    var live = null;
    if (!$('#labView').hidden && cw > 0) {
      var o;
      if (st.stage === 0) {
        o = drawRace();
        setRO('r1', st.heated ? ltr(signed(o.tA - T0, 1) + ' \u00B0C') : ltr(signed(o.r.dA, 1) + ' \u00B0C'));
        setRO('r2', st.heated ? ltr(signed(o.tW - T0, 1) + ' \u00B0C') : ltr(signed(o.r.dW, 1) + ' \u00B0C'));
        setRO('r3', ltr(fmt(o.r.dA / o.r.dW, 1) + ' \u00D7'));
        setRO('r4', ltr(fmt(o.r.a.s) + ' / 4.18'));
        live = { on: st.heated && o.p < 0.995, fa: clamp((o.tA - T0) / (o.hi - T0), 0, 1), fw: clamp((o.tW - T0) / (o.hi - T0), 0, 1), two: true };
      } else if (st.stage === 1) {
        o = drawEq();
        setRO('r1', ltr(fmt(o.e.sub.s) + ' J/g\u00B7\u00B0C'));
        setRO('r2', ltr(signed(o.e.dt, 0) + ' \u00B0C'));
        setRO('r3', ltr(signed(o.e.q, 3) + ' J'));
        setRO('r4', o.e.q >= 0 ? 'تُمتَصّ' : 'تنطلق');
      } else if (st.stage === 2) {
        o = drawCal();
        setRO('r1', st.drop ? ltr(fmt(o.tW, 1) + ' \u00B0C') : '\u2014');
        setRO('r2', o.done ? ltr(fmt(o.c.sMeas, 3) + ' J/g\u00B7\u00B0C') : '\u2014');
        setRO('r3', ltr('0.38 J/g\u00B7\u00B0C'));
        setRO('r4', o.done ? ltr(signed((o.c.sMeas - 0.38) / 0.38 * 100, 1) + ' %') : '\u2014');
        live = { on: st.drop, fa: clamp((o.tW - o.c.t1) / Math.max(1, o.c.t3 - o.c.t1), 0, 1), fw: 0, two: false,
          sizzle: st.drop ? 0.1 * Math.exp(-Math.max(0, st.dropT - 1.3) / 1.2) * (st.dropT > 1.2 ? 1 : 0) : 0 };
      }
    }
    liveAudio(live);
    requestAnimationFrame(frame);
  }

  /* ================================================================ WIRING */
  function setTog(btn, key, on) {
    st[key] = on; btn.setAttribute('aria-pressed', on);
    if (key === 'voice' && !on) stopVoice();
    applyBuses(); if (key === 'voice') pickVoice();
  }
  $('#tgMusic').onclick = function () { ensureAudio(); setTog(this, 'music', !st.music); };
  $('#tgSfx').onclick = function () { ensureAudio(); setTog(this, 'sfx', !st.sfx); if (st.sfx) sfxTick(); };
  $('#tgVoice').onclick = function () { setTog(this, 'voice', !st.voice); if (st.voice) speak(STAGES[st.stage].say); };
  $('#pp').onclick = function () { st.playing = !st.playing; this.textContent = st.playing ? 'إيقاف مؤقت' : 'تشغيل'; sfxTick(); };
  $('#relaunch').onclick = function () { if (st.stage === 2) resetDrop(); else resetHeat(); sfxTick(); };
  $('#replay').onclick = function () { ensureAudio(); speak(STAGES[st.stage].say); };
  $('#prev').onclick = function () { goStage(st.stage - 1, true); };
  $('#next').onclick = function () { goStage(st.stage === STAGES.length - 1 ? 0 : st.stage + 1, true); };
  $('#go').onclick = function () {
    ensureAudio(); st.started = true; $('#start').hidden = true; pickVoice();
    speak(WELCOME + STAGES[0].say); blip(523.25, 0.4, 'sine', 0.12); blip(783.99, 0.5, 'sine', 0.1, 0.12);
  };
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (A.ctx) A.ctx.suspend(); stopVoice(); } else if (A.ctx && st.started) A.ctx.resume();
  });
  // a lesson link may ask for a stage: ?s=2
  var qm = /[?&]s=(\d)/.exec(location.search); if (qm) st.stage = Math.min(STAGES.length - 1, +qm[1]);

  goStage(st.stage, false); resize(); requestAnimationFrame(frame);
  // test hook used by the headless render check
  window.__heat = { st: st, goStage: goStage, resize: resize, A: A, doHeat: doHeat, doDrop: doDrop, SUBS: SUBS, calNumbers: calNumbers, eqNumbers: eqNumbers, raceNumbers: raceNumbers };
})();
