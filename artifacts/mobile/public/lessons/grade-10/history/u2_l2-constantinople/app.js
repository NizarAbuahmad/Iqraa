/* فتح القسطنطينية — Grade 10 History, Semester 1, Unit 2, Lesson 2 (u2_l2).
   A playable siege: the student is Sultan Mehmed II and makes the decisions the book describes.
   Plain canvas + WebAudio, no libraries, NO voice-over. Digits are Western (0-9) inside LTR spans.
   What comes from the NCCD History book (student book S1, pp.43-48): the conquest in 1453 by Sultan Mehmed II
   (al-Fatih), the 54-day siege against the Byzantine emperor Constantine Palaiologos, Bayezid I's earlier siege,
   the goals of the conquest, the sultan's preparations (a fortress on the Bosphorus, an army and a strong fleet,
   treaties), the fleet getting round the chain, the new name Islambul/Istanbul, and the consequences.
   The map is a SCHEMATIC sketch, and the timing of events inside the 54 days is illustrative; the screen says so. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var $ = function (s) { return document.querySelector(s); };

  /* ---------------------------------------------------------------- state */
  var st = {
    stage: 0, t: 0, playing: true, started: false,
    goals: {}, goalsOk: false,
    prep: {}, prepOk: false, prepT: { fort: 0, fleet: 0, treaty: 0 },
    way: null, aroundT: 0, bumpT: 0, day: 1, fallen: 0, ended: false,
    sorted: {}, sortOk: false,
    music: true, sfx: true, voice: false,
    visited: {}, quiz: null
  };

  /* ---------------------------------------------------------------- text */
  var STAGES = [
    { name: 'لماذا القسطنطينية؟', title: 'أهداف الفتح',
      say: 'أنت السلطان محمد الثاني. تقع القسطنطينية بين أراضي دولتك في آسيا وأراضيها في أوروبا. اختر من القائمة الأهداف التي يذكرها الكتاب لفتحها، ثم اضغط «تحقق». الخريطة تخطيطية وليست دقيقة المقاييس.' },
    { name: 'الاستعداد', title: 'قبل الحصار',
      say: 'لن تفتح مدينة بهذه الأسوار من غير إعداد. اختر الإجراءات التي اتخذها السلطان محمد الفاتح قبل الفتح كما يذكرها الكتاب، وستظهر على الخريطة. احذر: بعض الخيارات ليست من الكتاب.' },
    { name: 'الحصار', title: 'حصار دام 54 يومًا',
      say: 'تحمي المدينة أسوار برية قوية، ويغلق مدخل الخليج سلسلة حديدية. اختر كيف يتصرف الأسطول، ثم حرّك شريط الأيام. يذكر الكتاب أن الحصار دام 54 يومًا، أما تفاصيل ما يجري في كل يوم على الخريطة فتوضيحية.' },
    { name: 'النتائج', title: 'ماذا غيّر الفتح؟',
      say: 'صنّف نتائج الفتح كما يذكرها الكتاب: ما غيّر الدولة العثمانية نفسها، وما غيّر العالم. اضغط الزر المناسب أمام كل نتيجة، ثم «تحقق».' },
    { name: 'اختبر نفسك', title: 'اختبر نفسك',
      say: 'ستة أسئلة قصيرة من درس فتح القسطنطينية. اختر الإجابة الصحيحة.' }
  ];

  var GOALS = [
    { t: 'تأمين حدود الدولة العثمانية وتوسيع نطاق نفوذها', ok: true },
    { t: 'إنهاء التهديد البيزنطي، فالمدينة بوابة تدخل منها الحملات البيزنطية إلى الأراضي العثمانية', ok: true },
    { t: 'موقعها بوابة أوروبا، وضمان استمرار التوسع العثماني في البلقان', ok: true },
    { t: 'جمع الذهب من أهلها وحده', ok: false },
    { t: 'منع التجار من دخول أراضي الدولة', ok: false }
  ];
  var PREP = [
    { id: 'fort', t: 'بناء قلعة الروملي على مضيق البسفور', ok: true },
    { id: 'fleet', t: 'تجهيز الجيش وإعداده وبناء أسطول قوي', ok: true },
    { id: 'treaty', t: 'عقد معاهدات مع بعض الدول لضمان حيادها', ok: true },
    { id: 'x1', t: 'إلغاء الجيش الانكشاري قبل الحصار', ok: false },
    { id: 'x2', t: 'تأجيل الحصار عدة سنوات', ok: false }
  ];
  var RES = [
    { t: 'توحيد الدولة العثمانية في آسيا وأوروبا', g: 0 },
    { t: 'أصبحت القسطنطينية عاصمة الدولة العثمانية', g: 0 },
    { t: 'أصبحت الدولة مركزًا تجاريًا مهمًا', g: 0 },
    { t: 'أصبحت الدولة قوة بحرية، فبنت الأساطيل', g: 0 },
    { t: 'هجرة مفكرين يونانيين بنصوصهم إلى إيطاليا، وبداية عصر النهضة الأوروبية', g: 1 },
    { t: 'نهاية العصور الوسطى وبداية العصور الحديثة', g: 1 },
    { t: 'تغيّر واضح في ملامح الخريطة العالمية', g: 1 },
    { t: 'انطلاق حركة الكشوف الجغرافية في إسبانيا والبرتغال', g: 1 }
  ];

  /* --------------------------------------------------------------- format */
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
    var dl = c.createDelay(1.0); dl.delayTime.value = 0.42;
    var fb = c.createGain(); fb.gain.value = 0.35;
    var wet = c.createGain(); wet.gain.value = 0.5;
    dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(A.musicBus);
    A.echo = dl;
    // a shared noise buffer for booms and chain rattle
    var n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    A.noise = buf;
    // a low war-drum pulse that follows the siege day
    A.dr = c.createOscillator(); A.dr.type = 'sine'; A.dr.frequency.value = 62;
    A.drGain = c.createGain(); A.drGain.gain.value = 0;
    A.dr.connect(A.drGain); A.drGain.connect(A.sfxBus); A.dr.start();
    startMusic();
  }
  function setBus(gn, v) { if (A.ctx) gn.gain.setTargetAtTime(v, A.ctx.currentTime, 0.08); }
  function applyBuses() {
    if (!A.ctx) return;
    setBus(A.musicBus, st.music ? 0.5 : 0);
    setBus(A.sfxBus, st.sfx ? 0.8 : 0);
  }
  function midi(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  var M = { next: 0, pluck: 0, i: 0, timer: null };
  // a darker, slower mood than the labs: D minor / A minor pads, sparse bells
  var CH = [[50, 53, 57, 62, 65], [46, 50, 53, 58, 62], [43, 46, 50, 55, 58], [45, 48, 52, 57, 60]];
  var PENT = [62, 65, 67, 69, 72, 74, 77];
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
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      var gn = c.createGain(); var peak = k === 0 ? 0.08 : 0.03;
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.linearRampToValueAtTime(peak, t + 2.2);
      gn.gain.setValueAtTime(peak, t + dur - 2.2);
      gn.gain.linearRampToValueAtTime(0.0001, t + dur + 1.5);
      o.connect(lp); lp.connect(gn); gn.connect(A.musicBus);
      o.start(t); o.stop(t + dur + 1.6);
    });
  }
  function bell(t, m) {
    var c = A.ctx, o = c.createOscillator(), o2 = c.createOscillator();
    o.type = 'sine'; o.frequency.value = midi(m); o2.type = 'sine'; o2.frequency.value = midi(m) * 2.76;
    var g1 = c.createGain(), g2 = c.createGain();
    g1.gain.setValueAtTime(0.0001, t); g1.gain.linearRampToValueAtTime(0.06, t + 0.01); g1.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    g2.gain.setValueAtTime(0.0001, t); g2.gain.linearRampToValueAtTime(0.016, t + 0.01); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g1); o2.connect(g2); g1.connect(A.musicBus); g2.connect(A.musicBus); g1.connect(A.echo);
    o.start(t); o.stop(t + 2.5); o2.start(t); o2.stop(t + 0.7);
  }
  function musicTick() {
    var c = A.ctx; if (!c) return;
    while (M.next < c.currentTime + 1.2) { pad(M.next, CH[M.i % CH.length], 8); M.i++; M.next += 8; }
    while (M.pluck < c.currentTime + 1.2) {
      bell(M.pluck, PENT[Math.floor(Math.random() * PENT.length)]);
      M.pluck += 1.5 + Math.random() * 3;
    }
  }
  function blip(freq, dur, type, vol, when) {
    if (!A.ctx || !st.sfx) return;
    var c = A.ctx, t = c.currentTime + (when || 0);
    var o = c.createOscillator(), gn = c.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(vol || 0.15, t + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); gn.connect(A.sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function sweep(f1, f2, dur, vol) {
    if (!A.ctx || !st.sfx) return;
    var c = A.ctx, t = c.currentTime, o = c.createOscillator(), gn = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(vol || 0.12, t + 0.05);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1);
    o.connect(gn); gn.connect(A.sfxBus); o.start(t); o.stop(t + dur + 0.2);
  }
  function burst(dur, f, q, vol, when) { // filtered noise
    if (!A.ctx || !st.sfx || !A.noise) return;
    var c = A.ctx, t = c.currentTime + (when || 0), s = c.createBufferSource(); s.buffer = A.noise;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
    var gn = c.createGain(); gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp); bp.connect(gn); gn.connect(A.sfxBus); s.start(t); s.stop(t + dur + 0.05);
  }
  var lastTick = 0;
  function sfxTick() { blip(900, 0.06, 'triangle', 0.1); }
  function sfxSlider(norm) {
    var n = performance.now(); if (n - lastTick < 70) return; lastTick = n;
    blip(220 + norm * 500, 0.09, 'sine', 0.09);
  }
  function sfxOk() { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { blip(f, 0.45, 'sine', 0.13, i * 0.09); }); }
  function sfxNo() { blip(150, 0.35, 'sawtooth', 0.09); blip(110, 0.4, 'sine', 0.14, 0.08); }
  function sfxDone() { [392, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { blip(f, 0.7, 'triangle', 0.12, i * 0.12); }); }
  function sfxBoom() { sweep(150, 38, 0.5, 0.3); burst(0.4, 220, 0.6, 0.22); }
  function sfxChain() { for (var i = 0; i < 4; i++) { burst(0.12, 2600, 3, 0.16, i * 0.09); blip(1500 - i * 120, 0.1, 'square', 0.04, i * 0.09); } }
  function sfxSweepShips() { sweep(180, 420, 1.2, 0.1); burst(0.9, 500, 0.8, 0.07); }
  function sfxFanfare() { [293.66, 392, 440, 587.33, 587.33].forEach(function (f, i) { blip(f, 0.9, 'sawtooth', 0.07, i * 0.2); blip(f / 2, 0.9, 'triangle', 0.1, i * 0.2); }); }
  function liveAudio(f) {
    if (!A.ctx) return;
    var now = A.ctx.currentTime, f0 = f || {};
    var on = st.sfx && !!f0.on;
    A.dr.frequency.setTargetAtTime(52 + 20 * (f0.k || 0), now, 0.1);
    // pulsing drum: gain follows a slow square-ish beat
    var beat = 0.5 + 0.5 * Math.sin(now * (2.2 + 2 * (f0.k || 0)) * TAU / 2);
    A.drGain.gain.setTargetAtTime(on ? 0.05 + 0.08 * beat * (0.4 + 0.6 * (f0.k || 0)) : 0, now, 0.05);
  }

  /* ================================================================== CANVAS */
  var cv = $('#cv'), g = cv.getContext('2d'), cw = 0, ch = 0, dpr = 1;
  var FONT = '"IBM Plex Sans Arabic","Segoe UI",Tahoma,Arial,sans-serif';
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
  function clear() { g.fillStyle = '#0a1b2b'; g.fillRect(0, 0, cw, ch); }
  function rrect(x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }

  /* ============================================================ STEPS + UI */
  function fmt(x, d) { return (+x).toFixed(d == null ? 0 : d); }
  var stepsEl = $('#steps');
  STAGES.forEach(function (s, i) {
    var b = document.createElement('button'); b.type = 'button';
    b.innerHTML = '<b>' + (i + 1) + '</b>' + s.name;
    b.addEventListener('click', function () { goStage(i); });
    stepsEl.appendChild(b);
  });
  function refreshSteps() {
    Array.prototype.forEach.call(stepsEl.children, function (b, i) {
      if (i === st.stage) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.classList.toggle('done', !!st.visited[i] && i !== st.stage);
    });
  }
  var ctlEl = $('#controls'), roEl = $('#readouts');
  function slider(id, label, min, max, step, val, unit, onInput) {
    var d = document.createElement('div'); d.className = 'ctl';
    d.innerHTML = '<label for="' + id + '"><span>' + label + '</span><span class="v" id="' + id + 'V"></span></label>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '">';
    ctlEl.appendChild(d);
    var inp = d.querySelector('input'), out = d.querySelector('.v');
    var upd = function () { out.innerHTML = ltr(fmt(inp.value) + ' / 54'); };
    inp.addEventListener('input', function () { upd(); onInput(+inp.value); sfxSlider((inp.value - min) / (max - min)); });
    upd(); return inp;
  }
  function seg(label, opts, cur, onPick, cls) {
    var d = document.createElement('div'); d.className = 'ctl'; d.innerHTML = '<label><span>' + label + '</span></label><div class="seg' + (cls ? ' ' + cls : '') + '"></div>';
    var box = d.querySelector('.seg');
    opts.forEach(function (o) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = o[1]; b.setAttribute('aria-pressed', cur !== null && o[0] === cur ? 'true' : 'false');
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(box.children, function (x) { x.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', 'true');
        onPick(o[0]);
      });
      box.appendChild(b);
    });
    ctlEl.appendChild(d);
  }
  function bigButton(id, text, pressed, fn) {
    var d = document.createElement('div'); d.className = 'ctl';
    d.innerHTML = '<button class="big" id="' + id + '" type="button" aria-pressed="' + pressed + '">' + text + '</button>';
    ctlEl.appendChild(d); d.querySelector('button').addEventListener('click', fn);
  }

  /* ============================================================ MAP (schematic, animated) */
  // World coordinates 0..100 (x, right) by 0..80 (y, down). West = Europe, east = Asia. Not to scale.
  var W = { s: 1, ox: 0, oy: 0 };
  function view() { W.s = Math.min(cw / 100, ch / 80); W.ox = (cw - 100 * W.s) / 2; W.oy = 0; }
  function X(x) { return W.ox + x * W.s; }
  function Y(y) { return W.oy + y * W.s; }
  function path(pts, close) {
    g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(X(p[0]), Y(p[1])); else g.moveTo(X(p[0]), Y(p[1])); });
    if (close) g.closePath();
  }
  function line(pts, w, col, dash) {
    path(pts); g.lineWidth = w * W.s; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
    g.setLineDash(dash ? dash.map(function (d) { return d * W.s; }) : []); g.stroke(); g.setLineDash([]);
  }
  function rnd(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function frac(x) { return x - Math.floor(x); }
  var SEA = '#0f4c75', SEA2 = '#12608f', LAND = '#26382a', OTT = 'rgba(205,70,60,.26)', BYZ = 'rgba(214,190,120,.30)';
  var BOS = [[62, 5], [60, 18], [57, 30], [56, 40], [55, 49]];
  var GH = [[56, 42], [47, 39.5], [37, 36.5], [27, 34.5]];
  var CITY = [[22, 36], [26, 34.5], [37, 36.5], [47, 39.5], [55, 43], [55, 56], [50, 59], [22, 59]];
  var MARMARA = [[0, 61], [30, 57], [52, 60], [70, 63], [100, 59], [100, 80], [0, 80]];
  var DOMES = [[37, 49, 3.4], [30, 46, 1.9], [45, 46, 2], [43, 54.5, 1.7], [30, 54, 1.6], [49, 51, 1.5]];
  function pip(x, y, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  var HOUSES = null;
  function makeHouses() {
    HOUSES = [];
    for (var i = 0; i < 400 && HOUSES.length < 80; i++) {
      var x = 24 + rnd(i) * 30, y = 37 + rnd(i + 999) * 22;
      if (!pip(x, y, CITY)) continue;
      var near = false; DOMES.forEach(function (d) { if (Math.hypot(x - d[0], y - d[1]) < d[2] + 1.6) near = true; });
      if (near) continue;
      HOUSES.push([x, y, 1.2 + rnd(i + 5) * 1.2, 1 + rnd(i + 9) * 1.1, rnd(i + 3)]);
    }
  }
  function bez(p0, p1, p2, k) {
    var a = 1 - k; return [a * a * p0[0] + 2 * a * k * p1[0] + k * k * p2[0], a * a * p0[1] + 2 * a * k * p1[1] + k * k * p2[1]];
  }
  function label(s, x, y, size, col, al) { txt(s, X(x), Y(y), Math.max(10, size * W.s), col || '#cfe3ef', al || 'center', false, 600); }

  // a top-down sailing ship; bow points along +x before rotation
  function ship(x, y, ang, sc, col) {
    var s = (sc || 1) * W.s * 1.9; g.save(); g.translate(X(x), Y(y)); g.rotate(ang || 0);
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = Math.max(1, 0.22 * s); g.lineCap = 'round';
    g.beginPath(); g.moveTo(-s * 1.1, -s * 0.25); g.lineTo(-s * 2.7, -s * 0.55); g.moveTo(-s * 1.1, s * 0.25); g.lineTo(-s * 2.7, s * 0.55); g.stroke();
    g.beginPath(); g.moveTo(s * 1.35, 0); g.quadraticCurveTo(s * 0.4, -s * 0.7, -s * 1.1, -s * 0.52);
    g.lineTo(-s * 1.1, s * 0.52); g.quadraticCurveTo(s * 0.4, s * 0.7, s * 1.35, 0); g.closePath();
    g.fillStyle = '#6a4727'; g.fill(); g.lineWidth = Math.max(1, 0.12 * s); g.strokeStyle = '#2a1a0c'; g.stroke();
    g.save(); g.scale(0.8, 0.7); g.beginPath(); g.moveTo(s * 1.3, 0); g.quadraticCurveTo(s * 0.4, -s * 0.7, -s * 1.1, -s * 0.52);
    g.lineTo(-s * 1.1, s * 0.52); g.quadraticCurveTo(s * 0.4, s * 0.7, s * 1.3, 0); g.fillStyle = '#a57d4c'; g.fill(); g.restore();
    [-0.35, 0.45].forEach(function (k) {
      g.beginPath(); g.moveTo(k * s, -s * 1.0); g.quadraticCurveTo(k * s + s * 0.42, 0, k * s, s * 1.0);
      g.lineTo(k * s - s * 0.14, s * 1.0); g.quadraticCurveTo(k * s + s * 0.24, 0, k * s - s * 0.14, -s * 1.0); g.closePath();
      g.fillStyle = '#f4ecd8'; g.fill();
    });
    g.fillStyle = col || '#d4382f'; g.fillRect(s * 1.0, -s * 0.12, s * 0.35, s * 0.24);
    g.restore();
  }
  function figure(x, y, col, sc, weapon, turban) {
    var s = W.s * (sc || 1), px = X(x), py = Y(y) + Math.sin(st.t * 9 + x * 5) * 0.12 * s;
    g.fillStyle = col; g.fillRect(px - 0.45 * s, py - 1.2 * s, 0.9 * s, 1.5 * s);
    g.fillStyle = '#e8c9a0'; g.beginPath(); g.arc(px, py - 1.7 * s, 0.45 * s, 0, TAU); g.fill();
    g.fillStyle = turban || col; g.beginPath(); g.arc(px, py - 1.85 * s, 0.52 * s, Math.PI, TAU); g.fill();
    if (weapon) { g.strokeStyle = '#d8c89a'; g.lineWidth = Math.max(1, 0.18 * s); g.beginPath(); g.moveTo(px + 0.75 * s, py + 0.3 * s); g.lineTo(px + 0.75 * s, py - 3 * s); g.stroke(); }
  }
  function flag(x, y, h, col) {
    var s = W.s, px = X(x), py = Y(y);
    g.strokeStyle = '#e9e2cf'; g.lineWidth = Math.max(1, 0.22 * s); g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - h * s); g.stroke();
    var w = h * 0.62 * s, fh = h * 0.38 * s, top = py - h * s;
    g.beginPath(); g.moveTo(px, top);
    for (var i = 0; i <= 10; i++) g.lineTo(px + w * i / 10, top + Math.sin(st.t * 4 + i * 0.7) * 0.12 * fh);
    for (var j = 10; j >= 0; j--) g.lineTo(px + w * j / 10, top + fh + Math.sin(st.t * 4 + j * 0.7) * 0.12 * fh);
    g.closePath(); g.fillStyle = col || '#c0392b'; g.fill();
    var cx = px + w * 0.4, cy = top + fh / 2, r = fh * 0.3;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    g.fillStyle = col || '#c0392b'; g.beginPath(); g.arc(cx + r * 0.35, cy, r * 0.82, 0, TAU); g.fill();
  }
  function cannon(fireK) {
    var s = W.s, kick = fireK < 0.1 ? (1 - fireK / 0.1) * 0.9 : 0, bx = 4 - kick, by = 52;
    g.fillStyle = '#4a3320'; g.beginPath(); g.arc(X(bx + 1.5), Y(by + 1.6), 1.7 * s, 0, TAU); g.fill();
    g.fillStyle = '#7a5530'; g.beginPath(); g.arc(X(bx + 1.5), Y(by + 1.6), 0.9 * s, 0, TAU); g.fill();
    g.save(); g.translate(X(bx + 1.5), Y(by + 0.6)); g.rotate(-0.1);
    g.fillStyle = '#2f3438'; g.fillRect(0, -1.1 * s, 8.2 * s, 2.2 * s);
    g.fillStyle = '#4b5258'; g.fillRect(0, -1.1 * s, 8.2 * s, 0.6 * s);
    g.fillStyle = '#1b1e21'; g.fillRect(7.6 * s, -1.4 * s, 1 * s, 2.8 * s);
    g.restore();
  }
  var MUZ = [12.6, 51.2], IMP = [21.4, 49];

  // o: { goals, fort, fleet, treaty (0..1), siege, way, aroundT, bumpT, day, fallen, sort }
  function drawMap(o) {
    view(); clear(); if (!HOUSES) makeHouses();
    var t = st.t, fl = o.fallen || 0, day = o.day || 1;
    // land
    var lg = g.createLinearGradient(0, 0, 0, ch); lg.addColorStop(0, '#2b4030'); lg.addColorStop(1, '#223024');
    g.fillStyle = lg; g.fillRect(0, 0, cw, ch);
    for (var i = 0; i < 90; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.025 + rnd(i + 40) * 0.03) + ')'; g.beginPath(); g.arc(X(rnd(i) * 100), Y(8 + rnd(i + 7) * 52), (0.25 + rnd(i + 2) * 0.5) * W.s, 0, TAU); g.fill(); }
    g.fillStyle = OTT; path([[0, 6], [58, 6], [60, 18], [57, 30], [26, 33], [18, 36], [18, 80], [0, 80]], true); g.fill();
    path([[64, 5], [100, 5], [100, 80], [56, 80], [58, 49], [57, 30], [60, 18]], true); g.fill();
    // seas with moving waves
    g.fillStyle = SEA; g.fillRect(0, 0, cw, Y(5.5));
    path(MARMARA, true); g.fillStyle = SEA; g.fill();
    g.save(); path(MARMARA, true); g.clip();
    for (var r = 0; r < 7; r++) {
      g.beginPath();
      for (var xx = 0; xx <= 100; xx += 2) { var yy = 62 + r * 2.6 + Math.sin(xx * 0.22 + t * 1.2 + r * 1.7) * 0.5; if (xx) g.lineTo(X(xx), Y(yy)); else g.moveTo(X(xx), Y(yy)); }
      g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 0.25 * W.s; g.stroke();
    }
    g.restore();
    for (var r2 = 0; r2 < 2; r2++) {
      g.beginPath();
      for (var x2 = 0; x2 <= 100; x2 += 2) { var y2 = 1.8 + r2 * 1.6 + Math.sin(x2 * 0.25 + t * 1.1 + r2) * 0.4; if (x2) g.lineTo(X(x2), Y(y2)); else g.moveTo(X(x2), Y(y2)); }
      g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 0.25 * W.s; g.stroke();
    }
    line(BOS, 6.5, SEA); line(BOS, 3.2, SEA2); line(GH, 3.2, SEA);
    for (var w = 0; w < 6; w++) { var kk = frac(t * 0.08 + w / 6), bp = bez([62, 5], [57, 30], [55, 49], kk); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(X(bp[0] + 1), Y(bp[1]), 1.4 * W.s, 0.22 * W.s); }
    // sultan's hill
    g.fillStyle = '#34553c'; g.beginPath(); g.ellipse(X(9), Y(31), 6.5 * W.s, 3.6 * W.s, 0, 0, TAU); g.fill();
    g.fillStyle = '#3f6a49'; g.beginPath(); g.ellipse(X(9), Y(30.4), 4.6 * W.s, 2.4 * W.s, 0, 0, TAU); g.fill();
    // the city
    path(CITY, true); g.fillStyle = '#5d5436'; g.fill();
    path(CITY, true); g.fillStyle = BYZ; g.fill();
    HOUSES.forEach(function (h) { g.fillStyle = h[4] > 0.5 ? '#a98a63' : '#8c6f4d'; g.fillRect(X(h[0]), Y(h[1]), h[2] * W.s, h[3] * W.s); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(X(h[0]), Y(h[1] + h[3] * 0.7), h[2] * W.s, h[3] * 0.3 * W.s); });
    DOMES.forEach(function (d, k) {
      var cx = X(d[0]), cy = Y(d[1]), rr = d[2] * W.s;
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.arc(cx + rr * 0.15, cy + rr * 0.2, rr, 0, TAU); g.fill();
      var dg = g.createRadialGradient(cx - rr * 0.3, cy - rr * 0.3, rr * 0.1, cx, cy, rr); dg.addColorStop(0, '#f1d58a'); dg.addColorStop(1, k === 0 ? '#9a6b24' : '#a8844a');
      g.fillStyle = dg; g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.fill();
      g.strokeStyle = '#7a5a28'; g.lineWidth = Math.max(1, 0.12 * W.s); g.stroke();
    });
    if (fl > 0) { path(CITY, true); g.fillStyle = 'rgba(205,70,60,' + (0.5 * fl) + ')'; g.fill(); }
    g.lineWidth = 1.1 * W.s; g.strokeStyle = 'rgba(220,205,160,.7)'; path(CITY, true); g.stroke();
    // land wall: towers, cracks, breach
    line([[22, 36], [22, 59]], 1.5, '#cdbf93');
    for (var k = 0; k < 6; k++) {
      var ty = 37 + k * 3.8; g.fillStyle = '#e0d5ab'; g.fillRect(X(20.9), Y(ty), 2.2 * W.s, 2.4 * W.s);
      g.fillStyle = '#9c8f66'; for (var c = 0; c < 3; c++) g.fillRect(X(20.9 + c * 0.85), Y(ty - 0.5), 0.5 * W.s, 0.6 * W.s);
    }
    line([[26, 34.8], [37, 36.8], [47, 39.8], [55, 43.2]], 0.7, '#cdbf93');
    var dmg = o.siege ? clamp((day - 1) / 53, 0, 1) : 0;
    if (dmg > 0) {
      var nc = Math.floor(dmg * 8);
      for (var c2 = 0; c2 < nc; c2++) {
        var cy0 = 38 + rnd(c2 + 60) * 19; g.beginPath(); g.moveTo(X(21.2), Y(cy0));
        for (var z = 1; z <= 4; z++) g.lineTo(X(21.2 + z * 0.45 + rnd(c2 * 7 + z) * 0.3), Y(cy0 + (z % 2 ? 0.9 : -0.2) + z * 0.4));
        g.strokeStyle = '#2a2418'; g.lineWidth = 0.28 * W.s; g.stroke();
      }
      if (dmg > 0.85 || fl > 0) {
        g.fillStyle = '#5d5436'; g.fillRect(X(20.6), Y(48), 2.9 * W.s, 4 * W.s);
        for (var rb = 0; rb < 9; rb++) { g.fillStyle = rb % 2 ? '#bfb28a' : '#8f835f'; g.beginPath(); g.arc(X(19.8 + rnd(rb + 20) * 3.8), Y(48.4 + rnd(rb + 30) * 3.6), 0.5 * W.s, 0, TAU); g.fill(); }
      }
    }
    // labels
    label('البحر الأسود', 30, 3, 2.6, '#9cc4dc'); label('بحر مرمرة', 40, 70, 2.8, '#9cc4dc');
    label('مضيق البسفور', 72, 24, 2.3, '#9cc4dc', 'left'); label('الخليج (القرن الذهبي)', 32, 31, 2, '#9cc4dc');
    label('أوروبا', 8, 10, 3.2, 'rgba(255,255,255,.55)'); label('آسيا', 84, 12, 3.2, 'rgba(255,255,255,.55)');
    label(fl > 0.5 ? 'إسطنبول' : 'القسطنطينية', 38, 57.4, 2.8, fl > 0.5 ? '#ffd9d4' : '#f3e7bd');
    label('أسوار برية', 15, 61, 2, '#d9cfa8');
    label('الأراضي العثمانية', 12, 18, 2.1, '#ffb3aa'); label('الأراضي العثمانية', 84, 42, 2.1, '#ffb3aa');
    // sultan and banner on the hill (not on the sorting screen)
    if (!o.sort) { flag(11.5, 30, 7, '#c0392b'); figure(8.6, 31.2, '#6a2a8c', 1.7, false, '#f5f0e0'); }
    // goal arrows (pulsing)
    var gl = o.goals || [], pul = 2.2 + Math.sin(t * 4) * 0.7;
    if (gl.indexOf(0) >= 0) { arrow(X(15), Y(21), X(6), Y(15), '#ffd37a', pul); arrow(X(88), Y(30), X(96), Y(24), '#ffd37a', pul); }
    if (gl.indexOf(1) >= 0) { arrow(X(24), Y(45), X(10), Y(45), '#ff6b6b', pul); arrow(X(54), Y(47), X(70), Y(52), '#ff6b6b', pul); }
    if (gl.indexOf(2) >= 0) { arrow(X(34), Y(34), X(20), Y(12), '#7ad3ff', pul); label('البلقان', 22, 8, 2.2, '#7ad3ff'); }
    // preparations
    var pf = o.fort || 0, pe = o.fleet || 0, pt = o.treaty || 0;
    if (pf > 0) {
      var a = ease(pf); g.globalAlpha = a; var fx = 51.8, fy = 17.5, fs = 4.6 * a;
      g.fillStyle = '#e6dcc0'; g.fillRect(X(fx), Y(fy - fs / 2), fs * W.s, fs * W.s);
      g.strokeStyle = '#8f835f'; g.lineWidth = 0.2 * W.s; g.strokeRect(X(fx), Y(fy - fs / 2), fs * W.s, fs * W.s);
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (c4) { g.fillStyle = '#f4ecd0'; g.beginPath(); g.arc(X(fx + c4[0] * fs), Y(fy - fs / 2 + c4[1] * fs), 1.1 * a * W.s, 0, TAU); g.fill(); g.strokeStyle = '#8f835f'; g.stroke(); });
      g.fillStyle = '#9c8f66'; g.fillRect(X(fx + fs * 0.35), Y(fy - fs * 0.1), fs * 0.3 * W.s, fs * 0.4 * W.s);
      g.globalAlpha = 1; label('قلعة الروملي', 46, 12.5, 2, '#f3e7bd');
    }
    if (pe > 0 && !o.siege) {
      for (var i3 = 0; i3 < 5; i3++) { g.globalAlpha = ease(pe * 5 - i3); ship(61.2 + (i3 % 2) * 1.6, 12 + i3 * 4.2, Math.PI / 2 + 0.12, 1, '#d4382f'); }
      g.globalAlpha = 1;
      var nsol = Math.round(18 * pe);
      for (var j = 0; j < nsol; j++) { figure(5 + (j % 6) * 2.4, 36 + Math.floor(j / 6) * 3.4, '#b83b2e', 0.95, true, '#f0e6d0'); }
      g.globalAlpha = ease(pe); cannon(1); g.globalAlpha = 1;
      label('الأسطول', 69, 16, 2, '#f3e7bd'); label('الجيش', 11, 34, 2, '#f3e7bd');
    }
    if (pt > 0) {
      g.globalAlpha = ease(pt); line([[8, 66], [30, 70], [52, 68], [76, 66]], 0.5, '#f5d27a', [2, 1.4]);
      [[8, 66], [52, 68], [76, 66]].forEach(function (p) { g.fillStyle = '#f4ecd8'; g.fillRect(X(p[0]) - W.s, Y(p[1]) - 0.7 * W.s, 2 * W.s, 1.4 * W.s); g.fillStyle = '#c0392b'; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 0.4 * W.s, 0, TAU); g.fill(); });
      g.globalAlpha = 1; label('معاهدات', 40, 75, 2.2, '#f5d27a');
    }
    // the siege
    if (o.siege) {
      var camp = Math.min(1, 0.3 + day / 18), nAtt = Math.round(5 + camp * 9);
      for (var q = 0; q < nAtt; q++) {
        var px = 12 + 8 * frac(t * 0.16 + q * 0.137), py = 37 + (q % 9) * 2.3;
        if (px > 19.6) continue; figure(px, py, '#b83b2e', 0.95, true, '#f0e6d0');
      }
      for (var q2 = 0; q2 < 6; q2++) figure(5 + (q2 % 3) * 2.6, 36 + Math.floor(q2 / 3) * 3.4, '#8f2d24', 0.95, true, '#f0e6d0');
      if (!fl) { var nd = Math.max(2, 7 - Math.floor(day / 10)); for (var d = 0; d < nd; d++) figure(24.2, 38 + d * 2.9, '#c9a227', 0.85, true, '#e8d9a0'); }
      var fk = (t % 2.6) / 2.6, shot = Math.floor(t / 2.6);
      var live = !o.fallen && !st.ended;
      cannon(live ? fk : 1);
      if (live) {
        var mx = X(MUZ[0]), my = Y(MUZ[1]);
        if (fk < 0.08) { var fr = 2.4 * (1 - fk / 0.08) * W.s; var fg = g.createRadialGradient(mx, my, 0, mx, my, fr); fg.addColorStop(0, '#fff6c8'); fg.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = fg; g.beginPath(); g.arc(mx, my, fr, 0, TAU); g.fill(); }
        for (var sm = 0; sm < 4; sm++) {
          var p = clamp((fk - 0.02 - sm * 0.05) / 0.5, 0, 1); if (p <= 0 || p >= 1) continue;
          g.fillStyle = 'rgba(210,210,210,' + (0.4 * (1 - p)) + ')'; g.beginPath(); g.arc(mx + (p * 3 + sm * 0.6) * W.s, my - p * 2.8 * W.s, (1 + p * 3.2) * W.s, 0, TAU); g.fill();
        }
        if (fk > 0.05 && fk < 0.25) {
          var pk = (fk - 0.05) / 0.2, ix = lerp(MUZ[0], IMP[0], pk), iy = lerp(MUZ[1], IMP[1] + (rnd(shot) - 0.5) * 4, pk) - Math.sin(pk * Math.PI) * 3;
          g.fillStyle = '#3a3a3a'; g.beginPath(); g.arc(X(ix), Y(iy), 0.7 * W.s, 0, TAU); g.fill();
        }
        if (fk >= 0.25 && fk < 0.7) {
          var pi2 = (fk - 0.25) / 0.45, ty2 = IMP[1] + (rnd(shot) - 0.5) * 4;
          g.fillStyle = 'rgba(205,190,150,' + (0.5 * (1 - pi2)) + ')'; g.beginPath(); g.arc(X(IMP[0] + 1), Y(ty2), (1 + pi2 * 3) * W.s, 0, TAU); g.fill();
          for (var db = 0; db < 5; db++) { g.fillStyle = 'rgba(160,150,120,' + (1 - pi2) + ')'; g.beginPath(); g.arc(X(IMP[0] + 1 + (rnd(db + shot) - 0.3) * pi2 * 5), Y(ty2 + (rnd(db + 9) - 0.5) * pi2 * 5 + pi2 * pi2 * 2), 0.35 * W.s, 0, TAU); g.fill(); }
        }
      }
      // the chain
      var bump = o.bumpT || 0, ar = o.aroundT || 0, hit = o.way === 'direct' && bump > 0.55 && bump < 1;
      var n = 11;
      for (var l = 0; l <= n; l++) {
        var cy2 = lerp(39.6, 45.6, l / n), cx2 = 54.3 + Math.sin(Math.PI * l / n) * 0.5;
        g.beginPath(); g.ellipse(X(cx2), Y(cy2), 0.55 * W.s, 0.3 * W.s, l % 2 ? 0 : Math.PI / 2, 0, TAU);
        g.strokeStyle = hit ? '#ff6b6b' : '#c3cbd3'; g.lineWidth = Math.max(1, 0.2 * W.s); g.stroke();
      }
      label('السلسلة', 60, 47.5, 2, '#cfd6dc', 'left');
      for (var s2 = 0; s2 < 5; s2++) {
        var sx = 59.5 + (s2 % 2) * 1.8, sy = 30 + s2 * 2.6, sang = Math.PI / 2;
        if (o.way === 'direct') { sx = 59.5 - ease(Math.min(1, bump * 1.4)) * (4.5 + s2 * 0.4) + (s2 % 2) * 1.2; sy = sy + ease(bump) * (8 - s2); sang = Math.PI * 0.85; }
        if (o.way === 'around') { var k2 = clamp(ar * 1.35 - s2 * 0.12, 0, 1); var pp = bez([59.5, 33], [46, 25], [36, 35.5], k2); sx = pp[0]; sy = pp[1]; sang = lerp(Math.PI * 0.8, Math.PI * 0.95, k2); }
        ship(sx, sy, sang, 1, '#d4382f');
      }
      if (o.way === 'around') { line([[59.5, 33], [52, 27], [46, 26], [41, 29], [36, 35.5]], 0.45, 'rgba(255,230,160,.55)', [1.2, 1]); label('التفاف الأسطول', 46, 22.5, 2, '#ffe6a0'); }
      if (hit) {
        var ring = (bump - 0.55) / 0.45; g.strokeStyle = 'rgba(255,107,107,' + (1 - ring) + ')'; g.lineWidth = 0.4 * W.s; g.beginPath(); g.arc(X(54.3), Y(42.6), (1 + ring * 5) * W.s, 0, TAU); g.stroke();
        label('✕', 54.3, 42.6, 4, '#ff6b6b');
      }
      // day to night tint
      var kd = (day - 1) / 53, tf = 1 - fl;
      g.fillStyle = 'rgba(255,170,80,' + (0.12 * (1 - kd) * tf) + ')'; g.fillRect(0, 0, cw, ch);
      g.fillStyle = 'rgba(8,16,48,' + (0.4 * kd * tf) + ')'; g.fillRect(0, 0, cw, ch);
    }
    // the fall: banner, sparks, title card
    if (fl > 0) {
      g.globalAlpha = Math.min(1, fl * 1.5); flag(37, 49.5, 12, '#c0392b'); g.globalAlpha = 1;
      for (var sp = 0; sp < 18; sp++) {
        var life = frac(t * 0.5 + rnd(sp) * 3), sxp = 24 + rnd(sp + 70) * 30, syp = 58 - life * 22;
        g.fillStyle = 'rgba(255,' + Math.round(170 + 60 * rnd(sp + 5)) + ',80,' + (fl * (1 - life)) + ')'; g.beginPath(); g.arc(X(sxp), Y(syp), 0.35 * W.s, 0, TAU); g.fill();
      }
      if (fl > 0.4) {
        var ca = clamp((fl - 0.4) / 0.4, 0, 1); g.globalAlpha = ca;
        var bw = 46 * W.s, bh = 15 * W.s, bx = X(50) - bw / 2, by = Y(6);
        g.fillStyle = 'rgba(8,16,30,.82)'; rrect(bx, by, bw, bh, 1.4 * W.s); g.fill(); g.strokeStyle = '#ffd37a'; g.lineWidth = 0.35 * W.s; g.stroke();
        txt('سقطت القسطنطينية', X(50), by + bh * 0.36, 4.4 * W.s, '#ffd37a', 'center', false, 700);
        txt('عام 1453م · اليوم 54', X(50), by + bh * 0.74, 2.8 * W.s, '#f3ead0', 'center', false, 600);
        g.globalAlpha = 1;
      }
    }
    // sorting screen
    if (o.sort) {
      var cnt = o.sort;
      g.fillStyle = '#0a1b2b'; g.fillRect(0, 0, cw, ch);
      g.fillStyle = 'rgba(205,70,60,.25)'; g.fillRect(X(4), Y(8), 44 * W.s, 52 * W.s); g.fillStyle = 'rgba(79,209,232,.18)'; g.fillRect(X(52), Y(8), 44 * W.s, 52 * W.s);
      label('داخل الدولة العثمانية', 26, 14, 3, '#ffb3aa'); label('في العالم', 74, 14, 3, '#9fe3f2');
      label(cnt[0] + ' من 4', 26, 30, 6, '#fff'); label(cnt[1] + ' من 4', 74, 30, 6, '#fff');
      g.globalAlpha = 0.9; DOMES.slice(0, 1).forEach(function () { var cx = X(26), cy = Y(46), rr = 7 * W.s; var dg = g.createRadialGradient(cx - rr * 0.3, cy - rr * 0.3, rr * 0.1, cx, cy, rr); dg.addColorStop(0, '#f1d58a'); dg.addColorStop(1, '#9a6b24'); g.fillStyle = dg; g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.fill(); });
      g.beginPath(); g.arc(X(74), Y(46), 7 * W.s, 0, TAU); g.fillStyle = '#12608f'; g.fill(); g.strokeStyle = '#7ad3ff'; g.lineWidth = 0.4 * W.s; g.stroke();
      g.beginPath(); g.ellipse(X(74), Y(46), 7 * W.s, 2.6 * W.s, 0, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(X(74), Y(46), 2.6 * W.s, 7 * W.s, 0, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }
    return o;
  }

  /* ============================================================ CONTROLS */
  function toggles(label, list, store, onChange, wide) {
    var d = document.createElement('div'); d.className = 'ctl'; d.innerHTML = '<label><span>' + label + '</span></label><div class="seg wide"></div>';
    var box = d.querySelector('.seg');
    list.forEach(function (it, i) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = it.t; b.setAttribute('aria-pressed', store[i] ? 'true' : 'false');
      b.addEventListener('click', function () {
        store[i] = !store[i]; b.setAttribute('aria-pressed', store[i] ? 'true' : 'false'); b.classList.remove('good', 'bad'); sfxTick(); onChange(i);
      });
      box.appendChild(b);
    });
    ctlEl.appendChild(d); return box;
  }
  function mark(box, list, store) { // colour each button after «تحقق»
    var allOk = true;
    Array.prototype.forEach.call(box.children, function (b, i) {
      var chosen = !!store[i], good = chosen === list[i].ok;
      if (!good) allOk = false;
      b.classList.remove('good', 'bad');
      if (chosen && list[i].ok) b.classList.add('good'); else if (chosen && !list[i].ok) b.classList.add('bad');
    });
    return allOk;
  }
  function note(html) { $('#readouts').innerHTML = '<div class="chip" style="flex:1 1 100%"><span style="font-size:.95rem;font-weight:500;line-height:1.8">' + html + '</span></div>'; }

  function buildControls() {
    ctlEl.innerHTML = ''; roEl.innerHTML = '';
    if (st.stage === 0) {
      var box = toggles('اختر الأهداف التي يذكرها الكتاب', GOALS, st.goals, function () { st.goalsOk = false; });
      bigButton('chk', 'تحقق', false, function () {
        var ok = mark(box, GOALS, st.goals); st.goalsOk = ok;
        if (ok) { sfxOk(); note('<b style="color:#6ee7a0">أحسنت.</b> هذه هي الأهداف الثلاثة التي يذكرها الكتاب.'); }
        else { sfxNo(); note('<b style="color:#ff9a9d">راجع اختياراتك.</b> الأخضر صحيح، والأحمر ليس من أهداف الكتاب. اختر الأهداف الثلاثة كلها وحدها.'); }
      });
      note('الخريطة تخطيطية. اضغط هدفًا لترى سهمه على الخريطة.');
    } else if (st.stage === 1) {
      var box2 = toggles('اختر إجراءات الاستعداد', PREP, st.prep, function (i) {
        sfxTick(); if (PREP[i].ok && st.prep[i]) blip(440 + i * 110, 0.3, 'triangle', 0.1);
      });
      bigButton('chk', 'تحقق', false, function () {
        var ok = mark(box2, PREP, st.prep); st.prepOk = ok;
        if (ok) { sfxOk(); note('<b style="color:#6ee7a0">أحسنت.</b> هذه إجراءات الاستعداد الثلاثة في الكتاب. الآن إلى الحصار.'); }
        else { sfxNo(); note('<b style="color:#ff9a9d">ليست كلها صحيحة.</b> الأحمر ليس من إجراءات الكتاب، وقد يكون ينقصك إجراء. حاول مرة أخرى.'); }
      });
      note('كل إجراء صحيح يظهر على الخريطة: القلعة والأسطول والمعاهدات.');
    } else if (st.stage === 2) {
      seg('كيف يتصرف الأسطول أمام السلسلة؟', [['direct', 'مهاجمة السلسلة مباشرة'], ['around', 'التفاف الأسطول حول السلسلة']], st.way, function (v) {
        st.way = v;
        if (v === 'direct') { st.bumpT = 0; st.bumpOn = true; sfxChain(); note('<b style="color:#ff9a9d">السلسلة تغلق مدخل الخليج.</b> السفن لا تستطيع المرور. يذكر الكتاب أن الأسطول العثماني التفّ حول السلسلة، فجرّب هذا الخيار.'); lockDays(true); }
        else { st.aroundT = 0; st.around = true; sfxSweepShips(); note('<b style="color:#6ee7a0">السفن تلتف حول السلسلة.</b> الآن حرّك شريط الأيام. مسار الأسطول هنا تخطيطي.'); lockDays(false); }
      }, 'wide');
      var dInp = slider('day', 'يوم الحصار', 1, 54, 1, st.day, 'يوم', function (v) {
        var prev = st.day; st.day = v;
        if (Math.floor(v / 6) > Math.floor(prev / 6)) sfxBoom();
        if (v >= 54 && !st.ended) { st.ended = true; st.fallen = 0.0001; sfxFanfare(); note('<b style="color:#ffd37a">اليوم 54: سقطت القسطنطينية.</b> أصبحت المدينة عاصمة الدولة العثمانية، وسمّاها العثمانيون إسلامبول أو إسطنبول، أي مدينة الإسلام.'); }
        if (v < 54) { st.ended = false; st.fallen = 0; }
      });
      st.dayInp = dInp; lockDays(st.way !== 'around');
      note('اختر طريقة الأسطول أولًا، ثم حرّك شريط الأيام.');
    } else if (st.stage === 3) {
      RES.forEach(function (it, i) {
        var d = document.createElement('div'); d.className = 'ctl'; d.innerHTML = '<label><span>' + it.t + '</span></label><div class="seg"></div>';
        var b = d.querySelector('.seg');
        [[0, 'داخل الدولة'], [1, 'في العالم']].forEach(function (o) {
          var x = document.createElement('button'); x.type = 'button'; x.textContent = o[1];
          x.setAttribute('aria-pressed', st.sorted[i] === o[0] ? 'true' : 'false');
          x.addEventListener('click', function () {
            st.sorted[i] = o[0]; Array.prototype.forEach.call(b.children, function (y) { y.setAttribute('aria-pressed', 'false'); y.classList.remove('good', 'bad'); }); x.setAttribute('aria-pressed', 'true'); sfxTick();
          });
          b.appendChild(x);
        });
        ctlEl.appendChild(d);
      });
      bigButton('chk', 'تحقق', false, function () {
        var right = 0, all = true;
        RES.forEach(function (it, i) {
          var row = ctlEl.children[i].querySelectorAll('button');
          var picked = st.sorted[i]; if (picked === undefined) { all = false; return; }
          row.forEach(function (x, k) { x.classList.remove('good', 'bad'); if (k === picked) x.classList.add(picked === it.g ? 'good' : 'bad'); });
          if (picked === it.g) right++; else all = false;
        });
        st.sortOk = all;
        if (all) { sfxDone(); note('<b style="color:#6ee7a0">ممتاز.</b> صنّفت النتائج الثماني تصنيفًا صحيحًا.'); }
        else { sfxNo(); note('أصبت في ' + ltr(right + ' / 8') + '. الأحمر خطأ، فصحّحه ثم اضغط «تحقق» مرة أخرى.'); }
      });
      note('ضع كل نتيجة في مكانها، ثم اضغط «تحقق».');
    }
  }
  function lockDays(lock) { if (st.dayInp) { st.dayInp.disabled = lock; st.dayInp.parentNode.style.opacity = lock ? 0.45 : 1; } }
  function sortCount() {
    var c = [0, 0]; RES.forEach(function (it, i) { if (st.sorted[i] !== undefined && st.sorted[i] === it.g) c[it.g]++; }); return c;
  }

  /* ================================================================= QUIZ */
  var $q = $('#quiz');
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  var BANK = [
    { q: 'من السلطان العثماني الذي فتح القسطنطينية؟', ok: 'محمد الثاني (الفاتح)', bad: ['مراد الأول', 'أورخان', 'عثمان بن أرطغرل'], why: 'فتحها السلطان محمد الثاني، المعروف بمحمد الفاتح، عام ' + ltr('1453') + 'م.' },
    { q: 'كم يومًا دام حصار القسطنطينية قبل فتحها؟', ok: ltr('54') + ' يومًا', bad: [ltr('14') + ' يومًا', ltr('30') + ' يومًا', ltr('100') + ' يوم'], why: 'يذكر الكتاب أن الحصار دام ' + ltr('54') + ' يومًا.' },
    { q: 'من إمبراطور الدولة البيزنطية الذي قاد الدفاع عن المدينة؟', ok: 'قسطنطين باليولوج', bad: ['محمد الثاني', 'بايزيد الأول', 'ألب أرسلان'], why: 'قاد البيزنطيين قيصرهم قسطنطين باليولوج.' },
    { q: 'أي سلطان عثماني حاصر القسطنطينية قبل محمد الفاتح وكاد يفتحها؟', ok: 'بايزيد الأول', bad: ['مراد الأول', 'أورخان', 'عثمان'], why: 'حاصرها السلطان بايزيد الأول وكاد يفتحها، ثم فتحها محمد الثاني.' },
    { q: 'على أي مضيق بنى السلطان محمد الفاتح قلعة الروملي؟', ok: 'مضيق البسفور', bad: ['مضيق جبل طارق', 'قناة السويس', 'مضيق هرمز'], why: 'قلعة الروملي تطل على مضيق البسفور، وكانت منطلق فتح القسطنطينية.' },
    { q: 'ماذا تعني «إسلامبول» التي سُمّيت بها المدينة بعد الفتح؟', ok: 'مدينة الإسلام', bad: ['مدينة الذهب', 'بوابة الشرق', 'المدينة البيضاء'], why: 'يذكر الكتاب أن العثمانيين سمّوها إسلامبول أو إسطنبول، أي مدينة الإسلام.' }
  ];
  function makeQuiz() {
    var qs = BANK.map(function (b) {
      var shown = shuffle([b.ok].concat(b.bad)); return { q: b.q, shown: shown, correct: shown.indexOf(b.ok), why: b.why };
    });
    return { qs: shuffle(qs), i: 0, score: 0, answered: false };
  }
  function renderQuiz() {
    var Q = st.quiz, q = Q.qs[Q.i];
    if (Q.i >= Q.qs.length) {
      var s = Q.score, n = Q.qs.length;
      $q.innerHTML = '<div class="qn">النتيجة النهائية</div><div class="score">' + ltr(s + ' / ' + n) + '</div><div class="qt">' +
        (s === n ? 'ممتاز! أجبت عن كل الأسئلة إجابة صحيحة.' : s >= 4 ? 'جيد جدًا. راجع الأسئلة التي أخطأت فيها وجرّب مرة أخرى.' : 'ارجع إلى المراحل السابقة وجرّب التجارب مرة أخرى، ثم أعد المحاولة.') +
        '</div><div class="nav"><button type="button" id="again">أعد الاختبار</button><button type="button" class="primary" id="back">العودة إلى اللعبة</button></div>';
      $('#again').onclick = function () { st.quiz = makeQuiz(); renderQuiz(); sfxTick(); };
      $('#back').onclick = function () { goStage(0); };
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
  function goStage(i) {
    i = Math.max(0, Math.min(STAGES.length - 1, i));
    st.stage = i; st.visited[i] = true;
    var quiz = i === STAGES.length - 1;
    $('#labView').hidden = quiz; $q.hidden = !quiz;
    if (quiz) { st.quiz = makeQuiz(); renderQuiz(); }
    else { st.dayInp = null; buildControls(); resize(); }
    $('#sayTitle').textContent = STAGES[i].title; $('#sayText').textContent = STAGES[i].say;
    $('#prev').disabled = i === 0; $('#prev').style.opacity = i === 0 ? '.4' : '1';
    $('#next').textContent = i === STAGES.length - 1 ? 'من البداية' : 'التالي';
    refreshSteps(); if (st.started) { sfxTick(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }

  /* ================================================================== LOOP */
  var last = 0;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
    if (st.playing && st.started) {
      st.t += dt;
      if (st.stage === 1) { ['fort', 'fleet', 'treaty'].forEach(function (k, i) { var on = !!st.prep[i]; st.prepT[k] = clamp(st.prepT[k] + (on ? dt / 1.6 : -dt / 0.8), 0, 1); }); }
      if (st.stage === 2) {
        if (st.way === 'direct') st.bumpT = Math.min(1, st.bumpT + dt / 2.2);
        if (st.way === 'around') st.aroundT = Math.min(1, st.aroundT + dt / 3.2);
        if (st.ended) st.fallen = Math.min(1, st.fallen + dt / 1.8);
      }
    }
    var live = null;
    if (!$('#labView').hidden && cw > 0) {
      if (st.stage === 0) {
        var gi = []; GOALS.forEach(function (x, i) { if (st.goals[i] && x.ok) gi.push(i); });
        drawMap({ goals: gi });
      } else if (st.stage === 1) {
        drawMap({ fort: st.prepT.fort, fleet: st.prepT.fleet, treaty: st.prepT.treaty });
      } else if (st.stage === 2) {
        drawMap({ siege: true, way: st.way, aroundT: st.aroundT, bumpT: st.bumpT, day: st.day, fallen: st.fallen, fort: 1, fleet: 1 });
        live = { on: st.started && st.playing && st.way === 'around' && !st.ended, k: st.day / 54 };
      } else if (st.stage === 3) {
        drawMap({ sort: sortCount() });
      }
    }
    liveAudio(live);
    requestAnimationFrame(frame);
  }

  /* ================================================================ WIRING */
  function setTog(btn, key, on) { st[key] = on; btn.setAttribute('aria-pressed', on); applyBuses(); }
  $('#tgMusic').onclick = function () { ensureAudio(); setTog(this, 'music', !st.music); };
  $('#tgSfx').onclick = function () { ensureAudio(); setTog(this, 'sfx', !st.sfx); if (st.sfx) sfxTick(); };
  $('#pp').onclick = function () { st.playing = !st.playing; this.textContent = st.playing ? 'إيقاف مؤقت' : 'تشغيل'; sfxTick(); };
  $('#prev').onclick = function () { goStage(st.stage - 1); };
  $('#next').onclick = function () { goStage(st.stage === STAGES.length - 1 ? 0 : st.stage + 1); };
  $('#go').onclick = function () {
    ensureAudio(); st.started = true; $('#start').hidden = true;
    blip(293.66, 0.5, 'sine', 0.12); blip(440, 0.6, 'sine', 0.1, 0.12);
  };
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (A.ctx) A.ctx.suspend(); } else if (A.ctx && st.started) A.ctx.resume();
  });
  var qm = /[?&]s=(\d)/.exec(location.search); if (qm) st.stage = Math.min(STAGES.length - 1, +qm[1]);
  goStage(st.stage); resize(); requestAnimationFrame(frame);
  window.__fath = { st: st, goStage: goStage, resize: resize, A: A, GOALS: GOALS, PREP: PREP, RES: RES, drawMap: drawMap };
})();
