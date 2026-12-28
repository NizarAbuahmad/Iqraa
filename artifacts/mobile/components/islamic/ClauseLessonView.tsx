import React from 'react';
import { Text, View } from 'react-native';
import type { ClauseLesson } from '@workspace/curriculum/islamic';
import { islamicSlug } from '@workspace/curriculum/islamic';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { TYPE } from '@/constants/theme';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from '@/components/arabic/ChoiceFrame';
import { ListenButton } from './ListenButton';

/** Read or hear a sentence from the book, pick the lesson it belongs to. */
export function ClauseLessonView({ activity, onDone }: { activity: ClauseLesson; onDone: (stars: Stars) => void }) {
  const { t } = useLanguage();
  const colors = useColors();
  return (
    <ChoiceFrame
      prompt={t('islamicAskTitle')}
      stage={
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text style={{ color: colors.foreground, fontSize: TYPE.bodyLg * 1.15, lineHeight: TYPE.bodyLg * 2, textAlign: 'center', writingDirection: 'rtl' }}>
            {activity.clause}
          </Text>
          <ListenButton slug={islamicSlug(activity.clause)} />
        </View>
      }
      choices={activity.choices}
      glyphs={false}
      stack
      answer={activity.answer}
      onDone={onDone}
      renderListen={slug => <ListenButton slug={slug} />}
      choiceSlugs={activity.choices.map(islamicSlug)}
    />
  );
}
