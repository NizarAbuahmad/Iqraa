/** A leaf (imports nothing): the one place a bare-number answer key is read, shared by every kind's agreement check. */
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const latinDigits = (s: string) => s.replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));

/** «١٣٠°», «x = 15», «130» → the one number the answer is, or null when it is words. */
export function numberIn(answer: string): number | null {
  const t = latinDigits(answer).replace(/[°\s]/g, '').replace(/^[xXس]=/, '');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
