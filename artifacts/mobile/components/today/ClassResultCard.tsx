/**
 * «ماذا فهم الصف؟» on Create (docs/superpowers/specs/2026-12-09-class-result-card-design.md):
 * one square per student by how well they have done so far, who needs support,
 * and the objective most of the class missed with a «ورقة علاجية» button.
 *
 * Reads what the class screen reads (services/classResult.ts reshapes it) and
 * generates nothing: the button only opens the worksheet screen on that lesson.
 * Absent until the class it opens on has a marked paper, so a first-run
 * teacher sees no empty map. Shared by the phone's Create (PhoneToday) and the
 * desktop workspace.
 *
 * Colour is never the only signal: the three levels differ in fill, the weak
 * square is hatched, and the counts are written out under the map.
 */
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useClassResult } from '@/hooks/useClassResult';
import { Surface } from '@/components/ui/Surface';
import { Entrance } from '@/components/ui/Entrance';
import { PressableScale } from '@/components/ui/PressableScale';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { trackEvent } from '@/services/analytics';
import { className } from '@/services/materialClass';
import { membersBelowLabel } from '@/services/supportGroups';
import { classResultBasis, classResultCounts, classResultUnmarked, type SquareKind } from '@/services/classResult';
import type { ClassGroup } from '@/services/roster';

const SQUARE = 22;
const MAX_CHIPS = 6;

function Square({ kind }: { kind: SquareKind }) {
  const colors = useColors();
  if (kind === 'unmarked') {
    return <View style={[styles.square, { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.mutedForeground }]} />;
  }
  if (kind === 'support') {
    return (
      <Svg width={SQUARE} height={SQUARE} viewBox="0 0 22 22">
        <Rect width={22} height={22} rx={5} fill={colors.destructive + '33'} />
        <Path d="M-2 10 L10 -2 M-2 22 L22 -2 M10 24 L24 10" stroke={colors.destructive} strokeWidth={2.4} />
        <Rect x={0.75} y={0.75} width={20.5} height={20.5} rx={4.5} fill="none" stroke={colors.destructive} strokeWidth={1.5} />
      </Svg>
    );
  }
  return <View style={[styles.square, { backgroundColor: kind === 'mastered' ? colors.primary : colors.primary + 'B3' }]} />;
}

export function ClassResultCard({
  classes, openOnId, entranceIndex,
}: {
  classes: ClassGroup[];
  /** The class the card opens on: today's lesson's class, else the first. */
  openOnId: string | null;
  entranceIndex?: number;
}) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const l = lang === 'ar' ? 'ar' : 'en';
  // Today's lesson may name a class that is gone from the list: fall back to the first.
  const openId = openOnId && classes.some(c => c.id === openOnId) ? openOnId : classes[0]?.id ?? null;
  const { shown, selectedId, select, entry } = useClassResult(classes, openId, classes.length > 0);
  if (!shown || !selectedId) return null;

  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';
  const summary = entry?.status === 'ready' ? entry.summary : null;
  const openClass = () => router.push({ pathname: '/classes/[id]', params: { id: selectedId } });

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
        <>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={[classResultCounts(summary.counts, l), classResultUnmarked(summary.counts.unmarked, l)].filter(Boolean).join('. ')}
            style={[styles.map, { flexDirection: row }]}
          >
            {summary.squares.map((kind, i) => <Square key={i} kind={kind} />)}
          </View>
          <Text style={[styles.counts, { color: colors.foreground, textAlign: align }]}>{classResultCounts(summary.counts, l)}</Text>
          {summary.counts.unmarked > 0 ? (
            <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{classResultUnmarked(summary.counts.unmarked, l)}</Text>
          ) : null}
          <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{classResultBasis(summary.evaluationCount, l)}</Text>

          {summary.top ? (
            <View style={[styles.callout, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('classResultWeakest')}</Text>
              <Text style={[styles.objective, { color: colors.foreground, textAlign: align }]}>{summary.top.titleAr}</Text>
              <Text style={[styles.note, { color: colors.destructive, textAlign: align }]}>{membersBelowLabel(summary.top.memberCount, l)}</Text>
              {summary.top.worksheet ? (
                <PressableScale
                  onPress={() => {
                    trackEvent('class_result_action', { kind: 'worksheet' });
                    router.push(summary.top!.worksheet as never);
                  }}
                  accessibilityRole="button"
                  style={[styles.button, { backgroundColor: colors.primary, alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}
                >
                  <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                    {t('supportGroupWorksheet')}
                  </Text>
                </PressableScale>
              ) : null}
            </View>
          ) : null}
        </>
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
  map: { flexWrap: 'wrap', gap: 4 },
  square: { width: SQUARE, height: SQUARE, borderRadius: 5 },
  counts: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.body, lineHeight: 24 },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20 },
  callout: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, gap: SPACE.xs },
  objective: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.body, lineHeight: 24 },
  button: { minHeight: 44, borderRadius: RADIUS.md, paddingHorizontal: SPACE.lg, justifyContent: 'center', marginTop: SPACE.xs },
});
