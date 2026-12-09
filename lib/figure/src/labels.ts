// U+0640 (tatweel) sits inside ء-ي; it is a stretch mark, not a letter, so it is left out.
export const LABEL = /^[A-Za-zء-غف-ي]{1,3}[0-9]?['′]?$/u;
// Short number words: a label of one would hand the answer over. Longer ones
// already fail the three-letter cap.
const NUMBER_WORDS = new Set([
  'one', 'two', 'six', 'ten',
  'صفر', 'ستة', 'سبع', 'تسع', 'عشر', 'خمس', 'ثمن', 'ثلث', 'ربع', 'نصف', 'مئة', 'ألف', 'الف',
]);
const isNumberWord = (label: string): boolean => NUMBER_WORDS.has(label.replace(/[0-9'′]+$/u, '').toLowerCase());

export type Rec = Record<string, unknown>;
export const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const isLabel = (v: unknown): v is string => typeof v === 'string' && LABEL.test(v) && !isNumberWord(v);
