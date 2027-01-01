/**
 * Four rating targets, 1 to 4, one per level of the appraisal scale (spec 2026-12-29-teacher-appraisal-design.md §5).
 * Each is a radio with its level's name as its accessible label, so a manager rates by meaning, not a bare number.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useManagerText } from '@/components/school/ManagerPage';
import { APPRAISAL_SCALE, type Lang } from '@/services/teacherAppraisal';
import { SPACE, TYPE } from '@/constants/theme';

export function RatingPicker({ value, onChange, disabled, label, lang }: {
  value: number | null;
  onChange: (v: number) => void;
  disabled?: boolean;
  label: string;
  lang: Lang;
}) {
  const colors = useColors();
  const { row } = useManagerText();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: row, gap: SPACE.sm }}>
      {APPRAISAL_SCALE.map(s => {
        const selected = value === s.value;
        return (
          <Pressable
            key={s.value}
            accessibilityRole="radio"
            accessibilityLabel={`${s.value}. ${s[lang]}`}
            aria-checked={selected}
            aria-disabled={!!disabled}
            disabled={disabled}
            onPress={() => onChange(s.value)}
            style={{
              flex: 1, minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center',
              borderWidth: 1, borderRadius: colors.radius,
              borderColor: selected ? colors.primary : colors.border,
              backgroundColor: selected ? colors.primary : colors.card,
              opacity: disabled && !selected ? 0.5 : 1,
            }}>
            <Text style={{ color: selected ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label }}>
              {s.value}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
