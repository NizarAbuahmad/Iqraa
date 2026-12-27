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
