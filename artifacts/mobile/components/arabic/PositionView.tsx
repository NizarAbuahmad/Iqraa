import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { ARABIC_ROWS, audioSlug, type PositionAsk } from '@workspace/curriculum/arabic';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { highlightRuns } from '@/services/arabic/highlight';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from './ChoiceFrame';

/** The word is shown this large; its target letter is picked out by colour and underline, never redrawn. */
const WORD_SIZE = 48;
const WORD_LINE_HEIGHT = 80;

const POS_KEY = { initial: 'arabicPosInitial', medial: 'arabicPosMedial', final: 'arabicPosFinal' } as const;

/** Where is the letter in this word: the start, the middle or the end. */
export function PositionView({ activity, onDone }: { activity: PositionAsk; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const letters = useMemo(() => {
    const row = ARABIC_ROWS.find(r => r.kind === 'letter' && r.lessonId === activity.lessonId && r.name === activity.name);
    return row && row.kind === 'letter' ? [row.glyph, ...(row.alts ?? [])] : [];
  }, [activity.lessonId, activity.name]);
  const runs = useMemo(() => highlightRuns(activity.word, letters), [activity.word, letters]);
  return (
    <ChoiceFrame
      prompt={t('arabicAskPosition', activity.name)}
      stage={
        <View style={{ alignItems: 'center' }}>
          <Text style={{ color: colors.foreground, fontSize: WORD_SIZE, lineHeight: WORD_LINE_HEIGHT, textAlign: 'center', writingDirection: 'rtl' }}>
            {runs.map((r, i) => (
              // Colour + underline, never a weight: a bold face swaps the font mid-word and can break the joining.
              <Text key={i} style={r.hit ? { color: colors.primary, textDecorationLine: 'underline' } : undefined}>
                {r.text}
              </Text>
            ))}
          </Text>
        </View>
      }
      choices={activity.choices.map(c => t(POS_KEY[c]))}
      glyphs={false}
      answer={activity.answer}
      onDone={onDone}
      promptSlug={audioSlug(activity.word)}
    />
  );
}
