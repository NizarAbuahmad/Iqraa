/**
 * Chrome shared by all four public games: header (back to the games menu,
 * title, optional score badge) and — once a game reports it's over — the
 * "play again" / "create a free teacher account" panel.
 *
 * That CTA panel is not decoration: it's the entire reason these games exist
 * (a top-of-funnel acquisition hook), so it lives here once rather than
 * risking one game shipping without it.
 */
import { TYPE } from '@/constants/theme';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { ICON } from '@/constants/icons';
import { setSoundOn, useSoundOn } from '@/services/playFeedback';
import { useLightStatusBar } from '@/hooks/useLightStatusBar';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { Button } from '@/components/ui/Button';
import { Celebrate } from '@/components/ui/Celebrate';
import { justCompleted, type Progress } from '@/services/celebration';
import type { TranslationKey } from '@/services/i18n';
import { trackEvent } from '@/services/analytics';
import { goToGames } from '@/services/navigation';

export function GameShell({
  titleKey, accent, scoreLabel, gameOver, onReplay, onBack, analytics, onFinished, footer, secondaryAction, showSoundToggle, children,
}: {
  /** An extra button between Play again and Back, e.g. «retry the ones you missed». */
  secondaryAction?: { label: string; onPress: () => void };
  /** A speaker button that mutes the answer cues; only boards that make sound ask for it. */
  showSoundToggle?: boolean;
  /** Default: back to the /play menu. */
  onBack?: () => void;
  /** Extra fields on the `game_finished` event, e.g. the lesson. */
  analytics?: Record<string, string>;
  titleKey: TranslationKey;
  accent: string;
  /** Already-formatted, e.g. t('playScoreLabel', score, total) — the shell
   *  has no opinion on what a game's score means. */
  scoreLabel?: string;
  /** `score`/`total` go to analytics only; the message is what's shown. `perfect` makes the celebration bigger. */
  gameOver?: { message: string; perfect?: boolean; score?: number; total?: number } | null;
  onReplay?: () => void;
  /** Fired once per finished round, at the same crossing as the analytics event (a replay re-arms it). `gameOver.score`/`total` default to 0. */
  onFinished?: (score: number, total: number) => void;
  /** Rendered in the game-over panel under the message — e.g. «sent to the teacher». */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  // The accent header sits under the status bar.
  useLightStatusBar();
  const { t, isRTL } = useLanguage();
  const { user } = useAuth();
  const soundOn = useSoundOn();
  const topPad = insets.top + (insets.top === 0 ? 16 : 0);

  // A finished round celebrates on the crossing from playing to over, once.
  // `prev` starts null, so a shell that mounts with the game already over does
  // not fire; a replay sets `gameOver` back to null, so the next finish does.
  const prev = useRef<Progress | null>(null);
  const [celebrate, setCelebrate] = useState<'small' | 'big' | null>(null);
  const next: Progress = { key: titleKey, complete: !!gameOver };
  useEffect(() => {
    if (justCompleted(prev.current, next)) setCelebrate(gameOver?.perfect ? 'big' : 'small');
    prev.current = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!gameOver]);
  const over = !!gameOver;
  React.useEffect(() => {
    if (!over) return;
    trackEvent('game_finished', {
      game: titleKey,
      signedIn: !!user,
      ...analytics,
      ...(gameOver?.score != null && { score: gameOver.score }),
      ...(gameOver?.total != null && { total: gameOver.total }),
    });
    onFinished?.(gameOver?.score ?? 0, gameOver?.total ?? 0);
    // Once per game over, not on every re-render of the panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center', flex: 1 }}>
        <View style={[styles.header, { paddingTop: topPad, backgroundColor: accent, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Pressable
            onPress={onBack ?? goToGames}
            style={styles.backBtn}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t(onBack ? 'back' : 'playBackToMenu')}
          >
            <Ionicons name={isRTL ? 'arrow-forward' : 'arrow-back'} size={24} color="#fff" />
          </Pressable>
          <Text style={[styles.title, { textAlign: isRTL ? 'right' : 'left' }]} numberOfLines={1}>
            {t(titleKey)}
          </Text>
          {showSoundToggle ? (
            <Pressable
              onPress={() => setSoundOn(!soundOn)}
              style={styles.backBtn}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t(soundOn ? 'playSoundMute' : 'playSoundUnmute')}
              aria-pressed={!soundOn}
            >
              <Ionicons name={soundOn ? 'volume-high-outline' : 'volume-mute-outline'} size={ICON.xl} color="#fff" />
            </Pressable>
          ) : null}
          {scoreLabel ? (
            <View style={styles.scoreBadge}>
              <Text style={styles.scoreText}>{scoreLabel}</Text>
            </View>
          ) : null}
        </View>

        {gameOver ? (
          // Scrolls when a short phone cannot hold the panel (best line + retry button made it taller);
          // contentContainerStyle keeps it centred when it fits.
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.overlay}>
            <Ionicons name="trophy" size={48} color={accent} />
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 22, textAlign: 'center' }}>
              {t('playGameOverTitle')}
            </Text>
            <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 16, lineHeight: 26, textAlign: 'center' }}>
              {gameOver.message}
            </Text>
            {footer}

            <Button label={t('playPlayAgain')} onPress={() => onReplay?.()} fill={accent} style={{ marginTop: 12 }} fullWidth size="lg" />
            {secondaryAction ? (
              <Button label={secondaryAction.label} onPress={secondaryAction.onPress} variant="secondary" fullWidth />
            ) : null}
            {/* A game the hub opened goes back to the hub; one opened from a lesson
                (`onBack`) goes back to where it was opened from. */}
            <Button
              label={t(onBack ? 'back' : 'playBackToMenu')}
              onPress={onBack ?? goToGames}
              variant="secondary"
              fullWidth
            />

            {!user && (
              <View style={[styles.ctaCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>
                  {t('playCtaHeading')}
                </Text>
                <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: 'center', lineHeight: 23 }}>
                  {t('playCtaBody')}
                </Text>
                <Button label={t('playCtaButton')} onPress={() => router.push('/(auth)/register')} variant="secondary" fullWidth />
              </View>
            )}
          </ScrollView>
        ) : (
          children
        )}
      </View>
      <Celebrate
        visible={celebrate !== null}
        size={celebrate ?? 'small'}
        showBadge={celebrate === 'big'}
        message={t(celebrate === 'big' ? 'celebrateGamePerfect' : 'celebrateGameOver')}
        onDone={() => setCelebrate(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 14 },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg },
  scoreBadge: { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
  scoreText: { color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 },
  overlay: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  ctaCard: { width: '100%', borderWidth: 1, borderRadius: 14, padding: 18, gap: 10, marginTop: 24 },
});
