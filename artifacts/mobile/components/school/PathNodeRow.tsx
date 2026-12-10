import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { palette } from '@/constants/colors';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { PressableScale } from '@/components/ui/PressableScale';
import { Entrance } from '@/components/ui/Entrance';
import type { PathViewNode } from '@/hooks/useStudentPath';
import type { TranslationKey } from '@/services/i18n';
import { readableOn, textOn } from '@/services/readableColor';
import { toArabicDigits } from '@/services/labFormat';

const STATE_KEY: Record<PathViewNode['state'], TranslationKey> = {
  done: 'pathStateDone',
  next: 'pathStateNext',
  awaiting: 'pathStateAwaiting',
  locked: 'pathStateLocked',
  open: 'pathStateOpen',
};

/**
 * One lesson of the path: a round node (Grades 5–9) or a compact one (Grade 10),
 * the title, and — beneath it — the practice score, which is a marker and never a
 * state. Amber is for `next` only. The row is a button even when locked (it
 * explains itself), so `aria-disabled` says "held back" and the label says why.
 */
export function PathNodeRow({
  node,
  index,
  compact,
  onPress,
}: {
  node: PathViewNode;
  index: number;
  compact: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const size = compact ? 32 : 52;
  const stateLabel = t(STATE_KEY[node.state]);
  const locked = node.state === 'locked';
  // Display only: the Arabic UI numbers its nodes in Arabic-Indic digits.
  const number = isRTL ? toArabicDigits(String(index + 1)) : String(index + 1);

  let fill = 'transparent';
  let ink: string = colors.foreground;
  let border: string = colors.border;
  let glyph: React.ReactNode = <Text style={{ color: ink, fontFamily: 'ReadexPro_700Bold', fontSize: compact ? TYPE.caption : TYPE.body }}>{number}</Text>;
  if (node.state === 'done') {
    fill = colors.primary;
    border = colors.primary;
    glyph = <Ionicons name="checkmark" size={compact ? ICON.md : ICON.xl} color={colors.primaryForeground} />;
  } else if (node.state === 'next') {
    fill = palette.live;
    border = palette.live;
    glyph = <Text style={{ color: textOn(palette.live), fontFamily: 'ReadexPro_700Bold', fontSize: compact ? TYPE.caption : TYPE.body }}>{number}</Text>;
  } else if (node.state === 'awaiting') {
    glyph = <Ionicons name="time-outline" size={compact ? ICON.md : ICON.xl} color={colors.mutedForeground} />;
  } else if (locked) {
    glyph = <Ionicons name="lock-closed" size={compact ? ICON.sm : ICON.lg} color={colors.mutedForeground} />;
  }

  return (
    <Entrance index={index}>
      <PressableScale
        onPress={onPress}
        aria-label={`${node.title}${isRTL ? '، ' : ', '}${stateLabel}`}
        aria-disabled={locked}
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'center',
          gap: SPACE.md,
          minHeight: 56,
          paddingVertical: SPACE.sm,
          paddingHorizontal: SPACE.md,
          borderRadius: RADIUS.lg,
          backgroundColor: colors.card,
          opacity: locked ? 0.65 : 1,
        }}
      >
        <View
          style={{
            width: size,
            height: size,
            borderRadius: RADIUS.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: fill,
            borderWidth: node.state === 'done' || node.state === 'next' ? 0 : 2,
            borderColor: border,
          }}
        >
          {glyph}
        </View>
        <View style={{ flex: 1, gap: SPACE.xxs }}>
          <Text
            style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }}
          >
            {node.title}
          </Text>
          {node.practice ? (
            <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: isRTL ? 'right' : 'left' }}>
              {t('pathPractice', node.practice.correct, node.practice.total)}
            </Text>
          ) : null}
        </View>
        {node.state !== 'open' ? (
          <Text style={{ color: node.state === 'next' ? readableOn(palette.live, colors.card) : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption }}>
            {stateLabel}
          </Text>
        ) : null}
      </PressableScale>
    </Entrance>
  );
}
