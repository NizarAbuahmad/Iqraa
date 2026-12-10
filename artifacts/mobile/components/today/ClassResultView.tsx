/**
 * The drawing of a class's result: the square map, the counts, and the weakest
 * objective with its «ورقة علاجية» button. Used by the real card
 * (`ClassResultCard`) and by the first-run checklist's preview with made-up
 * numbers, so the preview is the real drawing with different input, never a
 * second copy of the layout.
 *
 * Colour is never the only signal: the three levels differ in fill, the weak
 * square is hatched, and the counts are written out under the map.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { PressableScale } from '@/components/ui/PressableScale';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { membersBelowLabel } from '@/services/supportGroups';
import {
  classResultBasis, classResultCounts, classResultUnmarked, type ClassResultSummary, type SquareKind,
} from '@/services/classResult';

const SQUARE = 22;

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

export function ClassResultView({
  summary, onWorksheet,
}: {
  summary: ClassResultSummary;
  /** The «ورقة علاجية» button's action. No handler, no button. */
  onWorksheet?: () => void;
}) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const l = lang === 'ar' ? 'ar' : 'en';
  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';

  return (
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
          {onWorksheet ? (
            <PressableScale
              onPress={onWorksheet}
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
  );
}

const styles = StyleSheet.create({
  map: { flexWrap: 'wrap', gap: 4 },
  square: { width: SQUARE, height: SQUARE, borderRadius: 5 },
  counts: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.body, lineHeight: 24 },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20 },
  callout: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, gap: SPACE.xs },
  objective: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.body, lineHeight: 24 },
  button: { minHeight: 44, borderRadius: RADIUS.md, paddingHorizontal: SPACE.lg, justifyContent: 'center', marginTop: SPACE.xs },
});
