import { LEVELS, empty, value, add, remove } from './rules.js';

const $ = id => document.getElementById(id);
const ASK = 'ابنِ العدد: أضف عشرات وآحادًا، ثم اضغط «تحقّق». اضغط القطعة لإزالتها';
let level, state, history, solved;

function load(i) {
  level = i; state = empty; history = []; solved = false;
  $('say').textContent = ASK;
  render();
}

function render() {
  const { n, words } = LEVELS[level];
  $('target').textContent = words ? `العدد الذي عشراته ${Math.floor(n / 10)} وآحاده ${n % 10}` : String(n);
  for (const [id, kind, count, cls] of [['tens', 'ten', state.tens, 'rod'], ['ones', 'one', state.ones, 'cube']]) {
    $(id).replaceChildren(...Array.from({ length: count }, (_, k) => {
      const b = document.createElement('button');
      b.setAttribute('aria-label', kind === 'ten' ? 'أزل عشرة' : 'أزل واحدًا');
      b.innerHTML = `<span class="${cls}"${k === count - 1 ? '' : ' style="animation:none"'}></span>`;
      b.disabled = solved;
      b.onclick = () => change(remove(state, kind));
      return b;
    }));
  }
  $('tc').textContent = state.tens;
  $('oc').textContent = state.ones;
  document.querySelectorAll('.add').forEach(b => { b.disabled = solved; });
  $('stars').innerHTML = LEVELS.map((_, i) => i < level || (i === level && solved) ? '<b>★</b>' : '☆').join('');
  $('undo').disabled = !history.length || solved;
  $('check').hidden = solved;
  $('next').hidden = !solved;
}

function change(next) {
  history.push(state);
  state = next;
  $('say').textContent = next.bundled ? 'صارت 10 آحاد عشرةً واحدة! 🎉' : ASK;
  render();
}

document.querySelectorAll('.add').forEach(b => { b.onclick = () => change(add(state, b.dataset.add)); });

$('check').onclick = () => {
  const { n } = LEVELS[level];
  const v = value(state);
  if (v !== n) {
    $('say').textContent = `صنعت ${v}. ${v < n ? 'تحتاج أكثر' : 'هذا أكثر من المطلوب'}`;
    const t = $('board');
    t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake');
    return;
  }
  solved = true;
  $('say').textContent = `أحسنت! العشرات ${state.tens} والآحاد ${state.ones}: العدد ${n}`;
  render();
};

$('undo').onclick = () => {
  if (!history.length) return;
  state = history.pop(); $('say').textContent = ASK; render();
};
function restart() {
  $('end').hidden = true;
  $('play').style.display = 'contents';
  $('say').hidden = false;
  load(0);
}
$('reset').onclick = () => $('end').hidden ? load(level) : restart();
$('next').onclick = () => {
  if (level + 1 < LEVELS.length) return load(level + 1);
  $('play').style.display = 'none';
  $('say').hidden = true;
  $('found').innerHTML = LEVELS.map(({ n }) => `<li>${n}: العشرات ${Math.floor(n / 10)}، الآحاد ${n % 10}</li>`).join('');
  $('end').hidden = false;
};
$('again').onclick = restart;
load(0);
