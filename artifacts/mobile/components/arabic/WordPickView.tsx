import React from 'react';
import type { WordPick } from '@workspace/curriculum/arabic';
import { audioSlug } from '@workspace/curriculum/arabic';
import { useLanguage } from '@/context/LanguageContext';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from './ChoiceFrame';

/** Pick the word that has the letter. */
export function WordPickView({ activity, onDone }: { activity: WordPick; onDone: (stars: Stars) => void }) {
  const { t } = useLanguage();
  return (
    <ChoiceFrame
      prompt={t('arabicAskWord', activity.name)}
      choices={activity.choices}
      glyphs
      answer={activity.answer}
      onDone={onDone}
      promptSlug={audioSlug(activity.name)}
      choiceSlugs={activity.choices.map(audioSlug)}
    />
  );
}
