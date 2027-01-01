import { LEVELS, sign, word, hint } from './rules.js';

const $ = id => document.getElementById(id);
const ASK = 'التمساح يأكل العدد الأكبر. اختر الرمز المناسب';
let level, solved;

const model = n => '<div class="model">'
  + '<span class="rod"></span>'.repeat(Math.floor(n / 10))
  + '<span class="cube"></span>'.repeat(n % 10) + '</div>';

function load(i) {
  level = i; solved = false;
  $('say').textContent = ASK;
  render();
}

function render() {
  const { a, b, cubes } = LEVELS[level];
  for (const [id, n] of [['a', a], ['b', b]]) $(id).innerHTML = `<b>${n}</b>${cubes ? model(n) : ''}`;
  $('mouth').textContent = solved ? sign(a, b) : '?';
  $('choices').replaceChildren(...(solved ? [] : ['<', '=', '>'].map(s => {
    const el = document.createElement('button');
    el.setAttribute('aria-label', word(s));
    el.innerHTML = `<span></span><small>${word(s)}</small>`;
    el.firstChild.textContent = s;
    el.onclick = () => choose(s);
    return el;
  })));
  $('stars').innerHTML = LEVELS.map((_, i) => i < level || (i === level && solved) ? '<b>★</b>' : '☆').join('');
  $('undo').disabled = !level;
  $('next').hidden = !solved;
}

function choose(s) {
  const { a, b } = LEVELS[level];
  if (s !== sign(a, b)) {
    $('say').textContent = hint(a, b);
    const p = $('pair');
    p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake');
    return;
  }
  solved = true;
  $('say').textContent = `أحسنت! ${a} ${word(s)} ${b}`;
  render();
}

$('undo').onclick = () => load(level - 1);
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
  $('found').innerHTML = LEVELS.map(({ a, b }) => `<li dir="ltr">${a} ${sign(a, b).replace('<', '&lt;')} ${b}</li>`).join('');
  $('end').hidden = false;
};
$('again').onclick = restart;
load(0);
