/**
 * «ما يحتاج إلى مراجعة؟» — what the class got wrong, under the podium on the host's
 * end screen. Counts only: the server sends no player name here, so it is safe
 * on a projector. It is about this game, not a mark, and says so in its
 * subtitle; the three states (hardest questions, class did well, too few
 * answers) come from `debriefMode`.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { Button } from '@/components/ui/Button';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { LiveText, OptionTile } from '@/components/live/LiveBits';
import { debriefMode, liveOptionLook, type LiveDebrief, type LiveLang } from '@/services/liveGame';

export function DebriefCard({
  debrief, lang, scale = 1, questionCount, onReplay, replayBusy, replayError,
}: {
  debrief: LiveDebrief | null | undefined;
  /** The game's language, which decides the question text's direction. */
  lang: LiveLang;
  /** The projector scale the host screen already computed. */
  scale?: number;
  questionCount: number;
  /** Play the hard questions again as a new game. No handler, or a server that says no: no button. */
  onReplay?: () => void;
  replayBusy?: boolean;
  replayError?: string;
}) {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL } = useLanguage();
  const mode = debriefMode(debrief);
  if (!mode || !debrief) return null;
  const S = (n: number) => Math.round(n * scale);
  const align = isRTL ? ('right' as const) : ('left' as const);

  return (
    <View style={[surface, styles.card, { padding: S(SPACE.lg), gap: S(SPACE.md) }]} accessible={false}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground, fontSize: S(TYPE.title), textAlign: align }]}>
        {t('liveDebriefTitle')}
      </Text>
      {mode === 'gaps' && (
        <Text style={[styles.sub, { color: colors.mutedForeground, fontSize: S(TYPE.label), textAlign: align }]}>{t('liveDebriefSub')}</Text>
      )}
      {mode === 'good' && (
        <Text style={[styles.sub, { color: colors.foreground, fontSize: S(TYPE.bodyLg), textAlign: align }]}>{t('liveDebriefGood', debrief.judged, questionCount)}</Text>
      )}
      {mode === 'few' && (
        <Text style={[styles.sub, { color: colors.mutedForeground, fontSize: S(TYPE.bodyLg), textAlign: align }]}>{t('liveDebriefFew')}</Text>
      )}
      {mode === 'gaps' && debrief.canReplay === true && !!onReplay && (
        // Above the questions: on a projector the teacher should not have to scroll for the one action.
        <View style={{ gap: S(SPACE.xs) }}>
          <Button
            label={replayBusy ? t('liveReplayBusy') : t('liveReplayBtn')}
            size="lg"
            onPress={onReplay}
            disabled={replayBusy}
          />
          <Text style={[styles.sub, { color: colors.mutedForeground, fontSize: S(TYPE.label), textAlign: align }]}>{t('liveReplayHint')}</Text>
          {!!replayError && (
            <Text accessibilityRole="alert" style={[styles.sub, { color: colors.destructive, fontSize: S(TYPE.label), textAlign: align }]}>{replayError}</Text>
          )}
        </View>
      )}
      {mode === 'gaps' &&
        debrief.hardest.map(h => (
          <View key={h.index} style={[styles.question, { gap: S(SPACE.sm), borderTopColor: colors.border, paddingTop: S(SPACE.md) }]}>
            <Text style={[styles.meta, { color: colors.mutedForeground, fontSize: S(TYPE.label), textAlign: align }]}>
              {t('liveQuestionOf', h.index + 1, questionCount)}
              {' · '}
              {t('liveDebriefRight', h.correct, h.answered)}
            </Text>
            <LiveText text={h.content} size={S(TYPE.bodyLg)} color={colors.foreground} lang={lang} bold />
            {h.options.map((text, i) => (
              <OptionTile
                key={i}
                index={i}
                text={text}
                lang={lang}
                scale={scale * 0.7}
                mark={i === h.correctIndex ? 'correct' : i === h.topWrong ? 'wrong' : null}
                count={h.counts[i] ?? 0}
              />
            ))}
            {h.topWrong !== null && (
              <Text style={[styles.meta, { color: colors.foreground, fontSize: S(TYPE.body), textAlign: align }]}>
                {t('liveDebriefTopWrong', h.counts[h.topWrong] ?? 0, liveOptionLook(h.topWrong, lang).letter)}
              </Text>
            )}
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.lg },
  title: { fontFamily: 'ReadexPro_700Bold' },
  sub: { fontFamily: 'ReadexPro_500Medium' },
  question: { borderTopWidth: StyleSheet.hairlineWidth },
  meta: { fontFamily: 'ReadexPro_600SemiBold' },
});
