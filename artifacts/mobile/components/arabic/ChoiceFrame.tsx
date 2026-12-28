import React, { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ListenButton } from './ListenButton';

/** The size of a choice drawn as a glyph, syllable or word: a child's first letters are drawn big. */
export const CHOICE_GLYPH_SIZE = 40;
const CHOICE_LINE_HEIGHT = 64;

export type ChoiceFrameProps = {
  /** The question, already in the UI language. */
  prompt: string;
  /** What is shown above the choices (a word, say). */
  stage?: React.ReactNode;
  /** The choices as drawn. Arabic text is drawn as it is: never mirrored, never recomposed. */
  choices: string[];
  /** The label read out for a choice when the drawn text is not enough (a position name); defaults to the text. */
  labels?: string[];
  /** Draw the choices as large Arabic glyphs (forms, syllables, words) rather than UI-language labels. */
  glyphs: boolean;
  answer: number;
  onDone: (stars: Stars) => void;
  /** Clip slug for the prompt's own Listen button; the button draws nothing unless the clip is reviewed. */
  promptSlug?: string;
  /** One clip slug per choice, in order. */
  choiceSlugs?: string[];
  /** One choice per row, full width, sentence-sized text: for choices that are whole sentences or titles. */
  stack?: boolean;
  /** Draws the Listen control for a slug; defaults to the Arabic corner's. */
  renderListen?: (slug: string) => React.ReactNode;
};

/**
 * The prompt and two or three big choices. A wrong tap disables that choice and keeps the rest; the first correct
 * tap hands in `starsForAttempts(attempts)` once. Nothing here needs sound.
 */
export function ChoiceFrame({ prompt, stage, choices, labels, glyphs, answer, onDone, promptSlug, choiceSlugs, stack, renderListen }: ChoiceFrameProps) {
  const listen = (slug: string) => (renderListen ? renderListen(slug) : <ListenButton slug={slug} />);
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const [wrong, setWrong] = useState<number[]>([]);
  const [solved, setSolved] = useState<number | null>(null);
  const attempts = useRef(0);
  const doneRef = useRef(false);

  const pick = (i: number) => {
    if (doneRef.current || wrong.includes(i)) return;
    attempts.current += 1;
    if (i === answer) {
      doneRef.current = true;
      setSolved(i);
      onDone(starsForAttempts(attempts.current));
    } else {
      setWrong(w => [...w, i]);
    }
  };

  const message = solved !== null ? 'musicCorrect' : wrong.length > 0 ? 'musicTryAgain' : null;

  return (
    <View style={{ gap: SPACE.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.md }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center', flexShrink: 1 }}>{prompt}</Text>
        {promptSlug ? listen(promptSlug) : null}
      </View>
      {stage}
      <View style={{ flexDirection: stack ? 'column' : isRTL ? 'row-reverse' : 'row', flexWrap: stack ? 'nowrap' : 'wrap', justifyContent: 'center', ...(stack ? { alignItems: 'stretch' as const } : null), gap: SPACE.md }}>
        {choices.map((choice, i) => {
          const isWrong = wrong.includes(i);
          const isRight = solved === i;
          const shown = labels?.[i] ?? choice;
          const off = isWrong || solved !== null;
          return (
            <View key={i} style={[{ gap: SPACE.xs, alignItems: 'center' }, stack ? { width: '100%' } : null]}>
              <Pressable
                onPress={() => pick(i)}
                disabled={off}
                accessibilityRole="button"
                accessibilityLabel={shown}
                aria-selected={isRight}
                aria-disabled={off}
                style={{
                  minHeight: 64,
                  minWidth: 88,
                  ...(stack ? { alignSelf: 'stretch' as const, minWidth: 0, paddingVertical: SPACE.md } : null),
                  paddingHorizontal: SPACE.lg,
                  borderRadius: RADIUS.lg,
                  borderWidth: 3,
                  borderColor: isRight ? colors.primary : colors.border,
                  backgroundColor: isRight ? colors.selected : colors.card,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: isWrong ? 0.35 : 1,
                }}
              >
                <Text
                  style={
                    stack
                      ? { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, lineHeight: TYPE.bodyLg * 1.7, textAlign: 'center', writingDirection: 'rtl' }
                      : glyphs
                      ? { color: colors.foreground, fontSize: CHOICE_GLYPH_SIZE, lineHeight: CHOICE_LINE_HEIGHT, textAlign: 'center', writingDirection: 'rtl' }
                      : { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, textAlign: 'center' }
                  }
                >
                  {choice}
                </Text>
              </Pressable>
              {choiceSlugs?.[i] ? listen(choiceSlugs[i]) : null}
            </View>
          );
        })}
      </View>
      {message ? (
        <Text style={{ color: solved !== null ? colors.primary : colors.mutedForeground, fontFamily: solved !== null ? 'ReadexPro_700Bold' : undefined, fontSize: TYPE.body, textAlign: 'center' }}>
          {t(message)}
        </Text>
      ) : null}
    </View>
  );
}
