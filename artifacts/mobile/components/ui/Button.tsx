import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { RADIUS } from '@/constants/theme';
import { useColors } from '@/hooks/useColors';
import { textOn } from '@/services/readableColor';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  fullWidth?: boolean;
  /** A colour of its own (a game's accent) in place of the variant's fill; the
   *  label follows it (`textOn`). Setting the fill through `style` instead left
   *  the variant's label on it — navy on every game accent in dark mode. */
  fill?: string;
}

export function Button({ label, onPress, variant = 'primary', size = 'md', disabled, loading, style, fullWidth, fill }: ButtonProps) {
  const colors = useColors();
  const [hovered, setHovered] = useState(false);

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  // A disabled button is drawn in the tint, not faded: `opacity: 0.5` left
  // white text on a half-teal fill at ~2.3:1 on the login screen, which reads
  // as broken rather than "not yet". The tints below are all ≥ 4.5:1.
  const inactive = !!disabled && !loading;

  const bgColor = inactive
    ? (variant === 'ghost' ? 'transparent' : variant === 'primary' ? colors.secondary : colors.muted)
    : fill ?? {
      primary: colors.primary,
      secondary: colors.secondary,
      ghost: 'transparent',
      destructive: colors.destructive,
    }[variant];

  const textColor = inactive
    ? (variant === 'primary' ? colors.secondaryForeground : colors.mutedForeground)
    : fill ? textOn(fill) : {
      primary: colors.primaryForeground,
      secondary: colors.secondaryForeground,
      ghost: colors.foreground,
      destructive: colors.destructiveForeground,
    }[variant];

  const borderColor = {
    primary: 'transparent',
    secondary: colors.border,
    ghost: 'transparent',
    destructive: 'transparent',
  }[variant];

  const paddingH = { sm: 12, md: 20, lg: 28 }[size];
  const paddingV = { sm: 8, md: 13, lg: 16 }[size];
  const fontSize = { sm: 13, md: 15, lg: 17 }[size];

  return (
    <Pressable
      onPress={handlePress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      disabled={disabled || loading}
      accessibilityRole="button"
      aria-disabled={disabled || loading} aria-busy={loading}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: bgColor,
          borderColor,
          borderWidth: variant === 'secondary' ? 1 : 0,
          paddingHorizontal: paddingH,
          paddingVertical: paddingV,
          borderRadius: RADIUS.pill,
          opacity: pressed ? 0.75 : loading ? 0.5 : hovered && !inactive ? 0.9 : 1,
          ...(fullWidth ? { width: '100%' } : {}),
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <Text style={[styles.label, { color: textColor, fontSize, fontFamily: 'ReadexPro_600SemiBold' }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    minHeight: 44,
  },
  label: {
  },
});
