// قواعد «مصنع العشرات»: كل 10 آحاد تتجمع في عشرة واحدة (كتاب الطالب ص 30).
// الأعداد من أمثلة الدرس وأسئلته. words: السؤال بالمنزلتين بدل العدد (ص 31، سؤال 5).
export const LEVELS = [
  { n: 16 }, { n: 33 }, { n: 45 }, { n: 26 },
  { n: 68, words: true }, { n: 15 }, { n: 39 }, { n: 38 },
];

export const empty = { tens: 0, ones: 0 };
export const value = s => s.tens * 10 + s.ones;

/** kind: 'ten' أو 'one'. عند الآحاد العاشر تتكوّن عشرة (bundled). */
export function add(s, kind) {
  const next = value(s) + (kind === 'ten' ? 10 : 1);
  if (next > 99) return { ...s, bundled: false };
  return { tens: Math.floor(next / 10), ones: next % 10, bundled: kind === 'one' && s.ones === 9 };
}

export function remove(s, kind) {
  const k = kind === 'ten' ? 'tens' : 'ones';
  return s[k] ? { ...s, [k]: s[k] - 1, bundled: false } : s;
}
