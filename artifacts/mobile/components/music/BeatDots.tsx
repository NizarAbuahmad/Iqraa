import React from 'react';
import { View } from 'react-native';
import { useColors } from '@/hooks/useColors';

/**
 * One dot per beat; the sounding one is filled. `group` leaves a wider gap
 * after every `group` dots, so two bars of three read as two bars. Colour only —
 * nothing scales, so reduced motion needs no case. `neutral` draws plain equal
 * dots (no group gap, none lit) for when the grouping would give the answer away.
 */
export function BeatDots({ beats, active, group, neutral }: { beats: number; active: number; group?: number; neutral?: boolean }) {
  const grouped = neutral ? undefined : group;
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', paddingVertical: 8, direction: 'ltr' }} accessibilityElementsHidden aria-hidden>
      {Array.from({ length: beats }, (_, i) => (
        <View
          key={i}
          style={{
            width: 18,
            height: 18,
            borderRadius: 999,
            borderWidth: 2,
            borderColor: colors.primary,
            backgroundColor: !neutral && i === active ? colors.primary : 'transparent',
            marginHorizontal: 4,
            marginEnd: grouped && i % grouped === grouped - 1 && i < beats - 1 ? 20 : 4,
          }}
        />
      ))}
    </View>
  );
}
