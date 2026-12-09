/**
 * A tool as a colour block (bold direction, 2026-12-09): a solid fill in the
 * tool's concept colour, a white label, and the concept's drawing in a
 * translucent white tile. The fill is the same in light and dark mode, and
 * white on every concept colour is measured at 4.5:1 by `iconSystem.test.ts`,
 * so the text here is fixed white, not read from the theme.
 *
 * Three shapes, all radius 28: `tall` (the quiz, two rows high, label and a
 * description at the foot), `tile` (one cell: glyph above the label) and
 * `wide` (the slides: label and description beside the glyph). The fill is a
 * `PressableScale`, so it gives when pressed and has a web focus ring; the
 * minimum target is far above 44 points.
 *
 * `badge` is the «جديد» label of a new tool: a white pill carrying the fill's
 * own colour as text.
 */
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { GlyphId } from '@/constants/glyphs';
import { ICON, type IconName } from '@/constants/icons';
import { TYPE } from '@/constants/theme';
import { PressableScale } from '@/components/ui/PressableScale';
import { ConceptIcon } from '@/components/ui/Glyph';
import { useLanguage } from '@/context/LanguageContext';

export type ToolTileShape = 'tall' | 'tile' | 'wide';

const WHITE = '#FFFFFF';
const GLASS = 'rgba(255,255,255,0.2)';

/** Box and glyph sizes per shape; every glyph is a step on the icon scale. */
const SHAPE = {
  tall: { box: 48, glyph: ICON.xl, pad: 18, title: 26, titleLine: 32 },
  tile: { box: 36, glyph: ICON.lg, pad: 16, title: 21, titleLine: 28 },
  wide: { box: 56, glyph: 32, pad: 20, title: 24, titleLine: 30 },
} as const;

export function ToolTile({
  shape,
  color,
  icon,
  glyph,
  title,
  sub,
  badge,
  external,
  externalHint,
  onPress,
  style,
}: {
  shape: ToolTileShape;
  /** The tool's concept colour: the fill. */
  color: string;
  icon: IconName;
  glyph?: GlyphId;
  title: string;
  /** The description line; drawn on `tall` and `wide` only. */
  sub?: string;
  badge?: string;
  /** Opens outside the app (GeoGebra). */
  external?: boolean;
  /** Spoken with the label when `external` (the icon alone is hidden from screen readers). */
  externalHint?: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { isRTL } = useLanguage();
  const m = SHAPE[shape];
  const align = isRTL ? 'right' as const : 'left' as const;
  const showSub = !!sub && shape !== 'tile';

  const glass = (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.glass, { width: m.box, height: m.box, borderRadius: m.box / 3 }]}
    >
      <ConceptIcon icon={icon} glyph={glyph} size={m.glyph} color={WHITE} />
    </View>
  );

  const label = (
    <View style={shape === 'wide' ? styles.wideText : undefined}>
      <View style={[styles.titleRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Text
          numberOfLines={2}
          style={[styles.title, { fontSize: m.title, lineHeight: m.titleLine, textAlign: align }]}
        >
          {title}
        </Text>
        {badge ? (
          <View style={styles.badge}>
            <Text style={[styles.badgeText, { color }]}>{badge}</Text>
          </View>
        ) : null}
        {external ? <Ionicons name="open-outline" size={ICON.md} color={WHITE} /> : null}
      </View>
      {showSub ? (
        <Text numberOfLines={shape === 'tall' ? 4 : 2} style={[styles.sub, { textAlign: align }]}>{sub}</Text>
      ) : null}
    </View>
  );

  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={[showSub ? `${title}. ${sub}` : title, badge, external ? externalHint : undefined].filter(Boolean).join('. ')}
      style={[
        styles.fill,
        { backgroundColor: color, padding: m.pad },
        shape === 'wide'
          ? { flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }
          : { justifyContent: 'space-between' },
        style,
      ]}
    >
      {shape === 'wide' ? (
        <>
          {label}
          {glass}
        </>
      ) : (
        <>
          <View style={{ alignItems: isRTL ? 'flex-end' : 'flex-start' }}>{glass}</View>
          {label}
        </>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  fill: { borderRadius: 28, minHeight: 44, overflow: 'hidden' },
  glass: { backgroundColor: GLASS, alignItems: 'center', justifyContent: 'center' },
  wideText: { flex: 1 },
  titleRow: { alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { color: WHITE, fontFamily: 'ReadexPro_700Bold' },
  sub: { color: WHITE, marginTop: 6, fontSize: TYPE.caption, lineHeight: 21, fontFamily: 'Almarai_400Regular' },
  badge: { backgroundColor: WHITE, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: TYPE.dense, fontFamily: 'ReadexPro_600SemiBold' },
});
