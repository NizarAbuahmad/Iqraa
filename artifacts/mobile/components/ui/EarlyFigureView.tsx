/**
 * An early-grade figure on a card: number line, ten frame, hundred chart or
 * fact triangle. The geometry is `layoutEarly` in lib/figure — the same
 * primitives the SVG export paints; this only maps roles to the theme.
 * Colour is never the only cue: the answer view prints the number as well.
 */
import React, { useMemo, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { earlyAltText, earlySize, layoutEarly, type EarlyFigure, type FigureMode, type Role } from '@workspace/figure';
import { useColors } from '@/hooks/useColors';
import { readableOn } from '@/services/readableColor';

const ACCENT = '#2563EB';
const ANSWER = '#15803D';
const ADDED = '#DC2626';
/** U+202D … U+202C: Arabic-Indic digits next to + − × scramble without it («+٣» prints «٣+»). */
const LRO = '\u202D';
const PDF = '\u202C';
const hasOperator = (s: string) => /[+\u2212\u00D7]/.test(s);

export function EarlyFigureView({ figure, lang, mode }: { figure: EarlyFigure; lang: 'ar' | 'en'; mode: FigureMode }) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  // The inner box: the measured outer size less the 1px border on both sides.
  const inner = Math.max(0, width - 2);
  const box = useMemo(() => earlySize(figure, inner), [figure, inner]);
  const prims = useMemo(() => (inner > 0 ? layoutEarly(figure, box, mode, lang) : []), [figure, box, mode, lang, inner]);
  const paint = useMemo<Record<Role, string>>(() => ({
    ink: colors.foreground,
    muted: colors.mutedForeground,
    grid: colors.border,
    accent: readableOn(ACCENT, colors.card, 3),
    answer: readableOn(ANSWER, colors.card, 4.5),
    tint: ACCENT,
    dot: readableOn(ACCENT, colors.card, 3),
    added: readableOn(ADDED, colors.card, 3),
    empty: colors.card,
  }), [colors]);
  const c = (r: Role | undefined) => (r ? paint[r] : 'none');
  // A 12px jump label needs 4.5:1; the arrow it sits on only needs 3:1.
  const labelAccent = useMemo(() => readableOn(ACCENT, colors.card, 4.5), [colors.card]);
  const ct = (r: Role) => (r === 'accent' ? labelAccent : paint[r]);

  return (
    <View
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel={earlyAltText(figure, lang, mode)}
      // RTL here is hand-made, so a narrower figure is pushed to the text's edge by hand.
      style={{ marginTop: 12, width: '100%', maxWidth: 420, alignSelf: lang === 'ar' ? 'flex-end' : 'flex-start', borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius, overflow: 'hidden', backgroundColor: colors.card }}
    >
      {inner > 0 ? (
        <Svg width={box.w} height={box.h}>
          <G>
            {prims.map((p, i) => {
              if (p.t === 'line') return <Line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={c(p.role)} strokeWidth={1.5} />;
              if (p.t === 'rect') return <Rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} fill={c(p.fill)} fillOpacity={p.fill === 'tint' ? 0.22 : 1} stroke={c(p.stroke)} strokeWidth={1.5} strokeDasharray={p.dashed ? '4 3' : undefined} />;
              if (p.t === 'circle') return <Circle key={i} cx={p.cx} cy={p.cy} r={p.r} fill={c(p.fill)} stroke={c(p.stroke)} strokeWidth={1.5} />;
              if (p.t === 'path') return <Path key={i} d={p.d} fill={c(p.fill)} stroke={c(p.stroke)} strokeWidth={2} />;
              return (
                <SvgText key={i} x={p.x} y={p.y} fill={ct(p.role)} fontSize={p.size} fontFamily="ReadexPro_600SemiBold" textAnchor={p.anchor}>
                  {hasOperator(p.s) ? `${LRO}${p.s}${PDF}` : p.s}
                </SvgText>
              );
            })}
          </G>
        </Svg>
      ) : null}
    </View>
  );
}
