/**
 * One tile of the library's front grid, as a colour block (bold direction, slice C,
 * 2026-12-09; spec item 6): a solid fill, white text, radius 28, at least 176 high, and a
 * large faded glyph (x², H₂O, ق…) bleeding off the top corner. The fill and the glyph come
 * from `services/libraryTiles.ts`; a corner's tile wears that corner's own band colour,
 * so its hue is learned before the corner is entered.
 *
 * The fill is the same in light and dark mode, so the text is fixed white and nothing
 * here reads the theme (`libraryTiles.test.ts` measures white on every fill, and on the
 * fill under the watermark, at 4.5:1 and fails this file if it asks for `useColors()` or
 * `palette`). The watermark is decoration: hidden from screen readers, never takes a touch,
 * and does not scale with the user's text size.
 *
 * The tile GROWS with its content (`minHeight`, never a fixed height): a two-line title and
 * a two-line description need 144 points inside the padding, which is more than 176 leaves,
 * so a fixed height would cut the description on a narrow phone or at a large text size.
 * Tiles in one row stay equal (the cell stretches and the tile fills it). Only the watermark
 * is clipped: it lives in its own rounded, clipped layer, so the tile itself clips nothing
 * (and has no shadow to lose; see Surface.tsx). The accessibility label is «title, line».
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { GlyphId } from '@/constants/glyphs';
import { ConceptIcon } from '@/components/ui/Glyph';
import { useLanguage } from '@/context/LanguageContext';
import { TYPE } from '@/constants/theme';
import { Entrance } from '@/components/ui/Entrance';
import { PressableScale } from '@/components/ui/PressableScale';
import {
  DESC_LINE,
  GLASS_BOX,
  TILE_HEIGHT,
  TILE_PAD,
  TILE_RADIUS,
  TILE_TEXT,
  TITLE_LINE,
  WATERMARK_ALPHA,
  tileFill,
  watermarkFor,
  type LibraryTileKey,
} from '@/services/libraryTiles';

type Props = {
  /** Position in the grid, for the entrance stagger. */
  index: number;
  /** Which tile this is: it decides the fill and the watermark. */
  tileKey: LibraryTileKey;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  /** Iqraa's own drawing (a corner's), drawn in place of `icon`. */
  glyph?: GlyphId;
  title: string;
  desc: string;
  /** The «my exams» waiting count is a call to act: its line is bold. */
  descStrong?: boolean;
  /** The cell's width in points; the screen measures its track and divides it. */
  width: number;
  onPress: () => void;
};

const GLASS = 'rgba(255,255,255,0.2)';

export function LibraryTile({ index, tileKey, icon, glyph, title, desc, descStrong, width, onPress }: Props) {
  const { isRTL } = useLanguage();
  const align = isRTL ? 'right' as const : 'left' as const;
  const mark = watermarkFor(tileKey);

  return (
    <Entrance index={index} style={{ width }}>
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${desc}`}
        style={[styles.tile, { backgroundColor: tileFill(tileKey) }]}
      >
        {/* The watermark sits on the side away from the text, bleeding off the top corner, in a layer that clips it to the tile's shape. */}
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
          style={styles.markLayer}
        >
          <Text
            allowFontScaling={false}
            selectable={false}
            style={[
              styles.mark,
              isRTL ? { left: -6 } : { right: -6 },
              { fontSize: mark.size, lineHeight: mark.line, color: `rgba(255,255,255,${WATERMARK_ALPHA})` },
            ]}
          >
            {mark.text}
          </Text>
        </View>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.glass, { alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}
        >
          <ConceptIcon icon={icon} glyph={glyph} size={24} color={TILE_TEXT} />
        </View>
        <View>
          <Text numberOfLines={2} style={[styles.title, { textAlign: align }]}>
            {title}
          </Text>
          <Text
            numberOfLines={2}
            style={[styles.desc, { textAlign: align, fontFamily: descStrong ? 'ReadexPro_700Bold' : 'Almarai_400Regular' }]}
          >
            {desc}
          </Text>
        </View>
      </PressableScale>
    </Entrance>
  );
}

const styles = StyleSheet.create({
  // Grows with its content; `flexGrow` fills the stretched cell so a row's tiles are one height.
  tile: {
    flexGrow: 1,
    minHeight: TILE_HEIGHT,
    borderRadius: TILE_RADIUS,
    padding: TILE_PAD,
    justifyContent: 'space-between',
  },
  markLayer: { ...StyleSheet.absoluteFillObject, borderRadius: TILE_RADIUS, overflow: 'hidden', pointerEvents: 'none' },
  mark: { position: 'absolute', top: -8, fontFamily: 'ReadexPro_700Bold' },
  glass: {
    width: GLASS_BOX,
    height: GLASS_BOX,
    borderRadius: 14,
    backgroundColor: GLASS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: TILE_TEXT, fontSize: TYPE.headline, lineHeight: TITLE_LINE, fontFamily: 'ReadexPro_700Bold' },
  desc: { color: TILE_TEXT, marginTop: 2, fontSize: TYPE.caption, lineHeight: DESC_LINE },
});
