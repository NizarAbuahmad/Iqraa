import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PAPER, type Figure } from '@workspace/curriculum/art';
import { RADIUS } from '@/constants/theme';
import { layoutFigure } from '@/services/art/figureLayout';

/**
 * Paints one figure (`@workspace/curriculum/art`) on a fixed light paper panel. The paper and the figure's colours are
 * lesson content, not theme: they read the same in dark mode and a pale colour is never lost against the card. The panel
 * is left-to-right whatever the language, so a row or a gradation is not mirrored under Arabic.
 */
export function ArtFigure({ figure, width }: { figure: Figure; width: number }) {
  const { w, h, prims } = useMemo(() => layoutFigure(figure), [figure]);
  const height = (width * h) / w;
  return (
    <View style={{ width, height, borderRadius: RADIUS.md, backgroundColor: PAPER, direction: 'ltr' }} accessible={false}>
      <Svg width={width} height={height} viewBox={`0 0 ${w} ${h}`}>
        {prims.map((p, i) => (
          <Path
            key={i}
            d={p.d}
            fill={p.fill}
            stroke={p.stroke}
            strokeWidth={p.strokeWidth}
            strokeDasharray={p.dash ? p.dash.join(' ') : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </Svg>
    </View>
  );
}
