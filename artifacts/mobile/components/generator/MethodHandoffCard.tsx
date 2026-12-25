/**
 * The card a generator (activity, lesson plan) shows when the teacher arrived from «اقترح طريقة تدريس»:
 * which method they chose, its steps, when it does not fit and its source, plus the advisor's other picks
 * for the same session so they can switch. The screen decides whether to show it (`methodHandoff` returns null
 * once the teacher changes the preset), so this component only draws.
 *
 * Pure display: it never touches the generator's state. Switching re-opens the right generator for the other
 * method (`openTarget`), which may be the other tool.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { Button } from '@/components/ui/Button';
import { ICON } from '@/constants/icons';
import { SPACE, TYPE } from '@/constants/theme';
import { readableOn } from '@/services/readableColor';
import { trackEvent } from '@/services/analytics';
import { openTarget, type MethodGoal, type MethodHandoff } from '@/services/teachingMethods';

export interface MethodHandoffCardProps {
  handoff: MethodHandoff;
  /** The tool's concept colour. */
  accent: string;
  /** The lesson the generator holds (`lessonId`, `topic`, picker indices), carried on to a switched method. */
  base: Record<string, string>;
  /** The goal and length the advisor used, so a switched method can still list its own alternatives. */
  advisor?: { goal: MethodGoal; minutes: number };
  /** Which generator this is: picks the wording of the note. */
  tool: 'activity' | 'lesson-plan';
}

export function MethodHandoffCard({ handoff, accent, base, advisor, tool }: MethodHandoffCardProps) {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL } = useLanguage();
  const ink = readableOn(accent, colors.card);
  const align = isRTL ? 'right' : 'left';
  const { method, others } = handoff;

  const switchTo = (to: typeof method) => {
    trackEvent('teaching_method_switched', { from: method.id, to: to.id });
    const target = openTarget(to, base, advisor);
    router.replace({ pathname: target.pathname as any, params: target.params });
  };

  return (
    <View role="note" style={[surface, styles.card]}>
      <View style={[styles.head, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Ionicons name="bulb-outline" size={ICON.lg} color={ink} />
        <Text style={[styles.label, { color: colors.mutedForeground, textAlign: align }]}>{t('tmHandoffTitle')}</Text>
      </View>
      <Text style={[styles.name, { color: ink, textAlign: align }]}>{t(method.nameKey)}</Text>
      <Text style={[styles.steps, { color: colors.foreground, textAlign: align }]}>{t(method.stepsKey)}</Text>

      <View style={styles.block}>
        <Text style={[styles.blockLabel, { color: colors.mutedForeground, textAlign: align }]}>{t('tmWhenNot')}</Text>
        <Text style={[styles.blockText, { color: colors.foreground, textAlign: align }]}>{t(method.whenNotKey)}</Text>
      </View>

      <View style={styles.block}>
        <Text style={[styles.blockLabel, { color: colors.mutedForeground, textAlign: align }]}>{t('tmSource')}</Text>
        {/* Citations are Latin text inside Arabic copy: keep their own direction. */}
        <Text style={[styles.cite, { color: colors.mutedForeground }]}>{method.source.cite}</Text>
      </View>

      <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>
        {t(tool === 'activity' ? 'tmHandoffNoteActivity' : 'tmHandoffNoteLesson')}
      </Text>

      {others.length ? (
        <View style={styles.block}>
          <Text style={[styles.blockLabel, { color: colors.mutedForeground, textAlign: align }]}>{t('tmHandoffOthers')}</Text>
          {others.map(o => (
            <Button
              key={o.id}
              label={`${t('tmHandoffSwitch')}: ${t(o.nameKey)}`}
              onPress={() => switchTo(o)}
              variant="ghost"
              fullWidth
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACE.lg, gap: SPACE.md },
  head: { alignItems: 'center', gap: SPACE.sm },
  label: { flex: 1, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption },
  name: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  steps: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 26 },
  block: { gap: SPACE.xxs },
  blockLabel: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption },
  blockText: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body },
  cite: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: 'left', writingDirection: 'ltr' },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
});
