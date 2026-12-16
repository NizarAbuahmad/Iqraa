/**
 * «هدف الصف» for a student — one line above the homework list per class that has a goal:
 * «هدف الصف ٨٠٪ · الآن ٦٣٪», with the target marked on a thin bar. Percentages only: the server sends no
 * counts and no names, so there is nothing here that could point at a child. No ranking, no streak and no
 * celebration, even when the class is past its goal — the bar and its mark say it. Draws nothing for an empty
 * list. A parent never gets this (the school tab does not mount it for one).
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { GoalTrack, clampPercent } from '@/components/classes/GoalTrack';
import { SPACE, TYPE } from '@/constants/theme';
import type { StudentGoal } from '@/services/classGoal';

export function ClassGoalBar({ goals }: { goals: StudentGoal[] }) {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL, lang } = useLanguage();
  if (goals.length === 0) return null;
  const align = isRTL ? ('right' as const) : ('left' as const);

  return (
    <View style={{ gap: SPACE.sm }}>
      {goals.map(g => {
        const line = t('classGoalBar', g.target, g.percent === null ? null : Math.round(clampPercent(g.percent)));
        const className = lang === 'ar' ? g.nameAr || g.name : g.name || g.nameAr;
        return (
          <View
            key={g.classGroupId}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={className ? `${className}: ${line}` : line}
            accessibilityValue={g.percent === null ? undefined : { min: 0, max: 100, now: clampPercent(g.percent) }}
            style={[surface, styles.card]}
          >
            {/* With one class the line is enough; with several, which class a bar is for is not obvious. */}
            {goals.length > 1 && className ? (
              <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{className}</Text>
            ) : null}
            <Text style={[styles.line, { color: colors.foreground, textAlign: align }]}>{line}</Text>
            <GoalTrack percent={g.percent} target={g.target} height={8} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACE.md, gap: SPACE.xs },
  line: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
});
