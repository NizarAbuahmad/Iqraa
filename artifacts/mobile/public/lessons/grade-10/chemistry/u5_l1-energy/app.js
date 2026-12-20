/* مختبر طاقة التفاعلات — Grade 10 Chemistry, Unit 5, Lesson 1 (u5_l1).
   Plain canvas + WebAudio, no libraries. Digits are shown Western (0-9) inside LTR spans.
   What comes from the NCCD book: which reactions warm or cool the solution (student book S2,
   pp.47-48) and the molar energies of water's changes of state (p.51: +6.01 / +40.7 kJ,
   and -6.01 / -40.7 kJ for the reverse). The temperatures drawn in stage 1 and the size of the
   dH bar in stage 2 are ILLUSTRATIVE, and the screen says so. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var $ = function (s) { return document.querySelector(s); };
  var MINUS = '\u2212';
  var T0 = 25;                      // starting temperature, deg C (illustrative)

  /* ------------------------------------------------------------- data */
  var RX = [
    { id: 'nh4cl', name: 'ذوبان كلوريد الأمونيوم', exo: false, tf: 17, liquid: '#5aa9d6', note: 'ذاب كلوريد الأمونيوم في الماء المقطّر وانخفضت درجة حرارة المحلول.' },
    { id: 'mg', name: 'المغنيسيوم مع HCl', exo: true, tf: 39, liquid: '#7fcfc0', note: 'تفاعل شريط المغنيسيوم مع حمض HCl فتصاعدت فقاعات وارتفعت درجة الحرارة.' },
    { id: 'neut', name: 'HCl مع NaOH', exo: true, tf: 34, liquid: '#9ad0e8', note: 'تعادل حمض HCl مع محلول NaOH فارتفعت درجة حرارة المحلول.' },
    { id: 'nahco3', name: 'NaHCO3 مع HCl', exo: false, tf: 19, liquid: '#a8cfe0', note: 'تفاعل هيدروجين كربونات الصوديوم مع HCl فانخفضت درجة حرارة المحلول.' }
  ];
  var TR = [
    { id: 'fus', name: 'الانصهار', from: 0, to: 1, dh: 6.01 },
    { id: 'evp', name: 'التبخّر', from: 1, to: 2, dh: 40.7 },
    { id: 'frz', name: 'التجمّد', from: 1, to: 0, dh: -6.01 },
    { id: 'cnd', name: 'التكثّف', from: 2, to: 1, dh: -40.7 }
  ];
  var LV = [['الجليد', 'H2O(s)'], ['الماء السائل', 'H2O(l)'], ['بخار الماء', 'H2O(g)']];

  /* ---------------------------------------------------------------- state */
  var st = {
    stage: 0, t: 0, playing: true, started: false,
    rx: 1, mixed: false, mixT: 0, temp: T0,
    exo: true, mag: 60,
    tr: 0, n: 1, trT0: 0,
    music: true, sfx: true, voice: true,
    visited: {}, quiz: null
  };

  /* ---------------------------------------------------------------- text */
  var STAGES = [
    { name: 'جرّب بنفسك', title: 'ماذا يحدث لدرجة الحرارة؟',
      say: 'اختر تجربة ثم اضغط «اخلط». راقب الميزان الحراري. في بعض التجارب ترتفع درجة حرارة المحلول، وفي بعضها تنخفض. الارتفاع يعني أن التفاعل أطلق طاقة إلى المحيط، والانخفاض يعني أنه امتصّ طاقة من المحيط. جرّب التجارب الأربع كلها. الأرقام على الميزان توضيحية، أما اتجاه التغيّر فهو كما في الكتاب.' },
    { name: 'طارد وماصّ', title: 'التفاعل الطارد والتفاعل الماصّ للطاقة',
      say: 'لكل مادة محتوى حراري نرمز له بالحرف H. التغير في المحتوى الحراري يساوي محتوى النواتج ناقص محتوى المتفاعلات. في التفاعل الطارد تكون طاقة النواتج أقل، فتنطلق الطاقة إلى المحيط وتكون إشارة دلتا إتش سالبة. وفي التفاعل الماصّ تكون طاقة النواتج أكبر، فتُمتص الطاقة من المحيط وتكون الإشارة موجبة. بدّل بين النوعين وغيّر مقدار الطاقة.' },
    { name: 'طاقة تغيّر حالة الماء', title: 'الطاقة المرافقة لتغيّر حالة الماء',
      say: 'تغيّر حالة المادة الفيزيائي يرافقه أيضًا امتصاص للطاقة أو انبعاث لها. انصهار مول واحد من الجليد يمتص ستة فاصلة صفر واحد كيلوجول، وتبخّر مول واحد من الماء يمتص أربعين فاصلة سبعة كيلوجول. وعند العكس، التجمّد والتكثّف، تنطلق الطاقة نفسها وتكون الإشارة سالبة. اختر التغيّر، وغيّر عدد المولات، واحسب الطاقة الكلية.' },
    { name: 'اختبر نفسك', title: 'اختبر نفسك',
      say: 'حان وقت الاختبار. ستة أسئلة قصيرة. اختر الإجابة الصحيحة، وستسمع النتيجة فورًا.' }
  ];
  var WELCOME = 'مرحبًا بك في مختبر طاقة التفاعلات. سنكتشف معًا متى يطلق التفاعل الكيميائي طاقة، ومتى يمتصها. ';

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

    // fizz: bright noise whose loudness follows the bubbling
    var n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200;
    A.fizz = c.createGain(); A.fizz.gain.value = 0;
    src.connect(hp); hp.connect(A.fizz); A.fizz.connect(A.sfxBus); src.start();

    // thermal tone: pitch follows the thermometer
    A.th = c.createOscillator(); A.th.type = 'triangle'; A.th.frequency.value = 300;
    A.thGain = c.createGain(); A.thGain.gain.value = 0;
    A.th.connect(A.thGain); A.thGain.connect(A.sfxBus); A.th.start();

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
  function sfxHeat(exo) { if (exo) sweep(300, 900, 0.9, 0.12); else sweep(800, 220, 0.9, 0.12); }

  // continuous sounds that follow the scene; called every frame
  function liveAudio(p) {
    if (!A.ctx) return;
    var now = A.ctx.currentTime;
    var on = st.stage === 0 && st.mixed && st.sfx;
    var bubbly = RX[st.rx].id === 'mg' || RX[st.rx].id === 'nahco3';
    A.fizz.gain.setTargetAtTime(on && bubbly ? 0.05 + 0.07 * (1 - p) : 0, now, 0.15);
    A.th.frequency.setTargetAtTime(180 + (st.temp - 10) * 16, now, 0.1);
    A.thGain.gain.setTargetAtTime(on ? 0.012 + 0.035 * (1 - p) : 0, now, 0.2);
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

  // seeded bits for the beaker
  var seed = []; (function () { for (var i = 0; i < 40; i++) seed.push([Math.random(), Math.random(), Math.random()]); })();

  /* ---------------------------------------------------------- stage 0: beaker */
  function progress() { return 1 - Math.exp(-st.mixT / 3.5); }
  function drawBeaker() {
    clear();
    var r = RX[st.rx], p = st.mixed ? progress() : 0;
    st.temp = T0 + (r.tf - T0) * p;
    var small = cw < 520;
    var bw = Math.min(cw * (small ? 0.5 : 0.36), 240), bh = Math.min(ch * 0.62, 240);
    var bx = cw * (small ? 0.34 : 0.36) - bw / 2, by = ch * 0.2;
    var lvl = by + bh * 0.32;

    // glow around the beaker: warm when it gives out energy, cold when it takes it in
    if (st.mixed) {
      var gl = g.createRadialGradient(bx + bw / 2, by + bh * 0.6, 10, bx + bw / 2, by + bh * 0.6, bw * 1.1);
      var col = r.exo ? '255,138,61' : '92,200,255';
      gl.addColorStop(0, 'rgba(' + col + ',' + (0.38 * p) + ')'); gl.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = gl; g.fillRect(0, 0, cw, ch);
    }
    // liquid
    g.save();
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by + bh - 14); g.quadraticCurveTo(bx, by + bh, bx + 14, by + bh);
    g.lineTo(bx + bw - 14, by + bh); g.quadraticCurveTo(bx + bw, by + bh, bx + bw, by + bh - 14); g.lineTo(bx + bw, by); g.closePath();
    g.clip();
    g.fillStyle = r.liquid; g.globalAlpha = 0.55; g.fillRect(bx, lvl, bw, bh); g.globalAlpha = 1;
    // contents
    var i, s, x, y;
    if (r.id === 'nh4cl') {            // crystals dissolve
      var left = 1 - ease(p * 1.1);
      for (i = 0; i < 14; i++) {
        s = seed[i]; x = bx + 14 + s[0] * (bw - 28); y = by + bh - 12 - s[1] * 16;
        g.fillStyle = 'rgba(255,255,255,' + (0.9 * left) + ')'; var sz = 3 + 5 * left * s[2]; g.fillRect(x, y, sz, sz);
      }
    } else if (r.id === 'mg') {        // magnesium strip shrinks, bubbles
      g.fillStyle = '#b9c2c9'; var sh = (bh * 0.45) * (1 - 0.8 * ease(p)); g.fillRect(bx + bw * 0.5 - 4, by + bh - 10 - sh, 8, sh);
    }
    if (st.mixed && (r.id === 'mg' || r.id === 'nahco3')) {
      var act = 1 - 0.85 * p;
      for (i = 0; i < 26; i++) {
        s = seed[i]; var ph = (st.t * (0.35 + 0.5 * s[2]) * (0.4 + act) + s[1]) % 1;
        x = bx + 12 + s[0] * (bw - 24) + Math.sin(st.t * 3 + i) * 3; y = by + bh - 8 - ph * (by + bh - lvl);
        g.strokeStyle = 'rgba(255,255,255,' + (0.7 * act) + ')'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(x, y, 2 + 3 * s[2], 0, TAU); g.stroke();
      }
    }
    if (r.id === 'nahco3' && !st.mixed) {
      for (i = 0; i < 12; i++) { s = seed[i]; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(bx + 14 + s[0] * (bw - 28), by + bh - 10 - s[1] * 8, 5, 4); }
    }
    if (r.id === 'neut' && st.mixed) {   // ions mixing
      for (i = 0; i < 22; i++) {
        s = seed[i]; x = bx + 12 + (s[0] + 0.05 * Math.sin(st.t * 2 + i)) * (bw - 24); y = lvl + 10 + ((s[1] + 0.04 * Math.cos(st.t * 2.3 + i)) * (by + bh - lvl - 20));
        g.fillStyle = i % 2 ? 'rgba(255,255,255,.6)' : 'rgba(255,200,120,.7)'; g.beginPath(); g.arc(x, y, 2.5, 0, TAU); g.fill();
      }
    }
    g.restore();
    // glass
    g.strokeStyle = 'rgba(200,230,245,.75)'; g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(bx - 6, by - 4); g.lineTo(bx, by); g.lineTo(bx, by + bh - 14); g.quadraticCurveTo(bx, by + bh, bx + 14, by + bh);
    g.lineTo(bx + bw - 14, by + bh); g.quadraticCurveTo(bx + bw, by + bh, bx + bw, by + bh - 14); g.lineTo(bx + bw, by); g.lineTo(bx + bw + 6, by - 4); g.stroke();
    txt(r.name, bx + bw / 2, by + bh + 26, small ? 13 : 15, '#e8f3f9', 'center', true);

    // heat arrows
    if (st.mixed && p > 0.05) {
      var a = 0.35 + 0.65 * Math.sin(st.t * 3) * 0.5 + 0.3;
      for (i = 0; i < 3; i++) {
        var yy = by + bh * (0.25 + 0.25 * i), off = ((st.t * 40 + i * 14) % 40);
        g.globalAlpha = clamp(a * p * 1.4, 0, 1);
        if (r.exo) {
          arrow(bx - 6 - off * 0.2, yy, bx - 46 - off * 0.2, yy, HOT, 3);
          arrow(bx + bw + 6 + off * 0.2, yy, bx + bw + 46 + off * 0.2, yy, HOT, 3);
        } else {
          arrow(bx - 46 + off * 0.2, yy, bx - 6 + off * 0.2, yy, COLD, 3);
          arrow(bx + bw + 46 - off * 0.2, yy, bx + bw + 6 - off * 0.2, yy, COLD, 3);
        }
        g.globalAlpha = 1;
      }
    }
    if (!st.mixed) txt('اضغط «اخلط»', bx + bw / 2, by - 18, 15, '#f5b94a', 'center');

    // thermometer
    var tx = cw * (small ? 0.84 : 0.8), ty = ch * 0.1, th = ch * 0.68, tr = 15;
    g.fillStyle = 'rgba(255,255,255,.1)'; g.strokeStyle = 'rgba(200,230,245,.7)'; g.lineWidth = 2;
    g.beginPath(); g.rect(tx - 7, ty, 14, th); g.fill(); g.stroke();
    g.beginPath(); g.arc(tx, ty + th + tr - 4, tr, 0, TAU); g.fill(); g.stroke();
    var hgt = clamp((st.temp - 10) / 35, 0, 1) * th;
    var mc = !st.mixed ? '#e24b4b' : r.exo ? HOT : COLD;
    g.fillStyle = mc; g.fillRect(tx - 4, ty + th - hgt, 8, hgt + 4);
    g.beginPath(); g.arc(tx, ty + th + tr - 4, tr - 3, 0, TAU); g.fill();
    for (var tk = 10; tk <= 45; tk += 5) {
      var yy2 = ty + th - ((tk - 10) / 35) * th;
      g.strokeStyle = 'rgba(200,230,245,.6)'; g.lineWidth = tk % 10 === 0 ? 2 : 1;
      g.beginPath(); g.moveTo(tx + 7, yy2); g.lineTo(tx + (tk % 10 === 0 ? 17 : 12), yy2); g.stroke();
      if (tk % 10 === 0) txt(String(tk), tx + 22, yy2, 11, '#93b3c7', 'left', true, 500);
    }
    txt(fmt(st.temp, 1) + ' \u00B0C', tx, ty + th + tr * 2 + 12, small ? 14 : 16, mc, 'center', true, 700);
    txt('أرقام توضيحية', tx, ty - 10, 11, '#93b3c7', 'center', false, 500);
    return { temp: st.temp, p: p };
  }

  /* --------------------------------------------------- stage 1: energy diagram */
  function drawDiagram() {
    clear();
    var exo = st.exo, d = (st.mag / 100) * ch * 0.26 + ch * 0.05, mid = ch * 0.5;
    var yR = exo ? mid - d : mid + d, yP = exo ? mid + d : mid - d;
    var ax = cw * 0.1;
    arrow(ax, ch * 0.9, ax, ch * 0.08, '#93b3c7', 2);
    txt('H', ax - 14, ch * 0.1, 15, '#93b3c7', 'center', true, 700);
    txt('المحتوى الحراري', ax + 8, ch * 0.06, 12, '#93b3c7', 'left', false, 500);

    var x1 = cw * 0.2, x2 = cw * 0.44, x3 = cw * 0.58, x4 = cw * 0.8;
    g.lineWidth = 5; g.lineCap = 'round';
    g.strokeStyle = '#f5b94a'; g.beginPath(); g.moveTo(x1, yR); g.lineTo(x2, yR); g.stroke();
    g.strokeStyle = '#6ee7a0'; g.beginPath(); g.moveTo(x3, yP); g.lineTo(x4, yP); g.stroke();
    txt('المتفاعلات', (x1 + x2) / 2, yR + (exo ? -18 : 20), 14, '#f5b94a', 'center');
    txt('النواتج', (x3 + x4) / 2, yP + (exo ? 20 : -18), 14, '#6ee7a0', 'center');

    // path with a moving ball
    g.strokeStyle = 'rgba(200,230,245,.35)'; g.lineWidth = 2; g.setLineDash([6, 6]);
    g.beginPath(); g.moveTo(x2, yR); g.bezierCurveTo(x2 + (x3 - x2) * 0.5, yR, x2 + (x3 - x2) * 0.5, yP, x3, yP); g.stroke(); g.setLineDash([]);
    var k = ((st.t * 0.35) % 1.6), pk = ease(clamp((k - 0.3) / 1, 0, 1));
    var bxp, byp;
    if (k < 0.3) { bxp = lerp(x1, x2, k / 0.3); byp = yR; }
    else if (k < 1.3) { var u = pk; bxp = lerp(x2, x3, u); byp = lerp(yR, yP, u); }
    else { bxp = lerp(x3, x4, (k - 1.3) / 0.3); byp = yP; }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(bxp, byp, 7, 0, TAU); g.fill();

    // heat flow while the ball changes level
    if (k >= 0.3 && k < 1.3) {
      var ax2 = (x2 + x3) / 2, ay = (yR + yP) / 2;
      g.globalAlpha = Math.sin(pk * Math.PI);
      if (exo) arrow(ax2 + 10, ay, ax2 + 70, ay - 4, HOT, 4); else arrow(ax2 + 70, ay, ax2 + 12, ay - 4, COLD, 4);
      g.globalAlpha = 1;
    }
    txt(exo ? 'تنطلق طاقة إلى المحيط' : 'تُمتَصّ طاقة من المحيط', (x2 + x3) / 2 + 40, (yR + yP) / 2 - 24, 13, exo ? HOT : COLD, 'center');

    // dH bracket
    var bx2 = cw * 0.88, dh = (exo ? -1 : 1) * st.mag;
    arrow(bx2, yR, bx2, yP, exo ? HOT : COLD, 3);
    txt('\u0394H = ' + signed(dh, 0) + ' kJ', bx2 - 6, (yR + yP) / 2, cw < 520 ? 12 : 15, exo ? HOT : COLD, 'right', true, 700);
    txt('قيمة توضيحية', cw * 0.5, ch * 0.95, 11, '#93b3c7', 'center', false, 500);
    return { dh: dh };
  }

  /* -------------------------------------------------------- stage 2: water */
  var PT = []; (function () { for (var i = 0; i < 30; i++) PT.push({ r: Math.random(), q: Math.random(), a: Math.random() * TAU, s: 0.6 + Math.random() }); })();
  function stateLayout(lv, i, bw, bh) {
    // home position of particle i inside a box bw x bh for state lv
    var cols = 6, row = Math.floor(i / cols), col = i % cols;
    if (lv === 0) return [bw * 0.12 + col * (bw * 0.76 / (cols - 1)), bh * 0.95 - row * (bh * 0.12) - 8];
    if (lv === 1) return [bw * (0.08 + 0.84 * ((col + (row % 2) * 0.5) / cols) % 0.84), bh * 0.95 - row * (bh * 0.13) - 8 + (PT[i].q - 0.5) * 6];
    return [bw * (0.08 + PT[i].r * 0.84), bh * (0.08 + PT[i].q * 0.84)];
  }
  function drawWater() {
    clear();
    var tr = TR[st.tr], small = cw < 520;
    var ys = [ch * 0.78, ch * 0.5, ch * 0.22];
    var lx1 = cw * 0.07, lx2 = cw * (small ? 0.46 : 0.38);
    var i;
    for (i = 0; i < 3; i++) {
      g.strokeStyle = '#93b3c7'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(lx1, ys[i]); g.lineTo(lx2, ys[i]); g.stroke();
      txt(LV[i][0], (lx1 + lx2) / 2, ys[i] + 17, small ? 11 : 13, '#e8f3f9', 'center');
      txt(LV[i][1], (lx1 + lx2) / 2, ys[i] - 14, 12, '#93b3c7', 'center', true, 500);
    }
    // the moving step
    var cyc = (st.t - st.trT0) % 3.2, u = ease((cyc - 0.5) / 1.6);
    var xm = lx2 + (small ? 12 : 26);
    var yy = lerp(ys[tr.from], ys[tr.to], u);
    var absorb = tr.dh > 0, colr = absorb ? COLD : HOT;
    arrow(xm, ys[tr.from], xm, ys[tr.to], colr, 3);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(lx2 - 20, yy, 7, 0, TAU); g.fill();
    txt('\u0394H = ' + signed(tr.dh, 2) + ' kJ/mol', xm + 8, (ys[tr.from] + ys[tr.to]) / 2, small ? 11 : 14, colr, 'left', true, 700);

    // particle panel
    var pw = Math.min(cw * (small ? 0.4 : 0.3), 190), ph = Math.min(ch * 0.62, 190);
    var px = cw - pw - cw * 0.05, py = ch * 0.2;
    g.strokeStyle = 'rgba(200,230,245,.55)'; g.lineWidth = 2; g.strokeRect(px, py, pw, ph);
    var la = tr.from, lb = tr.to;
    for (i = 0; i < PT.length; i++) {
      var a = stateLayout(la, i, pw, ph), b = stateLayout(lb, i, pw, ph);
      var amp = lerp(la === 0 ? 1.5 : la === 1 ? 4 : 9, lb === 0 ? 1.5 : lb === 1 ? 4 : 9, u);
      var jx = Math.sin(st.t * 6 * PT[i].s + i * 3) * amp, jy = Math.cos(st.t * 5 * PT[i].s + i * 2) * amp;
      var x = clamp(lerp(a[0], b[0], u) + jx, 6, pw - 6), y = clamp(lerp(a[1], b[1], u) + jy, 6, ph - 6);
      g.fillStyle = '#4fd1e8'; g.beginPath(); g.arc(px + x, py + y, 5, 0, TAU); g.fill();
    }
    txt(tr.name, px + pw / 2, py - 16, 15, colr, 'center');
    txt(absorb ? 'تمتصّ طاقة' : 'تُطلق طاقة', px + pw / 2, py + ph + 18, 13, colr, 'center');
    return { tr: tr };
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

  function resetMix() { st.mixed = false; st.mixT = 0; st.temp = T0; var b = document.getElementById('mixBtn'); if (b) { b.setAttribute('aria-pressed', 'false'); b.textContent = 'اخلط'; } }
  function doMix() {
    ensureAudio();
    if (st.mixed) { resetMix(); sfxTick(); return; }
    st.mixed = true; st.mixT = 0;
    var b = document.getElementById('mixBtn'); if (b) { b.setAttribute('aria-pressed', 'true'); b.textContent = 'أعد التجربة'; }
    sfxHeat(RX[st.rx].exo);
  }

  function buildControls() {
    ctlEl.innerHTML = '';
    if (st.stage === 0) {
      chips([{ id: 'r1', label: 'درجة حرارة المحلول' }, { id: 'r2', label: 'التغير في درجة الحرارة', hot: true }, { id: 'r3', label: 'نوع التفاعل', hot: true }, { id: 'r4', label: 'اتجاه انتقال الطاقة' }]);
      seg('اختر التجربة', RX.map(function (r, i) { return [i, r.name]; }), st.rx, function (i) { st.rx = i; resetMix(); }, true);
      var d = document.createElement('div'); d.className = 'ctl';
      d.innerHTML = '<button class="big" id="mixBtn" type="button" aria-pressed="' + st.mixed + '">' + (st.mixed ? 'أعد التجربة' : 'اخلط') + '</button>';
      ctlEl.appendChild(d); d.querySelector('button').addEventListener('click', doMix);
    } else if (st.stage === 1) {
      chips([{ id: 'r1', label: 'نوع التفاعل', hot: true }, { id: 'r2', label: 'التغير في المحتوى الحراري \u0394H' }, { id: 'r3', label: 'طاقة النواتج مقارنة بالمتفاعلات' }, { id: 'r4', label: 'درجة حرارة المحيط' }]);
      seg('نوع التفاعل', [[true, 'طارد للطاقة'], [false, 'ماصّ للطاقة']], st.exo, function (v) { st.exo = v; sfxHeat(v); });
      slider('sM', 'مقدار الطاقة (توضيحي)', 20, 100, 5, st.mag, 'kJ', function (v) { st.mag = v; });
    } else if (st.stage === 2) {
      chips([{ id: 'r1', label: 'التغيّر' }, { id: 'r2', label: '\u0394H لمول واحد', hot: true }, { id: 'r3', label: 'الطاقة الكلية', hot: true }, { id: 'r4', label: 'الطاقة' }]);
      seg('اختر التغيّر', TR.map(function (t, i) { return [i, t.name]; }), st.tr, function (i) { st.tr = i; st.trT0 = st.t; sfxHeat(TR[i].dh < 0); }, true);
      slider('sN', 'عدد المولات n', 1, 5, 1, st.n, 'mol', function (v) { st.n = v; });
    } else roEl.innerHTML = '';
  }

  /* ================================================================= QUIZ */
  var $q = $('#quiz');
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function makeQuiz() {
    var qs = [], r, n, v, tr, ans;
    // 1: classify a reaction from its temperature change
    r = pick(RX);
    qs.push({ q: 'في تجربة «' + r.name + '» ' + (r.exo ? 'ارتفعت' : 'انخفضت') + ' درجة حرارة المحلول. ما نوع التفاعل؟',
      opts: [r.exo ? 'طارد للطاقة' : 'ماصّ للطاقة', r.exo ? 'ماصّ للطاقة' : 'طارد للطاقة', 'لا يرافقه تغيّر في الطاقة', 'لا يمكن تحديده'],
      why: r.exo ? 'ارتفاع درجة حرارة المحلول يعني أن التفاعل أطلق طاقة إلى المحيط، فهو طارد للطاقة.' : 'انخفاض درجة حرارة المحلول يعني أن التفاعل امتصّ طاقة من المحيط، فهو ماصّ للطاقة.' });
    // 2: sign of dH
    var e2 = Math.random() < 0.5;
    qs.push({ q: 'ما إشارة التغير في المحتوى الحراري \u0394H في التفاعل ' + (e2 ? 'الطارد' : 'الماصّ') + ' للطاقة؟',
      opts: [e2 ? 'سالبة' : 'موجبة', e2 ? 'موجبة' : 'سالبة', 'صفر دائمًا', 'تتغيّر بحسب كمية المادة فقط'],
      why: '\u0394H = محتوى النواتج \u2212 محتوى المتفاعلات. ' + (e2 ? 'في التفاعل الطارد تكون طاقة النواتج أقل فتكون الإشارة سالبة.' : 'في التفاعل الماصّ تكون طاقة النواتج أكبر فتكون الإشارة موجبة.') });
    // 3: energy for n moles
    tr = pick([TR[0], TR[1]]); n = pick([2, 3, 4, 5]); v = tr.dh * n;
    var set3 = {}, o3 = [v]; set3[fmt(v)] = 1;
    [tr.dh, v * 2, (tr.id === 'fus' ? 40.7 : 6.01) * n, v / 2, v + tr.dh].forEach(function (x) { if (!set3[fmt(x)] && o3.length < 4) { set3[fmt(x)] = 1; o3.push(x); } });
    qs.push({ q: 'طاقة ' + (tr.id === 'fus' ? 'انصهار' : 'تبخّر') + ' مول واحد من الماء هي ' + ltr('+' + fmt(tr.dh) + ' kJ') + '. كم كيلوجول تمتصّ ' + ltr(n + ' mol') + '؟',
      opts: o3.map(function (x) { return ltr('+' + fmt(x) + ' kJ'); }),
      why: 'الطاقة الكلية = عدد المولات × طاقة المول الواحد = ' + ltr(n + ' \u00D7 ' + fmt(tr.dh) + ' = ' + fmt(v) + ' kJ') + '.' });
    // 4: freezing / condensation
    var cond = Math.random() < 0.5; ans = cond ? MINUS + '40.7' : MINUS + '6.01';
    var all = [MINUS + '40.7', MINUS + '6.01', '+40.7', '+6.01'];
    qs.push({ q: 'ما قيمة \u0394H ل ' + (cond ? 'تكثّف' : 'تجمّد') + ' مول واحد من الماء؟',
      opts: [ans].concat(all.filter(function (x) { return x !== ans; })).map(function (x) { return ltr(x + ' kJ'); }),
      why: (cond ? 'التكثّف عكس التبخّر، فتنطلق الطاقة نفسها (40.7 kJ لكل مول) وتكون الإشارة سالبة.' : 'التجمّد عكس الانصهار، فتنطلق الطاقة نفسها (6.01 kJ لكل مول) وتكون الإشارة سالبة.') });
    // 5: enthalpy level
    qs.push({ q: 'في التفاعل الطارد للطاقة، كيف تكون طاقة النواتج بالنسبة إلى طاقة المتفاعلات؟',
      opts: ['أقل منها', 'أكبر منها', 'مساوية لها دائمًا', 'لا علاقة بينهما'],
      why: 'التفاعل الطارد يطلق الطاقة إلى المحيط، فتنتهي المواد بطاقة أقل مما بدأت به.' });
    // 6: which change releases energy
    qs.push({ q: 'أيّ التغيّرات الآتية تُطلق طاقة؟',
      opts: ['تكثّف بخار الماء', 'تبخّر الماء', 'انصهار الجليد', 'ذوبان كلوريد الأمونيوم في الماء'],
      why: 'تكثّف بخار الماء يطلق طاقة (\u0394H سالب). أما التبخّر والانصهار وذوبان كلوريد الأمونيوم فتمتصّ الطاقة.' });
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
    st.stage = i; st.visited[i] = true; st.trT0 = st.t;
    var quiz = i === STAGES.length - 1;
    $('#labView').hidden = quiz; $q.hidden = !quiz;
    $('#relaunch').hidden = i !== 0;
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
    if (st.playing && st.started) { st.t += dt; if (st.mixed) st.mixT = Math.min(60, st.mixT + dt); }
    var p = st.mixed ? progress() : 0;
    if (!$('#labView').hidden && cw > 0) {
      var o, r;
      if (st.stage === 0) {
        o = drawBeaker(); r = RX[st.rx];
        setRO('r1', ltr(fmt(o.temp, 1) + ' \u00B0C'));
        setRO('r2', st.mixed ? ltr(signed(o.temp - T0, 1) + ' \u00B0C') : '\u2014');
        setRO('r3', st.mixed ? (r.exo ? 'طارد للطاقة' : 'ماصّ للطاقة') : 'اخلط لتعرف');
        setRO('r4', st.mixed ? (r.exo ? 'من المواد إلى المحلول والمحيط' : 'من المحلول والمحيط إلى المواد') : '\u2014');
      } else if (st.stage === 1) {
        o = drawDiagram();
        setRO('r1', st.exo ? 'طارد للطاقة' : 'ماصّ للطاقة');
        setRO('r2', ltr(signed(o.dh, 0) + ' kJ'));
        setRO('r3', st.exo ? 'أقل' : 'أكبر');
        setRO('r4', st.exo ? 'ترتفع' : 'تنخفض');
      } else if (st.stage === 2) {
        o = drawWater(); var tr = o.tr, tot = tr.dh * st.n;
        setRO('r1', tr.name + ' \u00B7 ' + ltr(LV[tr.from][1] + ' \u2192 ' + LV[tr.to][1]));
        setRO('r2', ltr(signed(tr.dh, 2) + ' kJ/mol'));
        setRO('r3', ltr(st.n + ' \u00D7 ' + signed(tr.dh, 2) + ' = ' + signed(tot, 2) + ' kJ'));
        setRO('r4', tr.dh > 0 ? 'تُمتَصّ' : 'تنطلق');
      }
    }
    liveAudio(p);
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
  $('#relaunch').onclick = function () { resetMix(); sfxTick(); };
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
  window.__chem = { st: st, goStage: goStage, resize: resize, A: A, doMix: doMix, RX: RX };
})();
