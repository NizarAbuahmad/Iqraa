// The Islamic corner's audio clip plan: one slug per spoken string. Pure data, no platform imports.
import type { Clip } from '../arabic/audioPlan.ts';
import { ISLAMIC_ACTIVITIES } from './lessons.ts';
import type { IslamicActivity } from './types.ts';

export const ISLAMIC_AUDIO_PREFIX = 'islamic-audio';

/** 'i' + 8 hex digits of the 32-bit FNV-1a hash of the exact (vowelled) text. */
export function islamicSlug(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return 'i' + (h >>> 0).toString(16).padStart(8, '0');
}

function spoken(a: IslamicActivity): string[] {
  switch (a.kind) {
    case 'clause-lesson':
      return [a.clause, ...a.choices];
    case 'lesson-clause':
      return [a.title, ...a.choices];
    case 'cloze':
      return [a.clause, ...a.choices];
    case 'order':
      return [...a.steps];
  }
}

/** Slugs this activity may speak, in the order it speaks them. */
export function islamicClipsForActivity(a: IslamicActivity): string[] {
  return spoken(a).map(islamicSlug);
}

function buildPlan(): readonly Clip[] {
  const bySlug = new Map<string, Clip>();
  for (const a of ISLAMIC_ACTIVITIES) {
    for (const text of spoken(a)) {
      const slug = islamicSlug(text);
      const have = bySlug.get(slug);
      if (have && have.text !== text) throw new Error(`audio slug collision: ${slug} for «${have.text}» and «${text}»`);
      if (!have) bySlug.set(slug, { slug, text, kind: 'word' });
    }
  }
  return [...bySlug.values()].sort((x, y) => (x.slug < y.slug ? -1 : x.slug > y.slug ? 1 : 0));
}

export const ISLAMIC_AUDIO_PLAN: readonly Clip[] = buildPlan();

/** Slugs spoken by the activities of one lesson. */
export function islamicClipsForLesson(lessonId: string): string[] {
  return Array.from(new Set(ISLAMIC_ACTIVITIES.filter(a => a.lessonId === lessonId).flatMap(islamicClipsForActivity)));
}
