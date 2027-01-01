/**
 * Cuts a text node at its left-to-right isolates (LRI … PDI), so the PDF capture
 * can give each its own `dir="ltr"` element. html2canvas draws word by word with
 * the element's direction and never sees the isolate characters, so in an Arabic
 * page «C(s)» was painted «C)s(».
 */
export function splitIsolates(text: string): { text: string; ltr: boolean }[] {
  const parts: { text: string; ltr: boolean }[] = [];
  let depth = 0;
  let from = 0;
  const cut = (to: number, ltr: boolean) => {
    if (to > from) parts.push({ text: text.slice(from, to), ltr });
    from = to;
  };
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\u2066') {
      if (depth === 0) cut(i, false);
      depth += 1;
    } else if (text[i] === '\u2069' && depth > 0) {
      depth -= 1;
      if (depth === 0) cut(i + 1, true);
    }
  }
  cut(text.length, depth > 0);
  return parts;
}
