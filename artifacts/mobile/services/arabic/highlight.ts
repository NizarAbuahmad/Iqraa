/**
 * Cuts an Arabic word into runs so the target letter can be picked out by style. Pure: no React Native,
 * loadable by `node --test`. The text is only cut, never rewritten.
 */
import { bare } from '@workspace/curriculum/arabic';

// The same range as the one `bare()` strips (tanween, harakat, shadda, sukun U+064B-U+0652, dagger alif U+0670); tatweel is not a mark here.
const MARKS = /[ً-ْٰ]/;

/**
 * A target letter (compared with the builder's own `bare()` rule, so أ إ آ fold to ا) is a hit, with its harakat kept
 * on it. Consecutive hits are merged into one hit run, and consecutive non-hits into one plain run.
 */
export function highlightRuns(word: string, letters: readonly string[]): { text: string; hit: boolean }[] {
  const targets = new Set(letters.map(bare));
  const runs: { text: string; hit: boolean }[] = [];
  const chars = [...word];
  for (let i = 0; i < chars.length; ) {
    let j = i + 1;
    while (j < chars.length && MARKS.test(chars[j])) j++;
    const hit = targets.has(bare(chars[i]));
    const text = chars.slice(i, j).join('');
    const last = runs[runs.length - 1];
    if (last && last.hit === hit) last.text += text;
    else runs.push({ text, hit });
    i = j;
  }
  return runs;
}
