import {
  FATHA, DAMMA, KASRA, SHADDA, TANWEEN_DAMMA, TANWEEN_FATHA, TANWEEN_KASRA,
  type ArabicActivity, type LetterRow, type Pos, type Row, type ShaddaRow, type TanweenRow,
} from './types.ts';

const POSITIONS: Pos[] = ['initial', 'medial', 'final'];

/** Strips harakat, tanween, shadda, sukun, dagger alif and tatweel; folds أ إ آ to ا. */
export function bare(s: string): string {
  return s
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآ]/g, 'ا');
}

/** A deterministic permutation of 0..n-1: indices sorted by an FNV-1a hash of `${id}:${i}`. */
export function orderFor(id: string, n: number): number[] {
  const hash = (s: string): number => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  };
  return Array.from({ length: n }, (_, i) => i)
    .map(i => ({ i, h: hash(`${id}:${i}`) }))
    .sort((a, b) => a.h - b.h || a.i - b.i)
    .map(x => x.i);
}

/** Permutes `canonical` by orderFor and returns the new index of `answer`. */
export function shuffled<T>(id: string, canonical: T[], answer: number): { choices: T[]; answer: number } {
  const order = orderFor(id, canonical.length);
  return { choices: order.map(i => canonical[i]!), answer: order.indexOf(answer) };
}

// Number of dots on a letter, to prefer look-alike distractors from the same family.
const DOTS: Record<string, number> = {
  'ب': 1, 'ت': 2, 'ث': 3, 'ج': 1, 'خ': 1, 'ذ': 1, 'ز': 1, 'ش': 3, 'ض': 1, 'ظ': 1,
  'غ': 1, 'ف': 1, 'ق': 2, 'ن': 1, 'ي': 2, 'ى': 0, 'ة': 2,
};
const dotsOf = (g: string): number => DOTS[bare(g).replace(/ـ/g, '')] ?? 0;

type Cand = { rowKey: string; text: string; dots: number };

/** Picks up to `need` distractors, one per row, preferring the key's dot family. */
function pickDistractors(id: string, cands: Cand[], keyDots: number, need: number, exclude: Set<string>): string[] {
  const order = orderFor(id, cands.length).map(i => cands[i]!);
  const sorted = [...order.filter(c => c.dots === keyDots), ...order.filter(c => c.dots !== keyDots)];
  const usedRows = new Set<string>();
  const out: string[] = [];
  for (const c of sorted) {
    if (out.length >= need) break;
    if (usedRows.has(c.rowKey) || exclude.has(c.text) || out.includes(c.text)) continue;
    usedRows.add(c.rowKey);
    out.push(c.text);
  }
  return out;
}

/** Units 1-5 are semester 1, unit 6 onward semester 2 (a row key is `u<unit>_l<lesson>`). */
const semesterOf = (key: string): 1 | 2 => (Number(/^u(\d+)_/.exec(key)?.[1] ?? 0) >= 6 ? 2 : 1);

const contextual = (r: LetterRow): string => r.forms.initial ?? r.forms.final;

