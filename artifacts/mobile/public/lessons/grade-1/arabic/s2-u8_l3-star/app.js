import { STEPS, SPEAKERS, PRAISE, RETRY, STARS_TO_COUNT, RUNGS, wordsOf, choose } from './story.js';
import { TIMES } from './times.js';
import { scene, pic } from './art.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), line = $('line'), ask = $('ask'), options = $('options'), rate = $('rate'), next = $('next');
const ICONS = {
  talk: '<path d="M4 6h32v20H18l-8 8v-8H4z" fill="#ffc22e"/><path d="M12 13h16M12 19h10"/>',
  say: '<path d="M6 16v8h6l14 9V7L12 16z" fill="#ffc22e"/><path d="M31 14q5 6 0 12"/>',
  move: '<circle cx="20" cy="8" r="5" fill="#ffc22e"/><path d="M20 13v13M20 17 8 8M20 17 32 8M20 26l-8 10M20 26l8 10"/>',
  touch: '<path d="M16 22V8a3 3 0 0 1 6 0v10l9 3q3 1 2 5l-2 9H18l-8-11q3-4 6-2z" fill="#ffc22e"/>',
};
const icon = what => `<svg viewBox="0 0 40 40" fill="none" stroke="#0B1B33" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[what] ?? ICONS.touch}</svg>`;

let at = 0, run = 0; // `run` يتغيّر مع كل انتقال، فيتوقّف ما كان يُقرأ قبله
const audio = new Audio();
audio.preload = 'auto';
const wait = ms => new Promise(r => setTimeout(r, ms));

/** يقرأ الملف ويضيء الكلمات. إن تعذّر الصوت يمرّ النص بسرعة قراءة هادئة بدلًا منه. */
function speak(id, spans = []) {
  const mine = ++run, times = TIMES[id];
  const light = t => spans.forEach((s, i) => s.classList.toggle('now', t >= times[i] && !(t >= times[i + 1])));
  return new Promise(done => {
    let silentFrom = 0, over = false;
    const finish = () => {
      if (over) return;
      over = true;
      if (mine === run) { spans.forEach(s => s.classList.remove('now')); delete stage.dataset.talk; }
      done(mine === run);
    };
    const silent = () => { silentFrom ||= performance.now(); };
    audio.onended = finish;
    audio.onerror = silent;
    audio.src = `audio/${id}.mp3`;
    audio.play().catch(silent);
    const asked = performance.now();
    const tick = now => {
      if (over) return;
      if (mine !== run) return finish();
      if (!silentFrom && !audio.currentTime && now - asked > 4000) { audio.pause(); silent(); }
      const t = silentFrom ? (now - silentFrom) / 1000 : audio.currentTime;
      light(t);
      if (silentFrom && t > times.at(-1) + 1.4) return finish();
      setTimeout(() => tick(performance.now()), 60);
    };
    tick(asked);
  });
}
const hush = () => { run++; audio.pause(); delete stage.dataset.talk; };
const tell = text => { $('live').textContent = text; };

function words(el, text) {
  el.replaceChildren(...wordsOf(text).flatMap(w => {
    const s = document.createElement('span');
    s.textContent = w;
    return [s, ' ']; // المسافة خارج الكلمة حتى ينكسر السطر بينهما
  }));
  return [...el.querySelectorAll('span')];
}
/** زرّ يعمل باللمس وبلوحة المفاتيح، ولو كان رسمًا. */
function press(el, fn) {
  el.addEventListener('click', fn);
  if (el.tagName !== 'BUTTON') el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); fn(); } });
}
async function praise() { next.classList.add('ready'); tell(PRAISE.text); await speak(PRAISE.id); }

