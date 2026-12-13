import React from 'react';
import { ARABIC_ROWS, audioSlug, type SyllableAsk } from '@workspace/curriculum/arabic';
import { useLanguage } from '@/context/LanguageContext';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from './ChoiceFrame';

const TANWEEN_LESSONS = new Set(ARABIC_ROWS.filter(r => r.kind === 'tanween').map(r => r.lessonId));

const LETTER_ASK = { fatha: 'arabicAskSyllableFatha', damma: 'arabicAskSyllableDamma', kasra: 'arabicAskSyllableKasra' } as const;
const TANWEEN_ASK = { fatha: 'arabicAskTanweenFatha', damma: 'arabicAskTanweenDamma', kasra: 'arabicAskTanweenKasra' } as const;

/**
 * Pick the syllable with the mark asked for. A tanween lesson's choices are whole words, so it is told from a letter
 * lesson by the lesson (the same rule the audio plan uses), not by looking at the choices.
 */
export function SyllableView({ activity, onDone }: { activity: SyllableAsk; onDone: (stars: Stars) => void }) {
  const { t } = useLanguage();
  const key = (TANWEEN_LESSONS.has(activity.lessonId) ? TANWEEN_ASK : LETTER_ASK)[activity.ask];
  return (
    <ChoiceFrame
      prompt={t(key)}
      choices={activity.choices}
      glyphs
      answer={activity.answer}
      onDone={onDone}
      choiceSlugs={activity.choices.map(audioSlug)}
    />
  );
}
