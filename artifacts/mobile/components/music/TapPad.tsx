import React from 'react';
import { Pressable, Text } from 'react-native';
import { useColors } from '@/hooks/useColors';

/** A big target that reports the moment a finger lands (`performance.now()`), not when it lifts. */
export function TapPad({ label, onTap, disabled }: { label: string; onTap: (at: number) => void; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      onPressIn={() => onTap(performance.now())}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        minHeight: 120,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.selected : colors.secondary,
        borderWidth: 2,
        borderColor: colors.primary,
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', fontSize: 18 }}>{label}</Text>
    </Pressable>
  );
}
