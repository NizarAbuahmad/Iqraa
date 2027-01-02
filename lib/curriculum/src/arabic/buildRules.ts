import { shuffled, tanweenForms } from './build.ts';
import type { RuleItem, RulePick, RuleRow, TanweenMark } from './types.ts';

const TANWEEN_NAME: Record<TanweenMark, string> = {
  damma: 'تَنْوِينُ الضَّمِّ', fatha: 'تَنْوِينُ الْفَتْحِ', kasra: 'تَنْوِينُ الْكَسْرِ',
};

type Shape = { prompt: string; canonical: string[]; answer: number; say?: string; sayChoices: boolean };

/** For spellings every item would otherwise file the right word first, and the id-driven order then alternates by
 *  position; this fixed pattern breaks that so the answer is not a predictable button (arabicGrade2.test.ts). */
const SPELL_WRONG_FIRST = [false, false, true, true, false, false];

function shapeOf(item: RuleItem, k: number): Shape {
  switch (item.family) {
    case 'lam':
      return { prompt: `اللَّامُ فِي «${item.word}»`, canonical: ['شَمْسِيَّةٌ', 'قَمَرِيَّةٌ'], answer: item.answer === 'sun' ? 0 : 1, say: item.word, sayChoices: false };
    case 'this':
      return { prompt: `_____ ${item.noun}`, canonical: ['هَذَا', 'هَذِهِ'], answer: item.answer === 'm' ? 0 : 1, say: item.noun, sayChoices: false };
    case 'hamza':
      return { prompt: `نَوْعُ الْهَمْزَةِ فِي «${item.word}»`, canonical: ['هَمْزَةُ وَصْلٍ', 'هَمْزَةُ قَطْعٍ'], answer: item.answer === 'wasl' ? 0 : 1, say: item.word, sayChoices: false };
    case 'spell':
      // The two spellings sound the same (except ة/ه, where the clip of the right word gives a hint), so only the
      // right word is spoken, once, as the prompt's clip.
      return { prompt: 'اخْتَرِ الْكِتَابَةَ الصَّحِيحَةَ', canonical: SPELL_WRONG_FIRST[k % 6] ? [item.wrong, item.right] : [item.right, item.wrong], answer: SPELL_WRONG_FIRST[k % 6] ? 1 : 0, say: item.right, sayChoices: false };
    case 'tanween': {
      const f = tanweenForms(item.stem);
      return {
        prompt: `اخْتَرِ الْكَلِمَةَ الَّتِي فِيهَا ${TANWEEN_NAME[item.mark]}`,
        canonical: [f.damma, f.fatha, f.kasra],
        answer: (['damma', 'fatha', 'kasra'] as const).indexOf(item.mark),
        sayChoices: true,
      };
    }
    case 'punct':
      return { prompt: item.sentence, canonical: ['،', '!'], answer: item.answer === 'comma' ? 0 : 1, sayChoices: false };
  }
}

/** Exactly six `rule-pick` activities for a rule row, one per item, in the row's order. */
export function buildRuleActivities(row: RuleRow): RulePick[] {
  return row.items.map((item, k) => {
    const id = `g2-${row.key}-rule-pick-${k + 1}`;
    const s = shapeOf(item, k);
    const sh = shuffled(id, s.canonical, s.answer);
    return {
      id, lessonId: row.lessonId, kind: 'rule-pick' as const, family: row.family, reminder: row.reminder,
      prompt: s.prompt, choices: sh.choices, answer: sh.answer, ...(s.say ? { say: s.say } : {}), sayChoices: s.sayChoices,
    };
  });
}
