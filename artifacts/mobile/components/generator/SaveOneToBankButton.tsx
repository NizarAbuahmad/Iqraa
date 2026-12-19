/**
 * The small «احفظ في بنكي» button at the foot of one question's card on a generator paper. Secondary and quiet: the
 * question's own controls stay the main thing. A saved question shows a filled tick (status), the rest an outline
 * bookmark (action). 44 points tall; colours from `useColors()`.
 */
import React from 'react';
import { Pressable, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { ICON } from '@/constants/icons';
import { TYPE } from '@/constants/theme';

export function SaveOneToBankButton({ label, busy, saved, rtl, onPress }: {
  label: string; busy: boolean; saved: boolean; rtl: boolean; onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-label={label}
      aria-busy={busy}
      aria-disabled={busy}
      style={{
        minHeight: 44,
        alignSelf: rtl ? 'flex-end' : 'flex-start',
        flexDirection: rtl ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 8,
        opacity: busy ? 0.6 : 1,
      }}
    >
      <Ionicons name={saved ? 'checkmark-circle' : 'bookmark-outline'} size={ICON.sm} color={colors.mutedForeground} />
      <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption }}>{label}</Text>
    </Pressable>
  );
}
