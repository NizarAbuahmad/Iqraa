/**
 * The one line the send sheet shows when a worksheet holds drawing questions:
 * they cannot be answered on a screen, so they are not sent and stay on the
 * printed paper. Pure (no react-native import) so `node --test` loads it, and a
 * leaf so `i18n.ts` can import it without a cycle (same shape as `linkRequests.ts`).
 *
 * Arabic agrees the verb with the count: one «يبقى», two «يبقيان», three to ten
 * and eleven upward a non-human plural / singular, both «يبقى» / «تبقى».
 */
import { arCountPhrase } from './arCount.ts';

/** «سؤال واحد للرسم يبقى على الورق» / «سؤالان للرسم يبقيان على الورق» / «3 أسئلة للرسم تبقى على الورق» / «11 سؤالًا للرسم يبقى على الورق». */
export function arPaperOnlyLine(n: number): string {
  if (n === 1) return 'سؤال واحد للرسم يبقى على الورق';
  if (n === 2) return 'سؤالان للرسم يبقيان على الورق';
  if (n >= 11) return `${n} سؤالًا للرسم يبقى على الورق`;
  return `${arCountPhrase(n, 'سؤال', 'سؤالان', 'أسئلة')} للرسم تبقى على الورق`;
}

/** «1 drawing question stays on paper» / «3 drawing questions stay on paper». */
export function enPaperOnlyLine(n: number): string {
  return n === 1 ? '1 drawing question stays on paper' : `${n} drawing questions stay on paper`;
}
