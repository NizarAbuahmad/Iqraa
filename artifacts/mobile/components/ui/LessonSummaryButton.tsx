import { TYPE } from '@/constants/theme';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { getLessonExplanation } from '@/services/lessonExplanation';
import { readableOn } from '@/services/readableColor';

type State = 'checking' | 'ready' | 'soon';

/**
 * «لخّص لي الدرس» — students only (the lesson page decides who sees it).
 *
 * The summary is derived from the same approved explanation, so availability
 * is the same question and goes through the same cached call: «قريبًا» only on
 * the server's explicit `not_available`; any other failure leaves the button
 * enabled, because the screen it opens has a retry. Outlined, so the filled
 * «اشرح لي الدرس» above it stays the one primary action. `fill` is accepted to
 * match the sibling button's call site and is not used.
 */
export function LessonSummaryButton({ lessonId, accent }: { lessonId: string; accent: string; fill?: string }) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    let cancelled = false;
    setState('checking');
    getLessonExplanation(lessonId, lang === 'ar' ? 'ar' : 'en')
      .then(result => { if (!cancelled) setState(result.status === 'ok' ? 'ready' : 'soon'); })
      .catch(() => { if (!cancelled) setState('ready'); });
    return () => { cancelled = true; };
  }, [lessonId, lang]);

  const disabled = state !== 'ready';
  const ink = disabled ? colors.mutedForeground : readableOn(accent, colors.background);
  return (
    <Pressable
      accessibilityRole="button"
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push({ pathname: '/curriculum/lesson-summary', params: { lessonId, subjectColor: accent } } as never);
      }}
      style={[
        styles.button,
        {
          borderColor: disabled ? colors.border : ink,
          borderRadius: colors.radius,
          flexDirection: isRTL ? 'row-reverse' : 'row',
          opacity: state === 'checking' ? 0.7 : 1,
        },
      ]}
    >
      {state === 'checking' ? (
        <ActivityIndicator size="small" color={colors.mutedForeground} />
      ) : (
        <Ionicons name={disabled ? 'time-outline' : 'albums-outline'} size={20} color={ink} />
      )}
      <Text style={[styles.text, { color: ink, fontFamily: 'ReadexPro_600SemiBold' }]}>
        {state === 'soon' ? t('lessonSummarySoon') : t('lessonSummaryButton')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 16, borderWidth: 1, minHeight: 44 },
  text: { fontSize: TYPE.body },
});
