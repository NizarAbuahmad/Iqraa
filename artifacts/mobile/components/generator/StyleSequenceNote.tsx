/**
 * The line under the lesson plan's teaching-style chips: with one style ticked
 * the hint, with two the order they run in («التسلسل: A ← B», the arrow
 * pointing the way the language reads). The lesson-plan screen and the
 * lesson-prep panel both draw it, so the wording and the arrow cannot drift.
 */
import React from 'react';
import { Text } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { TYPE } from '@/constants/theme';
import { choiceChips, type StyleChoice } from '@/services/lessonStyleChoice';
import { LESSON_STYLE_IDS } from '@workspace/lesson-style';

interface Props {
  choice: StyleChoice;
  /** The three chip labels, in `LESSON_STYLE_IDS` order. */
  labels: readonly string[];
}

export function StyleSequenceNote({ choice, labels }: Props) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const chips = choiceChips(choice);
  return (
    <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20, textAlign: isRTL ? 'right' : 'left' }}>
      {chips.length > 1
        ? `${t('teachingStyleSequence')}: ${chips.map(id => labels[LESSON_STYLE_IDS.indexOf(id)]!).join(isRTL ? ' ← ' : ' → ')}`
        : t('teachingStyleHint')}
    </Text>
  );
}
