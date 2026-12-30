import { LEVELS, SEATS, startLevel, seated, isFull, isCleared, board, canStillClear } from './rules.js';

const $ = id => document.getElementById(id);
const ASK = 'كم مقعدًا فارغًا؟ اضغط المجموعة التي تملأ الحافلة';
const FACES = ['👧', '👦', '🧒'];
let state, history;
const found = new Set();

function load(level) {
  state = startLevel(level); history = [];  $('say').textContent = ASK;
  render();
}

// fresh = كم طفلًا ركب للتو، لتحريكهم وحدهم
function render(fresh = 0) {
  const bus = state.buses[0];
  const n = seated(bus);
  $('seats').innerHTML = Array.from({ length: SEATS }, (_, s) => {
    if (s >= n) return '<div class="seat empty"></div>';
    const late = s - (n - fresh);
    return `<div class="seat${s < bus.start ? '' : ' new'}"><span${late >= 0 ? ` style="animation-delay:${late * .09}s"` : ' style="animation:none"'}>${FACES[s % 3]}</span></div>`;
  }).join('');
  const parts = [bus.start, ...bus.riders].filter((x, i) => x > 0 || i === 0);
  $('sum').innerHTML = parts.map(p => `<span>${p}</span><span>+</span>`).join('').replace(/<span>\+<\/span>$/, '')
    + (isFull(bus) ? '' : '<span>+</span><i>?</i>') + `<span>=</span><span>${SEATS}</span>`;
  $('groups').replaceChildren(...(isFull(bus) ? [] : state.groups.flatMap((g, i) => {
    if (g.used) return [];
    const el = document.createElement('button');
    el.className = 'group';
    el.setAttribute('aria-label', `مجموعة من ${g.n}`);
    el.innerHTML = `<span class="kids" style="--n:${Math.min(g.n, 4)}">${Array.from({ length: g.n }, (_, k) => `<span>${FACES[k % 3]}</span>`).join('')}</span><b>${g.n}</b>`;
    el.onclick = () => choose(i, el);
    return [el];
  })));
  $('bus').className = isFull(bus) ? 'go' : '';
  $('stars').innerHTML = LEVELS.map((_, i) => i < state.level || (i === state.level && isCleared(state)) ? '<b>★</b>' : '☆').join('');
  $('undo').disabled = !history.length || isCleared(state);
  $('next').hidden = !isCleared(state);
}

function choose(groupIndex, el) {
  const n = state.groups[groupIndex].n;
  const { result, state: next } = board(state, 0, groupIndex);
  if (result === 'too-many') {
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    $('say').textContent = `${n} أكثر من المقاعد الفارغة. عُدَّها مرة ثانية`;
    return;
  }
  if (result !== 'boarded') return;
  history.push(state);
  state = next;
  const bus = state.buses[0];
  if (isFull(bus)) {
    found.add(`${[bus.start, ...bus.riders].filter(x => x > 0).join(' + ')} = 10`);
    $('say').textContent = 'امتلأت الحافلة! كوّنت العدد 10 🎉';
  } else if (!canStillClear(state)) {
    $('say').textContent = 'لن تمتلئ بهذه المجموعات. اضغط ↩ وجرّب غيرها';
  } else {
    $('say').textContent = 'بقيت مقاعد فارغة. اختر مجموعة أخرى';
  }
  render(n);
}

$('undo').onclick = () => {
  if (!history.length) return;
  state = history.pop();  $('say').textContent = ASK;
  render();
};
function restart() {
  found.clear();
  $('end').hidden = true;
  $('play').style.display = 'contents';
  $('say').hidden = false;
  load(0);
}
$('reset').onclick = () => $('end').hidden ? load(state.level) : restart();
$('next').onclick = () => {
  if (state.level + 1 < LEVELS.length) return load(state.level + 1);
  $('play').style.display = 'none';
  $('say').hidden = true;
  $('found').innerHTML = [...found].map(s => `<li>${s}</li>`).join('');
  $('end').hidden = false;
};
$('again').onclick = restart;
load(0);
