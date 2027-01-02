// Types and constants for the Arabic-letters corner (Grade 1, semesters 1 and 2: letters, tanween, shadda).

export type Pos = 'initial' | 'medial' | 'final';

export type Word = { text: string; pos: Pos };

export type LetterRow = {
  kind: 'letter';
  key: string;
  lessonId: string;
  glyph: string;
  alts?: string[];
  name: string;
  forms: { isolated: string; initial?: string; medial?: string; final: string };
  words: Word[];
  syllables: boolean;
};

export type TanweenMark = 'damma' | 'fatha' | 'kasra';

export type TanweenRow = {
  kind: 'tanween';
  key: string;
  lessonId: string;
  name: string;
  mark: TanweenMark;
  stems: string[];
};

export type ShaddaRow = { kind: 'shadda'; key: string; lessonId: string; words: string[] };

export type Row = LetterRow | TanweenRow | ShaddaRow;

type Base = { id: string; lessonId: string };

export type LetterFind = Base & {
  kind: 'letter-find';
  name: string;
  form: 'isolated' | 'contextual';
  choices: string[];
  answer: number;
};

export type PositionAsk = Base & {
  kind: 'position';
  name: string;
  word: string;
  choices: Pos[];
  answer: number;
};

export type SyllableAsk = Base & {
  kind: 'syllable';
  ask: 'fatha' | 'damma' | 'kasra';
  choices: string[];
  answer: number;
};

export type WordPick = Base & {
  kind: 'word-pick';
  name: string;
  choices: string[];
  answer: number;
};

export type ShaddaPick = Base & { kind: 'shadda-pick'; choices: string[]; answer: number };

export type ArabicActivity = LetterFind | PositionAsk | SyllableAsk | WordPick | ShaddaPick;

export const FATHA = 'َ';
export const DAMMA = 'ُ';
export const KASRA = 'ِ';
export const TANWEEN_DAMMA = 'ٌ';
export const TANWEEN_FATHA = 'ً';
export const TANWEEN_KASRA = 'ٍ';
export const SHADDA = 'ّ';

// ---- Grade 2: one spelling or grammar rule per «أَكْتُبُ» lesson ----

export type RuleFamily = 'lam' | 'this' | 'hamza' | 'alif-end' | 'ta-ha' | 'alif-silent' | 'tanween' | 'punct';

export type RuleItem =
  | { family: 'lam'; word: string; answer: 'sun' | 'moon' }
  | { family: 'this'; noun: string; answer: 'm' | 'f' }
  | { family: 'hamza'; word: string; answer: 'wasl' | 'qat' }
  | { family: 'spell'; right: string; wrong: string }
  | { family: 'tanween'; stem: string; mark: TanweenMark }
  | { family: 'punct'; sentence: string; answer: 'comma' | 'excl' };

export type RuleRow = {
  kind: 'rule';
  grade: 2;
  key: string;
  lessonId: string;
  family: RuleFamily;
  /** The one-line reminder shown above each question of the lesson. Ours, not the book's. */
  reminder: string;
  items: RuleItem[];
};

export type RulePick = {
  id: string;
  lessonId: string;
  kind: 'rule-pick';
  family: RuleFamily;
  reminder: string;
  prompt: string;
  choices: string[];
  answer: number;
  /** A word worth speaking as the prompt's clip (absent where speech would give nothing). */
  say?: string;
  /** True only when the choices sound different from each other, so a clip on each helps. */
  sayChoices: boolean;
};

export type AnyArabicActivity = ArabicActivity | RulePick;
