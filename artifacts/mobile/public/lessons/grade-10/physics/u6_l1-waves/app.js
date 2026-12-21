/* مختبر الموجات — Grade 10 Physics, Unit 6, Lesson 1 (u6_l1).
   Plain canvas + WebAudio, no libraries. Physics is computed in SI units;
   digits are shown Western (0-9) inside LTR spans. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var $ = function (s) { return document.querySelector(s); };
  var W_M = 12;            // visible tank width, metres
  var SOUND_WIN = 8;       // visible window in the sound stage, metres
  var V_AIR = 340, V_WATER = 1500; // m/s, rounded for teaching

  /* ---------------------------------------------------------------- state */
  var st = {
    stage: 0, t: 0, t0: 0, playing: true, started: false,
    A: 0.35, f: 0.6, v: 2,
    medium: 'air', fHz: 440, amp: 0.6, toneOn: false,
    music: true, sfx: true, voice: true,
    visited: {}, quiz: null
  };
  var lam = function () { return st.v / st.f; };

  /* ---------------------------------------------------------------- text */
  var STAGES = [
    { name: 'الطاقة لا المادة', title: 'الموجات تنقل الطاقة ولا تنقل المادة',
      say: 'راقب الفلين الأحمر. تمرّ الموجة من تحته فيرتفع وينخفض، لكنه لا يتحرك نحو الشاطئ. أما القارب في آخر الحوض فيهتزّ عندما تصله الموجة، لأن الطاقة وصلت إليه. الموجات تنقل الطاقة ولا تنقل المادة. غيّر السعة والتردد، ثم اضغط «أعد إطلاق الموجة».' },
    { name: 'صفات الموجة', title: 'السعة والطول الموجي والتردد والزمن الدوري',
      say: 'هذه موجة مستعرضة. السعة هي أقصى ارتفاع عن موضع الاتزان. الطول الموجي هو المسافة بين قمتين متتاليتين. والزمن الدوري هو الزمن الذي تحتاجه نقطة لتُكمل اهتزازة كاملة، وهو مقلوب التردد. غيّر التردد والسرعة، ولاحظ أن سرعة الموجة تساوي الطول الموجي ضرب التردد.' },
    { name: 'مستعرضة وطولية', title: 'الموجة المستعرضة والموجة الطولية',
      say: 'في الموجة المستعرضة تهتزّ الجسيمات عموديًا على اتجاه انتشار الموجة. وفي الموجة الطولية تهتزّ في اتجاه الانتشار نفسه، فتتكوّن مناطق تضاغط ومناطق تخلخل. الجسيم الأحمر في الحالتين لا ينتقل مع الموجة، بل يهتزّ حول موضعه.' },
    { name: 'الصوت', title: 'الصوت موجة طولية',
      say: 'الصوت موجة طولية. اضغط «شغّل الصوت» وغيّر التردد. كلما زاد التردد ارتفعت حِدّة الصوت وقصر طوله الموجي. وكلما زادت السعة ارتفع الصوت. ثم جرّب الماء، وبعدها الفراغ: الصوت يحتاج إلى وسط مادي ينتشر فيه.' },
    { name: 'اختبر نفسك', title: 'اختبر نفسك',
      say: 'حان وقت الاختبار. ستة أسئلة قصيرة. اختر الإجابة الصحيحة، وستسمع النتيجة فورًا.' }
  ];
  var WELCOME = 'مرحبًا بك في مختبر الموجات. سنكتشف معًا كيف تنتقل الطاقة من مكانٍ إلى آخر. ';

  /* --------------------------------------------------------------- format */
  function fmt(x, d) {
    var s = (+x).toFixed(d == null ? 2 : d);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }
  function ltr(s) { return '<span class="ltr">' + s + '</span>'; }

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

    // soft echo for the music
    var dl = c.createDelay(1.0); dl.delayTime.value = 0.42;
    var fb = c.createGain(); fb.gain.value = 0.35;
    var wet = c.createGain(); wet.gain.value = 0.5;
    dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(A.musicBus);
    A.echo = dl;

    // water swell: filtered noise whose loudness rises and falls at the wave frequency
    var n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    var src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    A.swell = c.createGain(); A.swell.gain.value = 0;
    A.swellOut = c.createGain(); A.swellOut.gain.value = 0;
    A.lfo = c.createOscillator(); A.lfo.frequency.value = st.f;
    A.lfoAmt = c.createGain(); A.lfoAmt.gain.value = 0.2;
    A.lfo.connect(A.lfoAmt); A.lfoAmt.connect(A.swell.gain);
    src.connect(lp); lp.connect(A.swell); A.swell.connect(A.swellOut); A.swellOut.connect(A.sfxBus);
    src.start(); A.lfo.start();
    // the swell node's base gain is its .gain.value, the LFO adds to it
    A.swell.gain.value = 0.25;

    // the tone of stage 4
    A.osc = c.createOscillator(); A.osc.type = 'sine'; A.osc.frequency.value = st.fHz;
    A.osc2 = c.createOscillator(); A.osc2.type = 'sine'; A.osc2.frequency.value = st.fHz * 2;
    var g2 = c.createGain(); g2.gain.value = 0.12;
    A.toneLp = c.createBiquadFilter(); A.toneLp.type = 'lowpass'; A.toneLp.frequency.value = 9000;
    A.toneGain = c.createGain(); A.toneGain.gain.value = 0;
    A.osc.connect(A.toneLp); A.osc2.connect(g2); g2.connect(A.toneLp);
    A.toneLp.connect(A.toneGain); A.toneGain.connect(A.sfxBus);
    A.osc.start(); A.osc2.start();

    startMusic();
    applyStageAudio();
  }
  function setBus(g, v) { if (A.ctx) g.gain.setTargetAtTime(v, A.ctx.currentTime, 0.08); }
  function applyBuses() {
    if (!A.ctx) return;
    setBus(A.musicBus, st.music ? (A.duck ? 0.16 : 0.5) : 0);
    setBus(A.sfxBus, st.sfx ? 0.8 : 0);
  }
  function applyStageAudio() {
    if (!A.ctx) return;
    var water = st.stage <= 1;
    setBus(A.swellOut, water ? 0.5 : 0);
    A.lfo.frequency.setTargetAtTime(st.f, A.ctx.currentTime, 0.1);
    A.lfoAmt.gain.setTargetAtTime(0.1 + 0.5 * st.A, A.ctx.currentTime, 0.1);
    applyTone();
  }
  function applyTone() {
    if (!A.ctx) return;
    var now = A.ctx.currentTime;
    A.osc.frequency.setTargetAtTime(st.fHz, now, 0.03);
    A.osc2.frequency.setTargetAtTime(st.fHz * 2, now, 0.03);
    A.toneLp.frequency.setTargetAtTime(st.medium === 'water' ? 450 : 9000, now, 0.1);
    var on = st.stage === 3 && st.toneOn && st.medium !== 'vacuum';
    var g = on ? 0.05 + 0.3 * st.amp * st.amp : 0;
    if (on && st.medium === 'water') g *= 0.7;
    A.toneGain.gain.setTargetAtTime(g, now, 0.08);
  }
  function midi(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // generative ambient music: slow pad chords + sparse bell notes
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
    while (M.next < c.currentTime + 1.2) {
      pad(M.next, CH[M.i % CH.length], 8); M.i++; M.next += 8;
    }
    while (M.pluck < c.currentTime + 1.2) {
      bell(M.pluck, PENT[Math.floor(Math.random() * PENT.length)]);
      M.pluck += 1.3 + Math.random() * 2.6;
    }
  }

  // short effects
  function blip(freq, dur, type, vol, when) {
    if (!A.ctx || !st.sfx) return;
    var c = A.ctx, t = c.currentTime + (when || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.15, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(A.sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  var lastTick = 0;
  function sfxTick() { blip(900, 0.06, 'triangle', 0.1); }
  function sfxSlider(norm) {
    var n = performance.now(); if (n - lastTick < 70) return; lastTick = n;
    blip(300 + norm * 700, 0.09, 'sine', 0.09);
  }
  function sfxOk() { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { blip(f, 0.45, 'sine', 0.13, i * 0.09); }); }
  function sfxNo() { blip(150, 0.35, 'sawtooth', 0.09); blip(110, 0.4, 'sine', 0.14, 0.08); }
  function sfxHit() { blip(660, 0.5, 'sine', 0.13); blip(990, 0.4, 'sine', 0.06, 0.02); }
  function sfxDone() { [392, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { blip(f, 0.7, 'triangle', 0.12, i * 0.12); }); }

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
  function resize() {
    var r = cv.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = r.width; ch = r.height;
    cv.width = Math.max(1, Math.round(cw * dpr)); cv.height = Math.max(1, Math.round(ch * dpr));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  var FONT = '"IBM Plex Sans Arabic","Segoe UI",Tahoma,sans-serif';
  function txt(s, x, y, size, col, align, weight) {
    g.font = (weight || 600) + ' ' + size + 'px ' + FONT;
    g.fillStyle = col || '#e8f3f9'; g.textAlign = align || 'center'; g.textBaseline = 'middle';
    g.fillText(s, x, y);
  }
  function arrow(x1, y1, x2, y2, col, w) {
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = w || 2;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    var a = Math.atan2(y2 - y1, x2 - x1), h = 8;
    [[x2, y2, a], [x1, y1, a + Math.PI]].forEach(function (p) {
      g.beginPath(); g.moveTo(p[0], p[1]);
      g.lineTo(p[0] - h * Math.cos(p[2] - 0.45), p[1] - h * Math.sin(p[2] - 0.45));
      g.lineTo(p[0] - h * Math.cos(p[2] + 0.45), p[1] - h * Math.sin(p[2] + 0.45));
      g.closePath(); g.fill();
    });
  }
  function bg() {
    var gr = g.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, '#0a1c2d'); gr.addColorStop(1, '#06101a');
    g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
  }

  /* ------------------------------------------------ stage 1: the water tank */
  function Y1(x, t) {
    var tt = t - st.t0, front = st.v * tt;
    if (x > front) return 0;
    var e = Math.min(1, (front - x) / 0.6);
    return st.A * e * Math.sin(TAU * (st.f * tt - x / lam()));
  }
  var ev = { cork: false, boat: false };
  function drawTank() {
    bg();
    var pad = 26, x0 = pad, x1 = cw - pad, pxm = (x1 - x0) / W_M;
    var waterY = ch * 0.5, vs = ch * 0.42;     // metres -> px (vertical)
    var X = function (m) { return x0 + m * pxm; };
    var surf = function (m) { return waterY - Y1(m, st.t) * vs; };
    // water body
    g.beginPath(); g.moveTo(X(0), ch - 22);
    for (var m = 0; m <= W_M + 0.001; m += 0.1) g.lineTo(X(m), surf(m));
    g.lineTo(X(W_M), ch - 22); g.closePath();
    var wg = g.createLinearGradient(0, waterY - 60, 0, ch); wg.addColorStop(0, 'rgba(79,209,232,.55)'); wg.addColorStop(1, 'rgba(14,70,110,.85)');
    g.fillStyle = wg; g.fill();
    g.beginPath();
    for (m = 0; m <= W_M + 0.001; m += 0.1) { if (m === 0) g.moveTo(X(m), surf(m)); else g.lineTo(X(m), surf(m)); }
    g.strokeStyle = '#bff3ff'; g.lineWidth = 2.5; g.stroke();
    // tank walls and floor
    g.strokeStyle = 'rgba(190,230,245,.5)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x0 - 6, waterY - vs * 0.7); g.lineTo(x0 - 6, ch - 20); g.lineTo(x1 + 6, ch - 20); g.lineTo(x1 + 6, waterY - vs * 0.7); g.stroke();
    // paddle (left)
    var pdx = 6 * Math.sin(TAU * st.f * (st.t - st.t0)) * Math.min(1, st.A / 0.35);
    g.fillStyle = '#9fb7c6'; g.fillRect(x0 - 5 + pdx, waterY - vs * 0.55, 8, vs * 0.55 + 40);
    // equilibrium line
    g.setLineDash([5, 6]); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x0, waterY); g.lineTo(x1, waterY); g.stroke(); g.setLineDash([]);
    txt('خط الاتزان', x0 + 56, waterY - 9, 11, 'rgba(255,255,255,.55)', 'center', 500);

    // cork at 5 m: moves only up and down
    var cx = X(5), cy = surf(5);
    if (st.trace) {
      g.setLineDash([3, 4]); g.strokeStyle = 'rgba(255,90,95,.6)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(cx, waterY - st.A * vs - 8); g.lineTo(cx, waterY + st.A * vs + 8); g.stroke(); g.setLineDash([]);
    }
    g.fillStyle = '#ff5a5f'; g.beginPath(); g.arc(cx, cy - 8, 9, 0, TAU); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
    txt('فلين', cx, waterY - st.A * vs - 26, 12, '#ffb3b5');

    // boat at 10.6 m: rocks when the wave front arrives
    var bx = X(10.6), by = surf(10.6), sl = (surf(10.9) - surf(10.3)) / (0.6 * pxm), ang = Math.atan(sl);
    g.save(); g.translate(bx, by); g.rotate(ang);
    g.fillStyle = '#c98b4a'; g.beginPath(); g.moveTo(-24, -14); g.lineTo(24, -14); g.lineTo(16, 4); g.lineTo(-16, 4); g.closePath(); g.fill();
    g.fillStyle = '#e8f3f9'; g.fillRect(-1.5, -40, 3, 26);
    g.beginPath(); g.moveTo(2, -40); g.lineTo(20, -22); g.lineTo(2, -22); g.closePath(); g.fill();
    g.restore();
    txt('قارب', bx, waterY - st.A * vs - 56, 12, '#ffe0a8');

    // crest marker
    var tt = st.t - st.t0, xc = st.v * tt - lam() / 4;
    if (xc > 0 && xc < W_M) {
      var px = X(xc), py = surf(xc) - 14;
      g.fillStyle = '#f5b94a'; g.beginPath(); g.moveTo(px, py); g.lineTo(px - 8, py - 14); g.lineTo(px + 8, py - 14); g.closePath(); g.fill();
      txt('قمة', px, py - 26, 11, '#f5b94a');
    }
    // events: wave reaches cork / boat
    var front = st.v * tt;
    if (!ev.cork && front >= 5) { ev.cork = true; sfxHit(); }
    if (!ev.boat && front >= 10.6) { ev.boat = true; blip(440, 0.6, 'sine', 0.14); blip(880, 0.5, 'sine', 0.07, 0.03); }
    return { tt: tt, front: front, corkY: Y1(5, st.t), boatMoving: front >= 10.6 };
  }

  /* ---------------------------------------- stage 2: graphs and the formulas */
  function drawProps() {
    bg();
    var padL = 34, padR = 20, w = cw - padL - padR, pxm = w / W_M;
    var topH = ch * 0.56, y1 = topH * 0.5 + 10;          // snapshot axis
    var vsA = topH * 0.34 / 0.6;                         // px per metre of displacement
    var T = 1 / st.f, L = lam();
    txt('الموجة الآن: الإزاحة مقابل الموضع', cw / 2, 12, 12, '#93b3c7', 'center', 500);
    // axis
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(padL, y1); g.lineTo(cw - padR, y1); g.stroke();
    // curve y(x) at time t: moving right
    var Y = function (x, t) { return st.A * Math.sin(TAU * (st.f * t - x / L)); };
    g.beginPath();
    for (var px = 0; px <= w; px += 2) { var xm = px / pxm; var yy = y1 - Y(xm, st.t) * vsA; if (px === 0) g.moveTo(padL + px, yy); else g.lineTo(padL + px, yy); }
    g.strokeStyle = '#4fd1e8'; g.lineWidth = 3; g.stroke();
    // choose two consecutive crests inside the view: x = L*(f t - 1/4 - k)
    var base = st.f * st.t - 0.25, k0 = Math.ceil(base - W_M / L);
    var crests = [];
    for (var k = k0; k <= Math.floor(base); k++) { var xc = L * (base - k); if (xc > 0.2 && xc < W_M - 0.2) crests.push(xc); }
    crests.sort(function (a, b) { return a - b; });
    if (crests.length >= 2) {
      var c1 = padL + crests[0] * pxm, c2 = padL + crests[1] * pxm, ya = y1 - st.A * vsA - 16;
      g.setLineDash([3, 4]); g.strokeStyle = 'rgba(245,185,74,.6)'; g.lineWidth = 1;
      [c1, c2].forEach(function (c) { g.beginPath(); g.moveTo(c, y1 - st.A * vsA); g.lineTo(c, ya - 6); g.stroke(); });
      g.setLineDash([]);
      arrow(c1 + 2, ya, c2 - 2, ya, '#f5b94a', 2);
      txt('λ', (c1 + c2) / 2, ya - 11, 15, '#f5b94a', 'center', 700);
    }
    if (crests.length >= 1) {
      var cc = padL + crests[Math.min(crests.length - 1, crests.length > 1 ? 1 : 0)] * pxm;
      arrow(cc + 14, y1, cc + 14, y1 - st.A * vsA, '#6ee7a0', 2);
      txt('A', cc + 28, y1 - st.A * vsA / 2, 15, '#6ee7a0', 'center', 700);
    }
    // observation point at x = 1 m
    var xo = 1.0, pox = padL + xo * pxm, poy = y1 - Y(xo, st.t) * vsA;
    g.fillStyle = '#ff5a5f'; g.beginPath(); g.arc(pox, poy, 7, 0, TAU); g.fill();
    txt('نقطة الرصد', pox + 36, y1 + vsA * 0.6 + 24, 11, '#ffb3b5', 'center', 500);

    // lower graph: displacement vs time at that point (scrolling)
    var gy0 = topH + 10, gh = ch - gy0 - 16, y2 = gy0 + gh / 2, win = 6, pps = w / win;
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(padL, gy0 - 6); g.lineTo(cw - padR, gy0 - 6); g.stroke();
    txt('إزاحة نقطة الرصد مع الزمن', cw / 2, gy0 + 4, 12, '#93b3c7', 'center', 500);
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(padL, y2 + 6); g.lineTo(cw - padR, y2 + 6); g.stroke();
    var vs2 = (gh * 0.36) / 0.6;
    g.beginPath();
    for (var q = 0; q <= w; q += 2) { var tq = st.t - (w - q) / pps; var yv = y2 + 6 - Y(xo, tq) * vs2; if (q === 0) g.moveTo(padL + q, yv); else g.lineTo(padL + q, yv); }
    g.strokeStyle = '#ff8a8e'; g.lineWidth = 2.5; g.stroke();
    g.fillStyle = '#ff5a5f'; g.beginPath(); g.arc(cw - padR, y2 + 6 - Y(xo, st.t) * vs2, 6, 0, TAU); g.fill();
    // period: two latest crests of the point's own history, t = (0.25 + k)/f + xo/v
    var nowK = Math.floor((st.t - xo / st.v) * st.f - 0.25), ta = (0.25 + nowK - 1) / st.f + xo / st.v, tb = ta + T;
    var sa = cw - padR - (st.t - ta) * pps, sb = cw - padR - (st.t - tb) * pps, yt = y2 + 6 - st.A * vs2 - 14;
    if (sa > padL + 6 && sb < cw - padR) {
      g.setLineDash([3, 4]); g.strokeStyle = 'rgba(245,185,74,.6)'; g.lineWidth = 1;
      [sa, sb].forEach(function (c) { g.beginPath(); g.moveTo(c, y2 + 6 - st.A * vs2); g.lineTo(c, yt - 5); g.stroke(); });
      g.setLineDash([]);
      arrow(sa + 2, yt, sb - 2, yt, '#f5b94a', 2); txt('T', (sa + sb) / 2, yt - 11, 15, '#f5b94a', 'center', 700);
    }
  }

  /* ------------------------------------ stage 3: transverse vs longitudinal */
  function drawTypes() {
    bg();
    var pad = 30, w = cw - 2 * pad, pxm = w / W_M, N = 56, L = lam();
    var rowT = ch * 0.27, rowL = ch * 0.74, vs = ch * 0.17 / 0.6;
    var th = function (x, t) { return TAU * (st.f * t - x / L); };
    var Al = Math.min(0.7 * st.A, 0.14 * L);
    // section titles
    txt('موجة مستعرضة: الاهتزاز عموديّ على الانتشار', cw / 2, 16, 13, '#4fd1e8', 'center', 600);
    txt('موجة طولية: الاهتزاز في اتجاه الانتشار', cw / 2, ch * 0.5 + 4, 13, '#f5b94a', 'center', 600);
    g.strokeStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.moveTo(pad, ch * 0.5 - 8); g.lineTo(cw - pad, ch * 0.5 - 8); g.stroke();
    // density bands behind the longitudinal row
    for (var px = 0; px < w; px += 4) {
      var xm = px / pxm, d = Math.cos(th(xm, st.t)); var al = Math.max(0, d) * 0.28;
      g.fillStyle = 'rgba(245,185,74,' + al.toFixed(3) + ')'; g.fillRect(pad + px, rowL - 40, 4, 80);
    }
    var hi = Math.round(5 / W_M * (N - 1));
    for (var i = 0; i < N; i++) {
      var xe = i / (N - 1) * W_M, ex = pad + xe * pxm;
      var yT = rowT - st.A * Math.sin(th(xe, st.t)) * vs;
      var sL = Al * Math.sin(th(xe, st.t)), lx = ex + sL * pxm;
      var red = i === hi;
      g.fillStyle = red ? '#ff5a5f' : '#4fd1e8'; g.beginPath(); g.arc(ex, yT, red ? 7 : 4.2, 0, TAU); g.fill();
      for (var r = -2; r <= 2; r++) {
        if (r !== 0 && red) { g.fillStyle = '#ff5a5f'; } else g.fillStyle = red ? '#ff5a5f' : '#f5b94a';
        g.beginPath(); g.arc(lx, rowL + r * 15, red ? 5 : 3.4, 0, TAU); g.fill();
      }
    }
    // direction cues
    var hx = pad + 5 / W_M * w;
    arrow(hx + 22, rowT + st.A * vs + 22, hx + 22, rowT - st.A * vs - 22, '#ffb3b5', 2); txt('اهتزاز', hx + 52, rowT, 12, '#ffb3b5', 'center', 500);
    arrow(hx - Al * pxm - 14, rowL + 56, hx + Al * pxm + 14, rowL + 56, '#ffb3b5', 2); txt('اهتزاز', hx, rowL + 72, 12, '#ffb3b5', 'center', 500);
    arrow(cw - pad - 90, ch * 0.5 + 24, cw - pad - 10, ch * 0.5 + 24, '#e8f3f9', 2); txt('اتجاه انتشار الموجة', cw - pad - 50, ch * 0.5 + 40, 11, '#e8f3f9', 'center', 500);
    // compression / rarefaction labels: compression where cos(theta) = 1
    var base = st.f * st.t, labels = [];
    for (var k = -3; k <= 40; k++) {
      var xcmp = L * (base - k), xrar = L * (base - k - 0.5);
      if (xcmp > 0.8 && xcmp < W_M - 0.8) labels.push([xcmp, 'تضاغط', '#f5b94a']);
      if (xrar > 0.8 && xrar < W_M - 0.8) labels.push([xrar, 'تخلخل', '#93b3c7']);
    }
    labels.sort(function (a, b) { return a[0] - b[0]; });
    var shownC = 0, shownR = 0;
    labels.forEach(function (l) {
      var isC = l[1] === 'تضاغط'; if ((isC ? shownC : shownR) >= 2) return;
      if (isC) shownC++; else shownR++;
      txt(l[1], pad + l[0] * pxm, rowL - 52, 12, l[2], 'center', 600);
    });
    return { Al: Al };
  }

  /* --------------------------------------------------- stage 4: sound stage */
  function mediumInfo() {
    if (st.medium === 'water') return { v: V_WATER, vis: 3.0, name: 'الماء' };
    if (st.medium === 'air') return { v: V_AIR, vis: 1.4, name: 'الهواء' };
    return { v: 0, vis: 0, name: 'الفراغ' };
  }
  function drawSound() {
    bg();
    var med = mediumInfo(), pad = 56, w = cw - pad - 16, pxm = w / SOUND_WIN, rows = 7, N = 150;
    var cy = ch * 0.46, rh = ch * 0.07;
    var lamR = med.v ? med.v / st.fHz : 0;
    var th = function (x, t) { return TAU * (med.vis / lamR * t - x / lamR); };
    var Al = lamR ? Math.min(st.amp * 0.22, 0.14) * lamR : 0; // keeps neighbouring particles from crossing
    // speaker
    var sp = med.v ? Al * Math.sin(th(0, st.t)) * pxm : 0;
    g.fillStyle = '#31475a'; g.fillRect(6, cy - rh * 4.4, 14, rh * 8.8);
    g.fillStyle = '#9fb7c6'; g.beginPath(); g.moveTo(20, cy - rh * 1.2); g.lineTo(38 + sp, cy - rh * 4); g.lineTo(38 + sp, cy + rh * 4); g.lineTo(20, cy + rh * 1.2); g.closePath(); g.fill();
    txt('مكبّر', 26, cy + rh * 5.8, 11, '#93b3c7', 'center', 500);
    if (!med.v) {
      txt('فراغ: لا توجد جسيمات تنقل الاهتزاز', cw / 2 + 20, cy - 10, 17, '#ff9a9d', 'center', 700);
      txt('المكبّر يهتزّ لكن لا صوت يصل', cw / 2 + 20, cy + 18, 13, '#93b3c7', 'center', 500);
      for (var k = 0; k < 18; k++) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(pad + k * w / 18, cy - 4, 2, 8); }
      return { lam: 0 };
    }
    // density bar under the particles
    var by = cy + rh * 4.8;
    for (var px = 0; px < w; px += 3) {
      var d = Math.cos(th(px / pxm, st.t)); g.fillStyle = 'rgba(79,209,232,' + (0.08 + Math.max(0, d) * 0.55).toFixed(3) + ')';
      g.fillRect(pad + px, by, 3, 12);
    }
    txt('كثافة الجسيمات', pad + w / 2, by + 26, 11, '#93b3c7', 'center', 500);
    // particles
    g.fillStyle = '#e8f3f9';
    for (var i = 0; i < N; i++) {
      var xe = i / (N - 1) * SOUND_WIN, x = pad + (xe + Al * Math.sin(th(xe, st.t))) * pxm;
      for (var r = -(rows - 1) / 2; r <= (rows - 1) / 2; r++) { g.globalAlpha = 0.9; g.fillRect(x - 1.1, cy + r * rh - 1.1, 2.4, 2.4); }
    }
    g.globalAlpha = 1;
    // one tracked particle
    var ie = Math.round(3 / SOUND_WIN * (N - 1)), xe0 = ie / (N - 1) * SOUND_WIN;
    g.fillStyle = '#ff5a5f'; g.beginPath(); g.arc(pad + (xe0 + Al * Math.sin(th(xe0, st.t))) * pxm, cy, 6, 0, TAU); g.fill();
    // wavelength bracket (clipped to the window)
    var Lw = Math.min(lamR, SOUND_WIN - 1) * pxm, bx = pad + 0.4 * pxm, byy = cy - rh * 4.4 - 6;
    if (lamR <= SOUND_WIN - 0.6) { arrow(bx, byy, bx + Lw, byy, '#f5b94a', 2); txt('λ', bx + Lw / 2, byy - 11, 15, '#f5b94a', 'center', 700); }
    else txt('λ أطول من الشاشة', pad + w / 2, byy - 6, 12, '#f5b94a', 'center', 600);
    txt('الحركة مبطّأة ليراها العين', cw / 2, 14, 11, '#93b3c7', 'center', 500);
    return { lam: lamR };
  }

  /* ================================================================== STEPS UI */
  var stepsEl = $('#steps');
  STAGES.forEach(function (s, i) {
    var b = document.createElement('button'); b.type = 'button';
    b.innerHTML = '<b>' + (i + 1) + '</b>' + s.name; b.addEventListener('click', function () { goStage(i, true); });
    stepsEl.appendChild(b);
  });
  function refreshSteps() {
    Array.prototype.forEach.call(stepsEl.children, function (b, i) {
      if (i === st.stage) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.classList.toggle('done', !!st.visited[i] && i !== st.stage);
    });
  }

  /* ---------------------------------------------------------- controls build */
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
  function seg(label, opts, cur, onPick) {
    var d = document.createElement('div'); d.className = 'ctl'; d.innerHTML = '<label><span>' + label + '</span></label><div class="seg"></div>';
    var box = d.querySelector('.seg');
    opts.forEach(function (o) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = o[1]; b.setAttribute('aria-pressed', o[0] === cur ? 'true' : 'false');
      b.addEventListener('click', function () { Array.prototype.forEach.call(box.children, function (x) { x.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', 'true'); onPick(o[0]); sfxTick(); });
      box.appendChild(b);
    });
    ctlEl.appendChild(d);
  }
  function chips(list) {
    roEl.innerHTML = list.map(function (c) { return '<div class="chip' + (c.hot ? ' hot' : '') + '"><small>' + c.label + '</small><span id="' + c.id + '">—</span></div>'; }).join('');
  }
  function setRO(id, html) { var e = document.getElementById(id); if (e) e.innerHTML = html; }

  function buildControls() {
    ctlEl.innerHTML = '';
    var onA = function (v) { st.A = v; applyStageAudio(); };
    var onF = function (v) { st.f = v; applyStageAudio(); };
    var onV = function (v) { st.v = v; };
    if (st.stage === 0) {
      chips([{ id: 'r1', label: 'المسافة التي قطعتها الموجة', hot: true }, { id: 'r2', label: 'المسافة التي قطعها الفلين نحو الشاطئ', hot: true }, { id: 'r3', label: 'ارتفاع الفلين الآن' }, { id: 'r4', label: 'القارب' }]);
      slider('sA', 'السعة', 0.1, 0.6, 0.05, st.A, 'm', onA);
      slider('sF', 'التردد', 0.3, 1.5, 0.05, st.f, 'Hz', onF);
    } else if (st.stage === 1) {
      chips([{ id: 'r1', label: 'التردد f' }, { id: 'r2', label: 'الزمن الدوري T = 1 / f' }, { id: 'r3', label: 'الطول الموجي λ = v / f', hot: true }, { id: 'r4', label: 'λ × f = v؟', hot: true }]);
      slider('sA', 'السعة A', 0.1, 0.6, 0.05, st.A, 'm', onA);
      slider('sF', 'التردد f', 0.3, 2, 0.05, st.f, 'Hz', onF);
      slider('sV', 'سرعة الموجة v (تتحدد بالوسط)', 1, 3, 0.1, st.v, 'm/s', onV);
    } else if (st.stage === 2) {
      chips([{ id: 'r1', label: 'الطول الموجي λ' }, { id: 'r2', label: 'التردد f' }]);
      slider('sA', 'السعة', 0.1, 0.6, 0.05, st.A, 'm', onA);
      slider('sF', 'التردد', 0.3, 1.5, 0.05, st.f, 'Hz', onF);
    } else if (st.stage === 3) {
      chips([{ id: 'r1', label: 'السرعة v في هذا الوسط' }, { id: 'r2', label: 'التردد f' }, { id: 'r3', label: 'الزمن الدوري T' }, { id: 'r4', label: 'الطول الموجي λ = v / f', hot: true }]);
      seg('الوسط', [['air', 'هواء'], ['water', 'ماء'], ['vacuum', 'فراغ']], st.medium, function (m) { st.medium = m; applyTone(); });
      slider('sH', 'التردد (حِدّة الصوت)', 100, 800, 10, st.fHz, 'Hz', function (v) { st.fHz = v; applyTone(); });
      slider('sM', 'السعة (علوّ الصوت)', 0.1, 1, 0.05, st.amp, '', function (v) { st.amp = v; applyTone(); });
      var d = document.createElement('div'); d.className = 'ctl';
      d.innerHTML = '<button class="big" id="toneBtn" type="button" aria-pressed="' + st.toneOn + '">' + (st.toneOn ? 'أوقف الصوت' : 'شغّل الصوت') + '</button>';
      ctlEl.appendChild(d);
      d.querySelector('button').addEventListener('click', function (e) {
        ensureAudio(); st.toneOn = !st.toneOn; e.target.setAttribute('aria-pressed', st.toneOn); e.target.textContent = st.toneOn ? 'أوقف الصوت' : 'شغّل الصوت'; applyTone();
      });
    } else roEl.innerHTML = '';
  }

  /* ================================================================= QUIZ */
  var $q = $('#quiz');
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function num(x) { return fmt(x, 3); }
  function mkOptions(correct, pool) {
    var set = {}, out = [];
    set[num(correct)] = 1; out.push(correct);
    pool.forEach(function (x) { if (isFinite(x) && x > 0 && !set[num(x)] && out.length < 4) { set[num(x)] = 1; out.push(x); } });
    var m = 2; while (out.length < 4) { var x = correct * m; if (!set[num(x)]) { set[num(x)] = 1; out.push(x); } m += 1; }
    return out;
  }
  function makeQuiz() {
    var qs = [];
    // 1: v = lambda x f
    var f1 = pick([2, 4, 5, 10, 20]), l1 = pick([0.5, 0.2, 1, 0.25, 2]), v1 = l1 * f1;
    var o1 = mkOptions(v1, [f1 / l1, f1 + l1, l1 / f1, 2 * v1]);
    qs.push({ q: 'موجة تردّدها ' + ltr(f1 + ' Hz') + ' وطولها الموجي ' + ltr(fmt(l1) + ' m') + '. ما سرعتها؟', opts: o1.map(function (x) { return ltr(num(x) + ' m/s'); }), ans: 0,
      why: 'سرعة الموجة = الطول الموجي × التردد = ' + ltr(fmt(l1) + ' × ' + f1 + ' = ' + num(v1) + ' m/s') + '.', vals: o1 });
    // 2: lambda = v / f
    var f2 = pick([170, 340, 680]), L2 = 340 / f2;
    var o2 = mkOptions(L2, [2 * L2, L2 / 2, 10 * L2, 340 * f2]);
    qs.push({ q: 'موجة صوتية في الهواء سرعتها ' + ltr('340 m/s') + ' وتردّدها ' + ltr(f2 + ' Hz') + '. ما طولها الموجي؟', opts: o2.map(function (x) { return ltr(num(x) + ' m'); }), ans: 0,
      why: 'الطول الموجي = السرعة ÷ التردد = ' + ltr('340 ÷ ' + f2 + ' = ' + num(L2) + ' m') + '.', vals: o2 });
    // 3: T = 1 / f
    var f3 = pick([0.5, 2, 4, 5, 10]), T3 = 1 / f3;
    var o3 = mkOptions(T3, [f3, 2 * T3, T3 / 2, f3 * f3]);
    qs.push({ q: 'تهتزّ نقطة من الحبل ' + ltr(fmt(f3) + ' Hz') + '، أي ' + fmt(f3) + ' اهتزازة في الثانية. ما زمنها الدوري؟', opts: o3.map(function (x) { return ltr(num(x) + ' s'); }), ans: 0,
      why: 'الزمن الدوري هو مقلوب التردد: ' + ltr('1 ÷ ' + fmt(f3) + ' = ' + num(T3) + ' s') + '.', vals: o3 });
    // 4: cork
    qs.push({ q: 'تمرّ موجة على سطح الماء فوق فلينة تطفو عليه. ماذا يحدث للفلينة؟',
      txt: ['تهتزّ حول موضعها ولا تنتقل مع الموجة', 'تنتقل مع الموجة إلى الشاطئ', 'تتحرك أفقيًا بسرعة الموجة', 'تتوقف عن الحركة'],
      why: 'الموجة تنقل الطاقة ولا تنقل المادة، فتهتزّ الفلينة حول موضع اتزانها.' });
    // 5: sound
    qs.push({ q: 'ما نوع موجات الصوت؟ وهل تنتشر في الفراغ؟',
      txt: ['طولية، وتحتاج إلى وسط مادي', 'مستعرضة، ولا تحتاج إلى وسط', 'طولية، وتنتشر في الفراغ', 'مستعرضة، وتنتشر في الفراغ'],
      why: 'الصوت موجة طولية تحتاج إلى وسط مادي (غاز أو سائل أو صلب) تنتشر فيه، ولا تنتقل في الفراغ.' });
    // 6: doubling frequency
    qs.push({ q: 'إذا تضاعف تردد موجة تنتشر في الوسط نفسه (أي بالسرعة نفسها)، فماذا يحدث لطولها الموجي؟',
      txt: ['يقلّ إلى النصف', 'يتضاعف', 'لا يتغير', 'يصبح أربعة أمثاله'],
      why: 'الطول الموجي = السرعة ÷ التردد. السرعة ثابتة في الوسط نفسه، فإذا تضاعف التردد قلّ الطول الموجي إلى النصف.' });
    qs.forEach(function (q) {
      if (q.vals) { q.ans = 0; }
      var idx = (q.vals ? q.opts : q.txt).map(function (_, i) { return i; });
      shuffle(idx);
      var arr = q.vals ? q.opts : q.txt, ordered = idx.map(function (i) { return arr[i]; });
      q.shown = ordered; q.correct = idx.indexOf(0);
    });
    return { qs: qs, i: 0, score: 0, answered: false };
  }
  function renderQuiz() {
    var Q = st.quiz, q = Q.qs[Q.i];
    if (Q.i >= Q.qs.length) {
      var s = Q.score, n = Q.qs.length;
      $q.innerHTML = '<div class="qn">النتيجة النهائية</div><div class="score">' + ltr(s + ' / ' + n) + '</div><div class="qt">' +
        (s === n ? 'ممتاز! أجبت عن كل الأسئلة إجابة صحيحة.' : s >= 4 ? 'جيد جدًا. راجع الأسئلة التي أخطأت فيها وجرّب مرة أخرى.' : 'ارجع إلى المراحل السابقة وحرّك الأشرطة، ثم أعد المحاولة.') +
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
    if (st.stage === 3 && i !== 3) { st.toneOn = false; }
    st.stage = i; st.visited[i] = true; st.t0 = st.t; ev.cork = ev.boat = false; st.trace = true;
    var quiz = i === 4;
    $('#labView').hidden = quiz; $q.hidden = !quiz;
    $('#relaunch').hidden = i !== 0;
    if (quiz) { st.quiz = makeQuiz(); renderQuiz(); stopVoice(); }
    else { buildControls(); resize(); }
    $('#sayTitle').textContent = STAGES[i].title; $('#sayText').textContent = STAGES[i].say;
    $('#prev').disabled = i === 0; $('#prev').style.opacity = i === 0 ? '.4' : '1';
    $('#next').textContent = i === STAGES.length - 1 ? 'من البداية' : 'التالي';
    refreshSteps(); applyStageAudio(); if (st.started) sfxTick();
    if (speakIt && quiz) speak(STAGES[i].say); else if (speakIt) speak(STAGES[i].say);
    if (st.started) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ================================================================== LOOP */
  var last = 0;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
    if (st.playing && st.started) st.t += dt;
    if (!$('#labView').hidden && cw > 0) {
      var o;
      if (st.stage === 0) {
        o = drawTank();
        setRO('r1', ltr(fmt(Math.min(o.front, W_M), 1) + ' m'));
        setRO('r2', ltr('0.0 m'));
        setRO('r3', ltr(fmt(o.corkY, 2) + ' m'));
        setRO('r4', o.boatMoving ? 'يهتزّ: وصلته الطاقة' : 'ساكن: لم تصله الموجة');
      } else if (st.stage === 1) {
        drawProps();
        var L = lam();
        setRO('r1', ltr(fmt(st.f) + ' Hz')); setRO('r2', ltr(fmt(1 / st.f) + ' s')); setRO('r3', ltr(fmt(L) + ' m'));
        setRO('r4', ltr(fmt(L) + ' × ' + fmt(st.f) + ' = ' + fmt(L * st.f) + ' m/s'));
      } else if (st.stage === 2) {
        drawTypes(); setRO('r1', ltr(fmt(lam()) + ' m')); setRO('r2', ltr(fmt(st.f) + ' Hz'));
      } else if (st.stage === 3) {
        o = drawSound(); var mi = mediumInfo();
        setRO('r1', mi.v ? ltr(mi.v + ' m/s') : 'لا يوجد'); setRO('r2', ltr(st.fHz + ' Hz'));
        setRO('r3', ltr(fmt(1000 / st.fHz, 2) + ' ms')); setRO('r4', mi.v ? ltr(fmt(mi.v / st.fHz, 2) + ' m') : '—');
      }
    }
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
  $('#relaunch').onclick = function () { st.t0 = st.t; ev.cork = ev.boat = false; sfxTick(); };
  $('#replay').onclick = function () { ensureAudio(); speak(STAGES[st.stage].say); };
  $('#prev').onclick = function () { goStage(st.stage - 1, true); };
  $('#next').onclick = function () { goStage(st.stage === STAGES.length - 1 ? 0 : st.stage + 1, true); };
  $('#go').onclick = function () {
    ensureAudio(); st.started = true; $('#start').hidden = true; pickVoice();
    st.t0 = st.t; ev.cork = ev.boat = false;
    speak(WELCOME + STAGES[0].say); blip(523.25, 0.4, 'sine', 0.12); blip(783.99, 0.5, 'sine', 0.1, 0.12);
  };
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (A.ctx) A.ctx.suspend(); stopVoice(); } else if (A.ctx && st.started) A.ctx.resume();
  });
  // a lesson link may ask for a stage: ?s=2
  var qs = /[?&]s=(\d)/.exec(location.search); if (qs) st.stage = Math.min(4, +qs[1]);

  goStage(st.stage, false); resize(); requestAnimationFrame(frame);
  // test hook (read-only helpers used by the headless render check)
  window.__waves = { st: st, goStage: goStage, resize: resize, A: A };
})();
