import React from 'react';
import type { ShaddaPick } from '@workspace/curriculum/arabic';
import { audioSlug } from '@workspace/curriculum/arabic';
import { useLanguage } from '@/context/LanguageContext';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from './ChoiceFrame';

/** Pick the word that has a shadda. */
export function ShaddaView({ activity, onDone }: { activity: ShaddaPick; onDone: (stars: Stars) => void }) {
  const { t } = useLanguage();
  return (
    <ChoiceFrame
      prompt={t('arabicAskShadda')}
      choices={activity.choices}
      glyphs
      answer={activity.answer}
      onDone={onDone}
      choiceSlugs={activity.choices.map(audioSlug)}
    />
  );
}
