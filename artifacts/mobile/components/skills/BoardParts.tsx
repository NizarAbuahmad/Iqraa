/**
 * Small pieces every Skills Corner board shares: the text sizes (bigger on a
 * projector-width window), the reveal button, the answer box and a round −/+ key.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DESKTOP_BREAKPOINT } from '@/constants/layout';
import { ICON, type IconName } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { useColors } from '@/hooks/useColors';
import { useViewportWidth } from '@/hooks/useViewportWidth';
import { useLanguage } from '@/context/LanguageContext';
import { MathParagraph } from '@/components/ui/MathParagraph';

/** Text sizes and direction for a board, readable from the back of the room on a wide screen. */
export function useBoardStyle() {
  const colors = useColors();
  const { isRTL } = useLanguage();
  const wide = useViewportWidth() >= DESKTOP_BREAKPOINT;
  const align = isRTL ? ('right' as const) : ('left' as const);
  return {
    wide,
    row: { flexDirection: isRTL ? 'row-reverse' : 'row' } as const,
    prompt: { fontSize: wide ? TYPE.display : TYPE.title, color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align } as const,
    body: { fontSize: wide ? TYPE.title : TYPE.body, color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: align } as const,
    strong: { fontSize: wide ? TYPE.title : TYPE.body, color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align } as const,
    hint: { fontSize: TYPE.body, color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align } as const,
  };
}

export function Pill({ label, icon, onPress, disabled, selected, primary, expanded }: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  /** One of a set of choices, and this is the current one. */
  selected?: boolean;
  primary?: boolean;
  expanded?: boolean;
}) {
  const colors = useColors();
  const { isRTL } = useLanguage();
  const filled = primary || selected;
  const color = filled ? colors.primaryForeground : colors.foreground;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      aria-disabled={disabled}
      aria-selected={selected}
      aria-expanded={expanded}
      style={[styles.pill, { flexDirection: isRTL ? 'row-reverse' : 'row', backgroundColor: filled ? colors.primary : colors.muted, opacity: disabled ? 0.4 : 1 }]}
    >
      {icon ? <Ionicons name={icon} size={ICON.md} color={color} /> : null}
      <Text style={{ color, fontFamily: 'ReadexPro_500Medium', fontSize: primary ? TYPE.body : TYPE.label }}>{label}</Text>
    </Pressable>
  );
}

export function RoundKey({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      style={[styles.key, { backgroundColor: colors.secondary, opacity: disabled ? 0.4 : 1 }]}
    >
      <Ionicons name={icon} size={ICON.xl} color={colors.primary} />
    </Pressable>
  );
}

export function AnswerBox({ text }: { text: string }) {
  const colors = useColors();
  const { isRTL } = useLanguage();
  const { body } = useBoardStyle();
  return (
    <View style={[styles.answer, { backgroundColor: colors.secondary }]}>
      <MathParagraph text={text} style={body} isRTL={isRTL} />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { alignItems: 'center', justifyContent: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.lg, minHeight: 44, borderRadius: RADIUS.pill },
  key: { width: 48, height: 48, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  answer: { padding: SPACE.lg, borderRadius: RADIUS.lg },
});
