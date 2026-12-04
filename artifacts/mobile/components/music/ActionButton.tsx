import React from 'react';
import { Pressable, Text } from 'react-native';
import { useColors } from '@/hooks/useColors';

/** The room's one button: a 44-point target in the corner's colour, filled or outlined. */
export function ActionButton({ label, onPress, outline, disabled }: { label: string; onPress: () => void; outline?: boolean; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={{
        minHeight: 48,
        paddingHorizontal: 20,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: outline ? 'transparent' : colors.primary,
        borderWidth: 2,
        borderColor: colors.primary,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <Text style={{ color: outline ? colors.primary : colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}
