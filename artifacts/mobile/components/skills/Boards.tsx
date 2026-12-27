/**
 * What the class does with one example, by the kind of board it carries
 * (`ExampleBoard` in @workspace/curriculum/skills): vote, sort, pick, or show a
 * model answer in parts; an example with `aiSolution` is «find the mistake».
 *
 * State is per example and never leaves the screen: the caller keys
 * `ExampleActivity` by example, so moving to another one starts clean.
 * Nothing here records a student's work.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { IdeasBoard, PickBoard, SkillExample, SortBoard, VoteBoard } from '@workspace/curriculum/skills';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { MathParagraph } from '@/components/ui/MathParagraph';
import { AiSolutionCard } from '@/components/skills/AiSolutionCard';
import { AnswerBox, Pill, RoundKey, useBoardStyle } from '@/components/skills/BoardParts';
import { bumpCount, sortScore, voteShares } from '@/services/skillsBoard';
import { localDigits } from '@/services/skillsLabels';

function Vote({ board, revealed }: { board: VoteBoard; revealed: boolean }) {
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { row, strong, hint } = useBoardStyle();
  const [counts, setCounts] = useState<number[]>(() => board.options.map(() => 0));
  const shares = voteShares(counts);
  return (
    <View style={{ gap: SPACE.sm }}>
      <Text style={hint}>{t('skillsVotePrompt')}</Text>
      {board.options.map((o, i) => {
        const right = revealed && i === board.answer;
        const label = lang === 'ar' ? o.ar : o.en;
        return (
          <View key={i} style={[styles.card, { backgroundColor: colors.muted, borderColor: right ? colors.success : 'transparent' }]}>
            <View style={[styles.line, row]}>
              {right ? <Ionicons name="checkmark-circle" size={ICON.xl} color={colors.success} /> : null}
              <Text style={[strong, { flex: 1 }]}>{label}</Text>
              <RoundKey icon="remove-outline" label={t('skillsVoteRemove', label)} disabled={counts[i] === 0} onPress={() => setCounts(c => bumpCount(c, i, -1))} />
              <Text style={[styles.count, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold' }]}>{localDigits(String(counts[i]), lang as 'ar' | 'en')}</Text>
              <RoundKey icon="add-outline" label={t('skillsVoteAdd', label)} onPress={() => setCounts(c => bumpCount(c, i, 1))} />
            </View>
            <View style={[styles.track, row, { backgroundColor: colors.border }]}>
              <View style={{ width: `${shares[i]! * 100}%`, backgroundColor: right ? colors.success : colors.primary }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Sort({ board, revealed }: { board: SortBoard; revealed: boolean }) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const { row, body, hint, strong } = useBoardStyle();
  const ar = lang === 'ar';
  const [placed, setPlaced] = useState<Array<number | null>>(() => board.items.map(() => null));
  return (
    <View style={{ gap: SPACE.sm }}>
      <Text style={hint}>{t('skillsSortPrompt')}</Text>
      {board.items.map((it, i) => {
        const at = placed[i];
        const right = revealed && at === it.bin;
        const wrong = revealed && at !== null && at !== it.bin;
        return (
          <View key={i} style={[styles.card, { backgroundColor: colors.muted, borderColor: right ? colors.success : wrong ? colors.destructive : 'transparent' }]}>
            <MathParagraph text={ar ? it.ar : it.en} style={body} isRTL={isRTL} />
            <View style={[styles.wrap, row]}>
              {board.bins.map((b, k) => {
                // After the reveal the filled box is the right one, whatever the class chose; the border says how they did.
                const on = revealed ? k === it.bin : k === at;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setPlaced(p => p.map((v, j) => (j === i ? k : v)))}
                    disabled={revealed}
                    accessibilityRole="button"
                    aria-selected={on}
                    aria-disabled={revealed}
                    style={[styles.bin, { backgroundColor: on ? colors.primary : colors.card, borderColor: on ? colors.primary : colors.border }]}
                  >
                    <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.body, textAlign: 'center' }}>
                      {ar ? b.ar : b.en}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {revealed ? (
              <View style={[styles.line, row]}>
                {right || wrong ? <Ionicons name={right ? 'checkmark-circle' : 'close-circle'} size={ICON.lg} color={right ? colors.success : colors.destructive} /> : null}
                <Text style={[body, { flex: 1 }]}>{ar ? it.whyAr : it.whyEn}</Text>
              </View>
            ) : null}
          </View>
        );
      })}
      {revealed && placed.some(p => p !== null) ? (
        <Text style={strong}>{localDigits(t('skillsSortScore', sortScore(placed, board.items), board.items.length), lang as 'ar' | 'en')}</Text>
      ) : null}
    </View>
  );
}

function Pick({ board, revealed }: { board: PickBoard; revealed: boolean }) {
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { row, body, prompt, hint } = useBoardStyle();
  const ar = lang === 'ar';
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <View style={{ gap: SPACE.sm }}>
      <Text style={hint}>{t('skillsPickPrompt')}</Text>
      <View style={[styles.wrap, row]}>
        {board.options.map((o, i) => {
          const on = i === picked;
          const why = ar ? o.whyAr : o.whyEn;
          return (
            <Pressable
              key={i}
              onPress={() => setPicked(i)}
              accessibilityRole="button"
              aria-selected={on}
              style={[styles.option, { backgroundColor: on ? colors.secondary : colors.muted, borderColor: on ? colors.primary : 'transparent' }]}
            >
              <MathParagraph text={ar ? o.ar : o.en} style={{ ...prompt, textAlign: 'center' }} containerStyle={{ alignItems: 'center' }} />
              {revealed ? (
                <Text style={[body, { textAlign: 'center' }, why ? null : { color: colors.mutedForeground }]}>{why ?? t('skillsPickOpen')}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Ideas({ board, intro }: { board: IdeasBoard; intro: string }) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const { row, body, strong } = useBoardStyle();
  const [count, setCount] = useState(0);
  const [shown, setShown] = useState(0);
  const all = shown === board.parts.length;
  return (
    <View style={{ gap: SPACE.md }}>
      {board.counter ? (
        <View style={[styles.card, styles.line, row, { backgroundColor: colors.muted, borderColor: 'transparent' }]}>
          <Text style={[strong, { flex: 1 }]}>{t('skillsIdeasCount')}</Text>
          <RoundKey icon="remove-outline" label={t('skillsIdeaRemove')} disabled={count === 0} onPress={() => setCount(c => Math.max(0, c - 1))} />
          <Text style={[styles.count, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold' }]}>{localDigits(String(count), lang as 'ar' | 'en')}</Text>
          <RoundKey icon="add-outline" label={t('skillsIdeaAdd')} onPress={() => setCount(c => c + 1)} />
        </View>
      ) : null}
      {shown > 0 ? (
        <View style={[styles.card, { backgroundColor: colors.secondary, borderColor: 'transparent' }]}>
          <Text style={strong}>{intro}</Text>
          {board.parts.slice(0, shown).map((p, i) => (
            <View key={i} style={[styles.line, row, { alignItems: 'flex-start' }]}>
              <Text style={[strong, { color: colors.primary }]}>{localDigits(String(i + 1), lang as 'ar' | 'en')}</Text>
              <MathParagraph text={lang === 'ar' ? p.ar : p.en} style={body} isRTL={isRTL} containerStyle={{ flex: 1 }} />
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ alignItems: 'center' }}>
        <Pill
          primary
          label={t(all ? 'skillsHideAnswer' : shown === 0 ? 'skillsShowModel' : 'skillsShowNextPart')}
          onPress={() => setShown(all ? 0 : shown + 1)}
        />
      </View>
    </View>
  );
}

/** One example: its prompt, what the class does with it, and the hidden answer. Key it by example. */
export function ExampleActivity({ example }: { example: SkillExample }) {
  const { t, lang, isRTL } = useLanguage();
  const { prompt } = useBoardStyle();
  const [revealed, setRevealed] = useState(false);
  const ar = lang === 'ar';
  const { board, aiSolution } = example;
  const answer = ar ? example.answerAr : example.answerEn;
  return (
    <View style={{ gap: SPACE.lg }}>
      <MathParagraph text={ar ? example.promptAr : example.promptEn} style={prompt} isRTL={isRTL} />
      {aiSolution ? <AiSolutionCard solution={aiSolution} revealed={revealed} onFound={() => setRevealed(true)} /> : null}
      {board?.kind === 'vote' ? <Vote board={board} revealed={revealed} /> : null}
      {board?.kind === 'sort' ? <Sort board={board} revealed={revealed} /> : null}
      {board?.kind === 'pick' ? <Pick board={board} revealed={revealed} /> : null}
      {board?.kind === 'ideas' ? (
        <Ideas board={board} intro={answer} />
      ) : (
        <>
          <View style={{ alignItems: 'center' }}>
            <Pill primary expanded={revealed} label={t(revealed ? 'skillsHideAnswer' : 'skillsShowAnswer')} onPress={() => setRevealed(r => !r)} />
          </View>
          {revealed ? <AnswerBox text={answer} /> : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACE.md, gap: SPACE.sm, borderRadius: RADIUS.lg, borderWidth: 2 },
  line: { alignItems: 'center', gap: SPACE.sm },
  wrap: { flexWrap: 'wrap', gap: SPACE.sm },
  count: { minWidth: 40, textAlign: 'center', fontSize: TYPE.headline },
  track: { height: 8, borderRadius: RADIUS.pill, overflow: 'hidden' },
  bin: { flexGrow: 1, flexBasis: 140, minHeight: 48, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  option: { flexGrow: 1, flexBasis: '45%', minHeight: 96, padding: SPACE.md, gap: SPACE.sm, borderRadius: RADIUS.lg, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