function setupCount() {
  const stars = [...stage.querySelectorAll('.count')];
  let n = 0;
  stars.forEach((s, i) => {
    s.setAttribute('tabindex', '0');
    s.setAttribute('aria-label', `نجمة ${i + 1}`);
    press(s, () => {
      if (s.classList.contains('on')) return;
      s.classList.add('on');
      s.querySelector('.num').textContent = ++n;
      tell(String(n));
      if (n === STARS_TO_COUNT) praise();
    });
  });
}
function setupClimb() {
  const climber = $('climber'), goal = $('goal');
  let rung = 0, got = false;
  const up = () => {
    if (rung < RUNGS) climber.style.transform = `translateY(${-70 * ++rung}px)`;
    if (rung === RUNGS) goal.setAttribute('tabindex', '0');
  };
  press($('ladder'), up);
  press(climber, up);
  press(goal, () => {
    if (rung < RUNGS) return up();
    if (got) return;
    got = true;
    goal.style.transform = 'translate(-6px, 14px)';
    praise();
  });
}
function setupQuiz(step) {
  const order = step.shown ?? step.options.map((_, i) => i);
  let done = 0, over = false;
  options.replaceChildren(...order.map(i => {
    const o = step.options[i], b = document.createElement('button');
    b.className = 'opt';
    b.dataset.option = i;
    b.innerHTML = (o.pic ? pic(o.pic) : '') + `<span>${o.label}</span>`;
    b.onclick = () => {
      if (over || b.classList.contains('right')) return;
      const result = choose(step, i, done);
      b.classList.remove('wrong');
      if (result === 'wrong') {
        void b.offsetWidth; // يعيد الاهتزاز إن اختيرت مرة ثانية
        b.classList.add('wrong');
        tell(RETRY.text);
        return void speak(RETRY.id);
      }
      done++;
      b.classList.add('right');
      b.insertAdjacentHTML('beforeend', `<b class="mark">${step.quiz === 'order' ? done : '<svg class="ico" style="margin-top:8px" viewBox="0 0 24 24" aria-label="صحيح"><path d="m5 13 5 5 9-11"/></svg>'}</b>`);
      options.querySelectorAll('.wrong').forEach(x => x.classList.remove('wrong'));
      if (result === 'done') { over = true; praise(); }
    };
    return b;
  }));
}
function setupRate() {
  rate.replaceChildren(...[1, 2, 3].map(n => {
    const b = document.createElement('button');
    b.setAttribute('aria-label', `${n} من 3`);
    b.innerHTML = pic('star');
    b.onclick = () => { [...rate.children].forEach((x, i) => x.classList.toggle('on', i < n)); praise(); };
    return b;
  }));
}

async function play() {
  const step = STEPS[at];
  next.classList.remove('ready');
  const spoken = step.text ? [...line.querySelectorAll('span')] : [];
  if (step.text) {
    tell(`${SPEAKERS[step.who]}: ${step.text}`);
    stage.dataset.talk = step.who;
    if (!await speak(step.id, spoken)) return;
    const mine = run;
    await wait(700);
    if (mine !== run) return;
  }
  ask.hidden = false;
  tell(step.ask.text);
  if (await speak(step.ask.id) && !step.quiz && !['count', 'climb', 'rate'].includes(step.ask.do)) next.classList.add('ready');
}

function show(i) {
  hush();
  at = i;
  const step = STEPS[at];
  document.body.classList.toggle('quiz', !!step.quiz);
  $('scene').innerHTML = step.scene ? scene(step.scene) : '';
  options.hidden = !step.quiz;
  rate.hidden = step.ask.do !== 'rate';
  $('who').hidden = !step.text || step.scene === 'title';
  $('who').textContent = SPEAKERS[step.who] ?? '';
  $('who').dataset.who = step.who ?? '';
  words(line, step.text ?? '');
  line.hidden = !step.text;
  ask.innerHTML = (step.quiz ? '' : icon(step.ask.do)) + `<span>${step.ask.text}</span>`;
  ask.hidden = !!step.text;
  if (step.quiz) setupQuiz(step);
  if (step.ask.do === 'count') setupCount();
  if (step.ask.do === 'climb') setupClimb();
  if (step.ask.do === 'rate') setupRate();
  $('back').disabled = at === 0;
  next.querySelector('span').textContent = at === STEPS.length - 1 ? 'من البداية' : 'التالي';
  $('bar').firstElementChild.style.width = `${(at + 1) / STEPS.length * 100}%`;
}
const go = i => { $('start').hidden = true; show(i); play(); };
const forward = () => $('start').hidden ? go((at + 1) % STEPS.length) : go(0);

$('start').onclick = () => go(0);
next.onclick = forward;
$('back').onclick = () => at && go(at - 1);
$('again').onclick = () => { if (!$('start').hidden) return go(0); hush(); play(); };
addEventListener('keydown', e => { if (e.key === 'ArrowLeft') forward(); if (e.key === 'ArrowRight' && at) go(at - 1); });
document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });

show(0);
