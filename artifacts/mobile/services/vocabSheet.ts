/**
 * «ورقة المفردات»: a word search or missing-letters exercise made from the
 * words a teacher picked. No model and no network — the same words and seed
 * always give the same sheet. Pure, so `node --test` can load it.
 */
export interface SheetWord {
  en: string;
  /** Arabic meaning, or '' for a word the teacher typed. */
  ar: string;
}

export const MIN_SHEET_WORDS = 4;
export const MAX_SHEET_WORDS = 10;
/** Longest run of letters a grid holds and still prints readably on A4. */
const MAX_GRID_LETTERS = 18;
const MIN_GRID = 8;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const gridLetters = (en: string): string => en.toUpperCase().replace(/[^A-Z]/g, '');

/** Whether a word can go in a grid at all. */
export const fitsSheet = (en: string): boolean => {
  const n = gridLetters(en).length;
  return n >= 2 && n <= MAX_GRID_LETTERS;
};

/** Typed words: English only, since anything else has no place in the grid. */
export function parseCustomWords(text: string): string[] {
  return text
    .split(/[\n,،;؛]+/)
    .map(w => w.replace(/\s+/g, ' ').trim())
    .filter(w => /^[A-Za-z][A-Za-z '’-]*$/.test(w) && fitsSheet(w));
}

/** The words that go on the sheet: placeable, once each, at most ten. */
export function usableWords(words: readonly SheetWord[]): SheetWord[] {
  const seen = new Set<string>();
  return words
    .filter(w => {
      const key = gridLetters(w.en);
      if (!fitsSheet(w.en) || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_SHEET_WORDS);
}

function rngFrom(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export interface Placement extends SheetWord {
  row: number;
  col: number;
  dr: -1 | 0 | 1;
  dc: 0 | 1;
}

export interface WordSearch {
  grid: string[][];
  placements: Placement[];
}

/** Every direction reads left to right or downwards: nothing is written backwards. */
const STRAIGHT = [[0, 1], [1, 0]] as const;
const DIAGONAL = [[0, 1], [1, 0], [1, 1], [-1, 1]] as const;

function tryPlace(
  words: readonly SheetWord[], size: number, dirs: readonly (readonly [-1 | 0 | 1, 0 | 1])[], rng: () => number,
): WordSearch | null {
  const grid: string[][] = Array.from({ length: size }, () => Array<string>(size).fill(''));
  const placements: Placement[] = [];
  const longestFirst = [...words].sort((a, b) => gridLetters(b.en).length - gridLetters(a.en).length);
  for (const word of longestFirst) {
    const letters = gridLetters(word.en);
    const spots: { row: number; col: number; dr: -1 | 0 | 1; dc: 0 | 1 }[] = [];
    for (const [dr, dc] of dirs) {
      for (let row = 0; row < size; row++) {
        for (let col = 0; col < size; col++) {
          const endRow = row + dr * (letters.length - 1);
          const endCol = col + dc * (letters.length - 1);
          if (endRow < 0 || endRow >= size || endCol >= size) continue;
          if ([...letters].every((ch, i) => {
            const cell = grid[row + dr * i]![col + dc * i];
            return cell === '' || cell === ch;
          })) spots.push({ row, col, dr, dc });
        }
      }
    }
    if (!spots.length) return null;
    // Pick a direction first, so a long diagonal is as likely as a row.
    const open = shuffled(dirs.filter(([dr, dc]) => spots.some(s => s.dr === dr && s.dc === dc)), rng)[0]!;
    const spot = shuffled(spots.filter(s => s.dr === open[0] && s.dc === open[1]), rng)[0]!;
    [...letters].forEach((ch, i) => { grid[spot.row + spot.dr * i]![spot.col + spot.dc * i] = ch; });
    placements.push({ ...word, ...spot });
  }
  for (const row of grid) {
    for (let c = 0; c < row.length; c++) if (!row[c]) row[c] = ALPHABET[Math.floor(rng() * 26)]!;
  }
  // The key and the word list read in the order the teacher picked.
  placements.sort((a, b) => words.findIndex(w => w.en === a.en) - words.findIndex(w => w.en === b.en));
  return { grid, placements };
}

export function buildWordSearch(
  words: readonly SheetWord[], { diagonal, seed }: { diagonal: boolean; seed: number },
): WordSearch {
  const list = usableWords(words);
  const rng = rngFrom(seed);
  const lengths = list.map(w => gridLetters(w.en).length);
  const total = lengths.reduce((a, b) => a + b, 0);
  let size = Math.max(MIN_GRID, ...lengths, Math.ceil(Math.sqrt(total * 2)));
  // Ten words of 18 letters fit ten rows of an 18-grid, so this ends.
  for (;; size++) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const made = tryPlace(list, size, diagonal ? DIAGONAL : STRAIGHT, rng);
      if (made) return made;
    }
  }
}

export interface MissingItem extends SheetWord {
  /** `en` with about half of its letters as `_`; the first letter and spaces stay. */
  masked: string;
}

export function buildMissingLetters(words: readonly SheetWord[], seed: number): MissingItem[] {
  const rng = rngFrom(seed);
  return usableWords(words).map(word => {
    const chars = [...word.en];
    const open = chars.map((ch, i) => (i > 0 && /[A-Za-z]/.test(ch) ? i : -1)).filter(i => i >= 0);
    const count = Math.max(1, Math.floor(gridLetters(word.en).length / 2));
    for (const i of shuffled(open, rng).slice(0, count)) chars[i] = '_';
    return { ...word, masked: chars.join('') };
  });
}
