import React from 'react';
import type { LetterFind } from '@workspace/curriculum/arabic';
import { audioSlug } from '@workspace/curriculum/arabic';
import { useLanguage } from '@/context/LanguageContext';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from './ChoiceFrame';

/** Pick the letter asked for among its forms (or among other letters). Each choice is one form, drawn as it is. */
export function LetterFindView({ activity, onDone }: { activity: LetterFind; onDone: (stars: Stars) => void }) {
  const { t } = useLanguage();
  return (
    <ChoiceFrame
      prompt={t('arabicAskFind', activity.name)}
      choices={activity.choices}
      glyphs
      answer={activity.answer}
      onDone={onDone}
      promptSlug={audioSlug(activity.name)}
    />
  );
}