function letterActivities(row: LetterRow, rows: readonly Row[]): ArabicActivity[] {
  const at = rows.findIndex(r => r.key === row.key);
  const taught = (at < 0 ? rows : rows.slice(0, at + 1)).filter((r): r is LetterRow => r.kind === 'letter');
  const others = taught.filter(r => r.key !== row.key);
  const out: ArabicActivity[] = [];
  const count: Record<string, number> = {};
  const nextId = (kind: string): string => {
    count[kind] = (count[kind] ?? 0) + 1;
    return `g1-${row.key}-${kind}-${count[kind]}`;
  };

  const find = (form: 'isolated' | 'contextual'): boolean => {
    const id = nextId('letter-find');
    const target = form === 'isolated' ? row.forms.isolated : contextual(row);
    const cands: Cand[] = [];
    for (const r of others) {
      if (form === 'isolated') {
        for (const g of [r.glyph, ...(r.alts ?? [])]) cands.push({ rowKey: r.key, text: g, dots: dotsOf(g) });
      } else {
        cands.push({ rowKey: r.key, text: contextual(r), dots: dotsOf(r.glyph) });
      }
    }
    // The target itself is never a distractor.
    const exclude = new Set<string>([target, row.glyph]);
    const need = Math.min(3, cands.length + 1) - 1;
    const distractors = pickDistractors(id, cands, dotsOf(row.glyph), need, exclude);
    // A row's own alts (ى beside ا) are the same letter taught here, never a wrong choice. With no earlier
    // taught letter there is nothing to offer, so the caller swaps this item for a word or position one.
    if (distractors.length === 0) { count['letter-find']!--; return false; }
    const s = shuffled(id, [target, ...distractors], 0);
    out.push({ id, lessonId: row.lessonId, kind: 'letter-find', name: row.name, form, choices: s.choices, answer: s.answer });
    return true;
  };

  const letters = [row.glyph, ...(row.alts ?? [])].map(bare);
  const lacksLetter = (w: string): boolean => !letters.some(l => bare(w).includes(l));
  // Only words of this semester or an earlier one: semester 1 lessons were reviewed and voiced before
  // semester 2 existed, and must never show a word of a lesson the child has not met.
  const sem = semesterOf(row.key);
  const pool = Array.from(new Set(
    rows.filter((r): r is LetterRow => r.kind === 'letter' && semesterOf(r.key) <= sem).flatMap(r => r.words.map(w => w.text)),
  )).filter(lacksLetter);

  let wordsUsed = 0;
  const wordPick = (): void => {
    const id = nextId('word-pick');
    const target = row.words[wordsUsed % Math.max(1, row.words.length)]?.text;
    wordsUsed++;
    if (target === undefined) return;
    const distractors = pickDistractors(
      id, pool.map((t, i) => ({ rowKey: String(i), text: t, dots: 0 })), 0, Math.min(3, pool.length + 1) - 1, new Set([target]),
    );
    const s = shuffled(id, [target, ...distractors], 0);
    out.push({ id, lessonId: row.lessonId, kind: 'word-pick', name: row.name, choices: s.choices, answer: s.answer });
  };

  const distinctPos = new Set(row.words.map(w => w.pos)).size;
  let positionUsed = 0;
  const position = (): void => {
    const w = row.words[positionUsed++]!;
    const id = nextId('position');
    out.push({
      id, lessonId: row.lessonId, kind: 'position', name: row.name, word: w.text,
      choices: [...POSITIONS], answer: POSITIONS.indexOf(w.pos),
    });
  };
  const wordOrPosition = (): void => {
    if (distinctPos >= 2 && positionUsed < row.words.length) position();
    else wordPick();
  };

  const syllable = (ask: 'fatha' | 'damma' | 'kasra'): void => {
    const id = nextId('syllable');
    const marks = { fatha: FATHA, damma: DAMMA, kasra: KASRA };
    const canonical = [FATHA, DAMMA, KASRA].map(m => row.glyph + m);
    const s = shuffled(id, canonical, canonical.indexOf(row.glyph + marks[ask]));
    out.push({ id, lessonId: row.lessonId, kind: 'syllable', ask, choices: s.choices, answer: s.answer });
  };

  if (!find('isolated')) wordOrPosition();
  if (!find('contextual')) wordOrPosition();
  wordOrPosition();
  wordPick();
  if (row.syllables) {
    syllable('fatha');
    syllable('damma');
  } else {
    wordOrPosition();
    wordOrPosition();
  }
  return out;
}

export function tanweenForms(stem: string): Record<TanweenRow['mark'], string> {
  const alif = stem.endsWith('ا') ? '' : 'ا';
  return {
    damma: stem + TANWEEN_DAMMA,
    fatha: stem + TANWEEN_FATHA + alif,
    kasra: stem + TANWEEN_KASRA,
  };
}

function tanweenActivities(row: TanweenRow): ArabicActivity[] {
  return row.stems.slice(0, 6).map((stem, k) => {
    const id = `g1-${row.key}-syllable-${k + 1}`;
    const f = tanweenForms(stem);
    const canonical = [f.damma, f.fatha, f.kasra];
    const answer = (['damma', 'fatha', 'kasra'] as const).indexOf(row.mark);
    const s = shuffled(id, canonical, answer);
    return { id, lessonId: row.lessonId, kind: 'syllable' as const, ask: row.mark, choices: s.choices, answer: s.answer };
  });
}

function shaddaActivities(row: ShaddaRow, rows: readonly Row[]): ArabicActivity[] {
  const at = rows.findIndex(r => r.key === row.key);
  const taught = at < 0 ? rows : rows.slice(0, at);
  const pool = Array.from(new Set(
    taught.flatMap(r => (r.kind === 'letter' ? r.words.map(w => w.text) : [])),
  )).filter(w => !w.includes(SHADDA));
  return row.words.slice(0, 6).map((word, k) => {
    const id = `g1-${row.key}-shadda-pick-${k + 1}`;
    const picks = orderFor(id, pool.length).slice(0, 2).map(i => pool[i]!);
    const s = shuffled(id, [word, ...picks], 0);
    return { id, lessonId: row.lessonId, kind: 'shadda-pick' as const, choices: s.choices, answer: s.answer };
  });
}

/** Exactly six activities for a row; `rows` is the whole table in teaching order. */
export function buildActivities(row: Row, rows: readonly Row[]): ArabicActivity[] {
  if (row.kind === 'shadda') return shaddaActivities(row, rows);
  return row.kind === 'tanween' ? tanweenActivities(row) : letterActivities(row, rows);
}
