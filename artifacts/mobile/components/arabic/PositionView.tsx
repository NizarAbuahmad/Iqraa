import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { ARABIC_ROWS, audioSlug, bare, type PositionAsk } from '@workspace/curriculum/arabic';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from './ChoiceFrame';

/** The word is shown this large; its target letter is picked out by colour, never redrawn. */
const WORD_SIZE = 48;
const WORD_LINE_HEIGHT = 80;

const POS_KEY = { initial: 'arabicPosInitial', medial: 'arabicPosMedial', final: 'arabicPosFinal' } as const;
const MARKS = /[ً-ْٰ]/;

/**
 * Splits a word into runs so that every occurrence of the target letter (the glyph or one of its alts, compared with
 * the builder's own `bare()` rule) is its own run, with its harakat and tatweel kept on it. The text is only cut,
 * never rewritten, so the runs read back as exactly the word.
 */
export function highlightRuns(word: string, letters: readonly string[]): { text: string; hit: boolean }[] {
  const targets = new Set(letters.map(bare));
  const runs: { text: string; hit: boolean }[] = [];
  const chars = [...word];
  for (let i = 0; i < chars.length; ) {
    let j = i + 1;
    while (j < chars.length && MARKS.test(chars[j])) j++;
    const hit = targets.has(bare(chars[i]));
    const text = chars.slice(i, j).join('');
    const last = runs[runs.length - 1];
    if (last && last.hit === hit) last.text += text;
    else runs.push({ text, hit });
    i = j;
  }
  return runs;
}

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
              <Text key={i} style={r.hit ? { color: colors.primary } : undefined}>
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
