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

  /* ============================================================ MAP (schematic) */
  // World coordinates 0..100 (x, right) by 0..80 (y, down). West = Europe, east = Asia. Not to scale.
  var W = { s: 1, ox: 0, oy: 0 };
  function view() {
    W.s = Math.min(cw / 100, ch / 80); W.ox = (cw - 100 * W.s) / 2; W.oy = 0;
  }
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
  var SEA = '#12527a', LAND = '#1b2f28', OTT = 'rgba(205,70,60,.32)', BYZ = 'rgba(214,190,120,.34)';
  var BOS = [[62, 5], [60, 18], [57, 30], [56, 40], [55, 49]];
  var GH = [[56, 42], [47, 39.5], [37, 36.5], [27, 34.5]];
  var CITY = [[22, 36], [26, 34.5], [37, 36.5], [47, 39.5], [55, 43], [55, 56], [50, 59], [22, 59]];
  function bez(p0, p1, p2, k) {
    var a = 1 - k; return [a * a * p0[0] + 2 * a * k * p1[0] + k * k * p2[0], a * a * p0[1] + 2 * a * k * p1[1] + k * k * p2[1]];
  }
  function ship(x, y, ang, col, sc) {
    var s = (sc || 1) * W.s * 1.6; g.save(); g.translate(X(x), Y(y)); g.rotate(ang || 0);
    g.fillStyle = col || '#e9d9b0'; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.lineTo(s * 0.6, s * 0.55); g.lineTo(-s * 0.6, s * 0.55); g.closePath(); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -s * 1.1); g.lineTo(s * 0.7, -s * 0.1); g.lineTo(0, -s * 0.1); g.closePath(); g.fill();
    g.restore();
  }
  function label(s, x, y, size, col, al) { txt(s, X(x), Y(y), Math.max(10, size * W.s), col || '#cfe3ef', al || 'center', false, 600); }

  // o: { goals:[idx..] highlighted, fort, fleet, treaty (0..1), way, aroundT, bumpT, day, fallen, hot }
  function drawMap(o) {
    view(); clear();
    g.fillStyle = LAND; g.fillRect(0, 0, cw, ch);
    // Ottoman lands: Europe side (north-west) and Asia side (east)
    g.fillStyle = OTT; path([[0, 6], [58, 6], [60, 18], [57, 30], [26, 33], [18, 36], [18, 80], [0, 80]], true); g.fill();
    path([[64, 5], [100, 5], [100, 80], [56, 80], [58, 49], [57, 30], [60, 18]], true); g.fill();
    // seas
    g.fillStyle = SEA; g.fillRect(0, 0, cw, Y(5.5));
    g.beginPath(); g.moveTo(X(0), Y(61)); g.quadraticCurveTo(X(30), Y(57), X(52), Y(60)); g.quadraticCurveTo(X(70), Y(63), X(100), Y(59)); g.lineTo(X(100), Y(80)); g.lineTo(X(0), Y(80)); g.closePath(); g.fill();
    line(BOS, 6.5, SEA); line(GH, 3.2, SEA);
    // the city
    var fl = o.fallen || 0;
    path(CITY, true); g.fillStyle = BYZ; g.fill();
    if (fl > 0) { path(CITY, true); g.fillStyle = 'rgba(205,70,60,' + (0.5 * fl) + ')'; g.fill(); }
    g.lineWidth = 1.2 * W.s; g.strokeStyle = 'rgba(220,205,160,.6)'; g.stroke();
    // land walls (west side) and sea walls
    line([[22, 36], [22, 59]], 1.7, '#d9cfa8');
    for (var k = 0; k < 6; k++) { g.fillStyle = '#d9cfa8'; g.fillRect(X(21), Y(37 + k * 3.8), 2 * W.s, 1.6 * W.s); }
    line([[26, 34.8], [37, 36.8], [47, 39.8], [55, 43.2]], 0.7, '#d9cfa8');
    // labels
    label('البحر الأسود', 30, 3, 2.6, '#9cc4dc'); label('بحر مرمرة', 40, 70, 2.8, '#9cc4dc');
    label('مضيق البسفور', 70, 24, 2.3, '#9cc4dc', 'left'); label('الخليج (القرن الذهبي)', 32, 31, 2, '#9cc4dc');
    label('أوروبا', 8, 14, 3.2, 'rgba(255,255,255,.55)'); label('آسيا', 84, 14, 3.2, 'rgba(255,255,255,.55)');
    label(fl > 0.5 ? 'إسطنبول' : 'القسطنطينية', 38, 50, 3.4, fl > 0.5 ? '#ffd9d4' : '#f3e7bd');
    label('أسوار برية', 15, 48, 2, '#d9cfa8');
    g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '600 ' + Math.max(10, 2 * W.s) + 'px ' + FONT; g.textAlign = 'center';
    label('الأراضي العثمانية', 10, 24, 2.1, '#ffb3aa'); label('الأراضي العثمانية', 84, 40, 2.1, '#ffb3aa');
    // goals highlights (stage 0)
    var gl = o.goals || [];
    if (gl.indexOf(0) >= 0) { // borders and influence: arrows outward from both sides
      arrow(X(14), Y(20), X(6), Y(14), '#ffd37a', 2.4); arrow(X(88), Y(30), X(96), Y(24), '#ffd37a', 2.4);
    }
    if (gl.indexOf(1) >= 0) { // byzantine threat: arrows from the city into Ottoman land
      arrow(X(24), Y(44), X(10), Y(44), '#ff6b6b', 2.4); arrow(X(54), Y(47), X(70), Y(52), '#ff6b6b', 2.4);
    }
    if (gl.indexOf(2) >= 0) { // gateway to Europe / Balkans
      arrow(X(34), Y(34), X(20), Y(12), '#7ad3ff', 2.4); label('البلقان', 22, 9, 2.2, '#7ad3ff');
    }
    // preparations
    var pf = o.fort || 0, pe = o.fleet || 0, pt = o.treaty || 0;
    if (pf > 0) {
      var a = ease(pf); g.globalAlpha = a; g.fillStyle = '#e8dcc0';
      g.fillRect(X(53.2), Y(21 - 3 * a), 3 * W.s, 3 * a * W.s); g.fillRect(X(53.2), Y(18 - 3 * a), 0.8 * W.s, 1.2 * W.s); g.fillRect(X(55.4), Y(18 - 3 * a), 0.8 * W.s, 1.2 * W.s);
      g.globalAlpha = 1; label('قلعة الروملي', 48, 17, 2, '#f3e7bd');
    }
    if (pe > 0) {
      for (var i = 0; i < 5; i++) { g.globalAlpha = ease(pe * 5 - i); ship(61.5 + (i % 2) * 1.6, 12 + i * 4.2, Math.PI / 2 + 0.2, '#e9d9b0', 1); }
      g.globalAlpha = 1;
      for (var j = 0; j < 8; j++) { g.globalAlpha = ease(pe * 8 - j); g.fillStyle = '#e66'; g.fillRect(X(8 + (j % 4) * 3), Y(40 + Math.floor(j / 4) * 4), 1.8 * W.s, 1.8 * W.s); }
      g.globalAlpha = 1; label('الأسطول', 69, 16, 2, '#f3e7bd');
    }
    if (pt > 0) {
      g.globalAlpha = ease(pt); line([[8, 66], [30, 70], [52, 68], [76, 66]], 0.6, '#f5d27a', [2, 1.4]); g.globalAlpha = 1;
      label('معاهدات', 40, 75, 2.2, '#f5d27a');
    }
    // siege (stage 2)
    if (o.siege) {
      var day = o.day || 1, camp = Math.min(1, 0.25 + day / 20);
      for (var c = 0; c < 10; c++) {
        if (c / 10 > camp) break;
        g.fillStyle = '#e66'; var cx = 7 + (c % 5) * 2.6, cy = 40 + Math.floor(c / 5) * 5; g.beginPath(); g.moveTo(X(cx), Y(cy - 1.4)); g.lineTo(X(cx + 1.2), Y(cy + 0.8)); g.lineTo(X(cx - 1.2), Y(cy + 0.8)); g.closePath(); g.fill();
      }
      // chain across the mouth of the Golden Horn
      line([[54.2, 40.2], [54.2, 45]], 0.6, '#b9c0c8', [0.8, 0.5]); label('السلسلة', 60, 47, 2, '#cfd6dc', 'left');
      // fleet in the Bosphorus
      var bump = o.bumpT || 0, ar = o.aroundT || 0;
      for (var n = 0; n < 5; n++) {
        var px = 59.5 + (n % 2) * 1.8, py = 30 + n * 2.6, ang = Math.PI / 2;
        if (o.way === 'direct') { py = 30 + n * 2.6; px = 59.5 - ease(Math.min(1, bump * 1.4)) * (4.5 + n * 0.4) + (n % 2) * 1.2; py = py + ease(bump) * (8 - n); ang = Math.PI; }
        if (o.way === 'around') {
          var k2 = clamp(ar * 1.35 - n * 0.12, 0, 1); var p = bez([59.5, 33], [46, 25], [36, 35.5], k2); px = p[0]; py = p[1]; ang = lerp(Math.PI * 0.8, Math.PI * 0.95, k2);
        }
        ship(px, py, ang, '#e9d9b0', 1);
      }
      if (o.way === 'around') { line([[59.5, 33], [52, 27], [46, 26], [41, 29], [36, 35.5]], 0.5, 'rgba(255,230,160,.6)', [1.2, 1]); label('التفاف الأسطول', 46, 22.5, 2, '#ffe6a0'); }
      if (o.way === 'direct' && bump > 0.6) { label('✕', 54.2, 42.6, 4, '#ff6b6b'); }
      // attack on the walls grows with the days
      var pw = Math.min(1, day / 54);
      for (var m = 0; m < 4; m++) { arrow(X(15), Y(40 + m * 5), X(21.5), Y(40 + m * 5), 'rgba(255,120,100,' + (0.35 + 0.5 * pw) + ')', 1.6 + pw * 2); }
      if (day >= 54 && o.way === 'around') { /* the flag */
        var fx = X(36), fy = Y(48); g.strokeStyle = '#fff'; g.lineWidth = 0.5 * W.s; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, fy - 8 * W.s); g.stroke();
        g.fillStyle = '#d4382f'; g.fillRect(fx, fy - 8 * W.s, 5 * W.s, 3 * W.s);
      }
    }
    // sorting stage: two big boxes
    if (o.sort) {
      var cnt = o.sort;
      g.fillStyle = '#0a1b2b'; g.fillRect(0, 0, cw, ch);
      g.fillStyle = 'rgba(205,70,60,.25)'; g.fillRect(X(4), Y(8), 44 * W.s, 52 * W.s); g.fillStyle = 'rgba(79,209,232,.18)'; g.fillRect(X(52), Y(8), 44 * W.s, 52 * W.s);
      label('داخل الدولة العثمانية', 26, 14, 3, '#ffb3aa'); label('في العالم', 74, 14, 3, '#9fe3f2');
      label(cnt[0] + ' من 4', 26, 24, 5, '#fff'); label(cnt[1] + ' من 4', 74, 24, 5, '#fff');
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
