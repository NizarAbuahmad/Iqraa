import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { ClozeAsk } from '@workspace/curriculum/islamic';
import { islamicSlug } from '@workspace/curriculum/islamic';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { TYPE } from '@/constants/theme';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from '@/components/arabic/ChoiceFrame';
import { ListenButton } from './ListenButton';
import { ISLAMIC_AUDIO_BASE_URL, ISLAMIC_AUDIO_REVIEWED, allClipsAudible } from '@/services/islamic/audioGate';

/**
 * A sentence with one word missing. The whole sentence is neither shown nor spoken until the right word is picked,
 * so its clip cannot give the answer away.
 */
export function ClozeView({ activity, onDone }: { activity: ClozeAsk; onDone: (stars: Stars) => void }) {
  const { t } = useLanguage();
  const colors = useColors();
  const [solved, setSolved] = useState(false);
  const choiceSlugs = activity.choices.map(islamicSlug);
  // Speakers on some choices only would point at the answer: draw them on every choice or on none.
  const choicesAudible = allClipsAudible(choiceSlugs, ISLAMIC_AUDIO_REVIEWED, ISLAMIC_AUDIO_BASE_URL);
  return (
    <ChoiceFrame
      prompt={t('islamicAskCloze')}
      stage={
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text style={{ color: colors.foreground, fontSize: TYPE.bodyLg * 1.15, lineHeight: TYPE.bodyLg * 2, textAlign: 'center', writingDirection: 'rtl' }}>
            {solved ? activity.clause : activity.stem}
          </Text>
          {solved ? <ListenButton slug={islamicSlug(activity.clause)} /> : null}
        </View>
      }
      choices={activity.choices}
      glyphs
      stack
      answer={activity.answer}
      onDone={stars => {
        setSolved(true);
        onDone(stars);
      }}
      renderListen={slug => <ListenButton slug={slug} />}
      choiceSlugs={choicesAudible ? choiceSlugs : undefined}
    />
  );
}
