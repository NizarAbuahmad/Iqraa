// The audio clip plan: one slug per spoken string. Pure data, no platform imports.
import type { AnyArabicActivity } from './types.ts';
import { ARABIC_ALL_ACTIVITIES, ARABIC_ROWS } from './letters.ts';

export const ARABIC_AUDIO_PREFIX = 'arabic-audio';

export type Clip = { slug: string; text: string; kind: 'letter' | 'syllable' | 'word' };

/** 'a' + 8 hex digits of the 32-bit FNV-1a hash of the exact (vowelled) text. */
export function audioSlug(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return 'a' + (h >>> 0).toString(16).padStart(8, '0');
}

const tanweenLessons = new Set(ARABIC_ROWS.filter(r => r.kind === 'tanween').map(r => r.lessonId));

type Spoken = { text: string; kind: Clip['kind'] };

function spoken(a: AnyArabicActivity): Spoken[] {
  switch (a.kind) {
    case 'letter-find':
      return [{ text: a.name, kind: 'letter' }];
    case 'position':
      return [{ text: a.name, kind: 'letter' }, { text: a.word, kind: 'word' }];
    case 'word-pick':
      return [{ text: a.name, kind: 'letter' }, ...a.choices.map(text => ({ text, kind: 'word' as const }))];
    case 'shadda-pick':
      return a.choices.map(text => ({ text, kind: 'word' as const }));
    case 'syllable': {
      const kind = tanweenLessons.has(a.lessonId) ? 'word' : 'syllable';
      return a.choices.map(text => ({ text, kind }));
    }
    case 'rule-pick': {
      const out: Spoken[] = [];
      if (a.say) out.push({ text: a.say, kind: 'word' });
      if (a.sayChoices) out.push(...a.choices.map(text => ({ text, kind: 'word' as const })));
      return out;
    }
  }
}

/** Slugs this activity may speak (letter name, syllable choices, words). */
export function clipsForActivity(a: AnyArabicActivity): string[] {
  return spoken(a).map(s => audioSlug(s.text));
}

function buildPlan(): readonly Clip[] {
  const bySlug = new Map<string, Clip>();
  for (const a of ARABIC_ALL_ACTIVITIES) {
    for (const s of spoken(a)) {
      const slug = audioSlug(s.text);
      const have = bySlug.get(slug);
      if (have && have.text !== s.text) {
        throw new Error(`audio slug collision: ${slug} for «${have.text}» and «${s.text}»`);
      }
      if (!have) bySlug.set(slug, { slug, text: s.text, kind: s.kind });
    }
  }
  return [...bySlug.values()].sort((x, y) => (x.slug < y.slug ? -1 : x.slug > y.slug ? 1 : 0));
}

export const ARABIC_AUDIO_PLAN: readonly Clip[] = buildPlan();

/** Slugs spoken by the activities of one lesson. */
export function clipsForLesson(lessonId: string): string[] {
  return Array.from(new Set(
    ARABIC_ALL_ACTIVITIES.filter(a => a.lessonId === lessonId).flatMap(clipsForActivity),
  ));
}
