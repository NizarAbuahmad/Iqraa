/**
 * «ماذا فهم الصف؟» on Create (docs/superpowers/specs/2026-12-09-class-result-card-design.md):
 * one square per student by how well they have done so far, who needs support,
 * and the objective most of the class missed with a «ورقة علاجية» button.
 *
 * Reads what the class screen reads (services/classResult.ts reshapes it) and
 * generates nothing: the button only opens the worksheet screen on that lesson.
 * The data comes from `useClassResult`, called once by `CreateResultSlot`, which
 * shows this card only once the class it opens on has a marked paper and shows
 * the first-run checklist until then. Shared by the phone's Create (PhoneToday)
 * and the desktop workspace. The drawing itself is `ClassResultView`.
 */
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import type { useClassResult } from '@/hooks/useClassResult';
import { Surface } from '@/components/ui/Surface';
import { Entrance } from '@/components/ui/Entrance';
import { PressableScale } from '@/components/ui/PressableScale';
import { ClassResultView } from '@/components/today/ClassResultView';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { trackEvent } from '@/services/analytics';
import { className } from '@/services/materialClass';
import type { ClassGroup } from '@/services/roster';

const MAX_CHIPS = 6;

export function ClassResultCard({
  classes, result, entranceIndex,
}: {
  classes: ClassGroup[];
  result: ReturnType<typeof useClassResult>;
  entranceIndex?: number;
}) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const l = lang === 'ar' ? 'ar' : 'en';
  const { shown, selectedId, select, entry } = result;
  if (!shown || !selectedId) return null;

  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';
  const summary = entry?.status === 'ready' ? entry.summary : null;
  const openClass = () => router.push({ pathname: '/classes/[id]', params: { id: selectedId } });
  const worksheet = summary?.top?.worksheet ?? null;

  const card = (
    <Surface style={styles.card}>
      <PressableScale
        onPress={openClass}
        accessibilityRole="button"
        accessibilityLabel={`${t('classResultTitle')} · ${t('classResultOpenClass')}`}
        style={[styles.head, { flexDirection: row }]}
      >
        <Text style={[styles.title, { color: colors.foreground, textAlign: align }]}>{t('classResultTitle')}</Text>
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />
      </PressableScale>

      {classes.length > 1 ? (
        <View style={[styles.chips, { flexDirection: row }]}>
          {classes.slice(0, MAX_CHIPS).map(c => {
            const on = c.id === selectedId;
            return (
              <Pressable
                key={c.id}
                onPress={() => select(c.id)}
                accessibilityRole="button"
                aria-selected={on}
                style={[styles.chip, {
                  backgroundColor: on ? colors.primary : 'transparent',
                  borderColor: on ? colors.primary : colors.controlBorder,
                }]}
              >
                <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption }}>
                  {className(c, l)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {!entry || entry.status === 'loading' ? (
        <ActivityIndicator size="small" color={colors.primary} style={{ alignSelf: 'center', margin: SPACE.md }} />
      ) : entry.status === 'error' ? (
        <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('classResultError')}</Text>
      ) : !summary ? (
        <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('classResultNone')}</Text>
      ) : (
        <ClassResultView
          summary={summary}
          onWorksheet={worksheet ? () => {
            trackEvent('class_result_action', { kind: 'worksheet' });
            router.push(worksheet as never);
          } : undefined}
        />
      )}
    </Surface>
  );
  return entranceIndex === undefined ? card : <Entrance index={entranceIndex}>{card}</Entrance>;
}

const styles = StyleSheet.create({
  card: { padding: SPACE.lg, gap: SPACE.md },
  head: { alignItems: 'center', justifyContent: 'space-between', gap: SPACE.sm, minHeight: 44 },
  title: { flex: 1, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  chips: { flexWrap: 'wrap', gap: SPACE.sm },
  chip: { borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: SPACE.md, minHeight: 44, justifyContent: 'center' },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20 },
});
