import React from 'react';
import { Text, View } from 'react-native';
import type { LessonClause } from '@workspace/curriculum/islamic';
import { islamicSlug } from '@workspace/curriculum/islamic';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { TYPE } from '@/constants/theme';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from '@/components/arabic/ChoiceFrame';
import { ListenButton } from './ListenButton';

/** A lesson title, pick the book sentence that belongs to it. */
export function LessonClauseView({ activity, onDone }: { activity: LessonClause; onDone: (stars: Stars) => void }) {
  const { t } = useLanguage();
  const colors = useColors();
  return (
    <ChoiceFrame
      prompt={t('islamicAskClause')}
      stage={
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text style={{ color: colors.foreground, fontSize: TYPE.bodyLg * 1.15, lineHeight: TYPE.bodyLg * 2, textAlign: 'center', writingDirection: 'rtl' }}>
            {activity.title}
          </Text>
          <ListenButton slug={islamicSlug(activity.title)} />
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
