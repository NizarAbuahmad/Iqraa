/**
 * A figure that is not on the coordinate plane, drawn from the primitives `layoutAngles` (and later
 * kinds) produce. Same geometry as `figureSvg`, so the screen and the printout agree.
 */
import React, { useMemo, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { figureAltText, isPictureFigure, layoutPicture, layoutAngles, layoutChart, layoutCircle, layoutColumnMult, layoutCounters, layoutFactTriangle, layoutHundredChart, layoutNumberLine, layoutShape, layoutTriangles, type AnglesFigure, type ChartFigure, type CircleFigure, type ColumnMultFigure, type CountersFigure, type FactTriangleFigure, type FigureSide, type HundredChartFigure, type NumberLineFigure, type PictureFigure, type ShapeFigure, type Tone, type TrianglesFigure } from '@workspace/figure';
import { useColors } from '@/hooks/useColors';
import { readableOn } from '@/services/readableColor';

const HEIGHT = 240;
const BORDER = 1;
const MAX_WIDTH = 520;

/** `side` is `'answer'` only on the teacher's key (`hasAnswerView`): a hundred chart's blanks and a fact triangle's corner written in. Any other kind draws as the question. */
export function DrawingView({ figure, lang, side = 'question' }: { figure: AnglesFigure | ShapeFigure | TrianglesFigure | NumberLineFigure | CountersFigure | ChartFigure | HundredChartFigure | FactTriangleFigure | ColumnMultFigure | CircleFigure | PictureFigure; lang: 'ar' | 'en'; side?: FigureSide }) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const W = Math.max(0, width - 2 * BORDER);
  const H = HEIGHT - 2 * BORDER;
  const drawing = useMemo(() => (W > 0 ? (isPictureFigure(figure) ? layoutPicture(figure, { w: W, h: H }, lang) : figure.kind === 'circle' ? layoutCircle(figure, { w: W, h: H }, lang) : figure.kind === 'shape' ? layoutShape(figure, { w: W, h: H }, lang) : figure.kind === 'triangles' ? layoutTriangles(figure, { w: W, h: H }, lang) : figure.kind === 'number-line' ? layoutNumberLine(figure, { w: W, h: H }, lang) : figure.kind === 'counters' ? layoutCounters(figure, { w: W, h: H }, lang) : figure.kind === 'chart' ? layoutChart(figure, { w: W, h: H }, lang) : figure.kind === 'hundred-chart' ? layoutHundredChart(figure, { w: W, h: H }, lang, side) : figure.kind === 'fact-triangle' ? layoutFactTriangle(figure, { w: W, h: H }, lang, side) : figure.kind === 'column-mult' ? layoutColumnMult(figure, { w: W, h: H }, lang) : layoutAngles(figure, { w: W, h: H }, lang)) : null), [figure, W, H, lang, side]);
  const tone = useMemo<Record<Tone, string>>(() => ({
    ink: colors.foreground,
    muted: colors.mutedForeground,
    accent: readableOn('#DC2626', colors.card, 4.5),
    mark: readableOn('#2563EB', colors.card, 4.5),
    green: readableOn('#15803D', colors.card, 4.5),
  }), [colors.foreground, colors.mutedForeground, colors.card]);

  return (
    <View
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel={figureAltText(figure, lang, side)}
      style={{ marginTop: 12, height: HEIGHT, width: '100%', maxWidth: MAX_WIDTH, alignSelf: lang === 'ar' ? 'flex-end' : 'flex-start', borderWidth: BORDER, borderColor: colors.border, borderRadius: colors.radius, overflow: 'hidden', backgroundColor: colors.card }}
    >
      {drawing ? (
        // A chart's scale numbers and stems, a hundred chart's rows and a fact triangle's corners read left to right (the printed one says so too, `drawingSvg`): without it an rtl page would flip them.
        <Svg width={W} height={H} style={figure.kind === 'chart' || figure.kind === 'hundred-chart' || figure.kind === 'fact-triangle' || figure.kind === 'column-mult' || figure.kind === 'triangles' || figure.kind === 'circle' || isPictureFigure(figure) ? { direction: 'ltr' } : undefined}>
          {drawing.prims.map((p, i) => {
            if (p.t === 'line') {
              return <Line key={i} x1={p.a.x} y1={p.a.y} x2={p.b.x} y2={p.b.y} stroke={tone[p.tone]} strokeWidth={2} strokeDasharray={p.dash ? '4 3' : undefined} />;
            }
            if (p.t === 'path') return <Path key={i} d={p.d} fill={p.fill ? tone[p.fill] : 'none'} fillOpacity={0.3} stroke={tone[p.tone]} strokeWidth={1.8} />;
            if (p.t === 'dot') return <Circle key={i} cx={p.at.x} cy={p.at.y} r={p.r} fill={tone[p.tone]} />;
            return (
              <SvgText key={i} x={p.at.x} y={p.at.y} fill={tone[p.tone]} fontSize={p.size ?? 14} fontFamily={p.bold ? 'ReadexPro_600SemiBold' : 'ReadexPro_500Medium'} textAnchor={p.anchor ?? 'start'}>
                {p.s}
              </SvgText>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}
