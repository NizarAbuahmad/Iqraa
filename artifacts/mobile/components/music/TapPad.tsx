import React from 'react';
import { Pressable, Text } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { TYPE } from '@/constants/theme';

// react-native-web's Pressable takes `delayPressIn`; React Native's typings do not list it (native ignores it).
const WEB_NO_PRESS_DELAY = { delayPressIn: 0 } as object;

/** A big target that reports the moment a finger lands (`performance.now()`), not when it lifts. */
export function TapPad({ label, onTap, disabled }: { label: string; onTap: (at: number) => void; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      onPressIn={() => onTap(performance.now())}
      // react-native-web waits 50 ms before onPressIn, so a tap that ends sooner never fired it. Native's default is already 0.
      {...WEB_NO_PRESS_DELAY}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        minHeight: 120,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.selected : colors.secondary,
        borderWidth: 2,
        borderColor: colors.primary,
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg }}>{label}</Text>
    </Pressable>
  );
}
