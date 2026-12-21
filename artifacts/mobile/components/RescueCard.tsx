/**
 * «أنقذ أخطاءك» — under the header of «راجع إجاباتك»: for each lesson behind the
 * questions the student missed, a button into that lesson's exercises, already
 * in «اختبر نفسك» with a fresh set. Practice, not marks: the intro says so and
 * nothing here writes a result. Which lessons (and how many) is
 * `services/examRescue.ts`; this only draws them.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { Button } from '@/components/ui/Button';
import { SPACE, TYPE } from '@/constants/theme';
import type { RescueCard as Card } from '@/services/examRescue';

export function RescueCard({ cards, onPractice }: { cards: Card[]; onPractice: (lessonId: string) => void }) {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL, lang } = useLanguage();
  if (cards.length === 0) return null;
  const align = isRTL ? ('right' as const) : ('left' as const);

  return (
    <View style={[surface, styles.card]}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground, textAlign: align }]}>{t('rescueTitle')}</Text>
      <Text style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>{t('rescueIntro')}</Text>
      {cards.map(c => (
        <View key={c.lessonId} style={[styles.row, { borderTopColor: colors.border }]}>
          <Text style={[styles.body, { color: colors.foreground, textAlign: align }]}>
            {t('rescueLesson', c.missed, lang === 'ar' ? c.titleAr : c.titleEn || c.titleAr)}
          </Text>
          <Button label={t('rescueBtn')} variant="secondary" onPress={() => onPractice(c.lessonId)} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACE.lg, gap: SPACE.md },
  title: { fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title },
  body: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24 },
  row: { gap: SPACE.sm, paddingTop: SPACE.md, borderTopWidth: StyleSheet.hairlineWidth },
});
