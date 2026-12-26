import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { RADIUS, SPACE } from '@/constants/theme';

/**
 * A check on the corner of the choice that was right, so the answer is not shown by the border colour alone. Decorative:
 * the choice itself carries `aria-selected` and the screen's live region says «أحسنت!».
 */
export function SolvedMark() {
  const colors = useColors();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: -SPACE.sm, right: -SPACE.sm, borderRadius: RADIUS.pill, backgroundColor: colors.card }}>
      <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
    </View>
  );
}
