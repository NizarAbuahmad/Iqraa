/**
 * One bar of rhythm on a single-line staff, with its time signature. Vector
 * only (react-native-svg). Music is not mirrored: the bar always reads left to
 * right, in an RTL screen too. Positions are proportional to duration, so a
 * half note takes twice the room of a quarter.
 *
 * Quarter, half, whole, eighth and sixteenth notes; quarter, half and whole
 * rests, and eighth/sixteenth rests as a simple stroke and dot. Check it
 * against the book's own page (the library's book pictures) before shipping.
 */
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { Bar, RhythmEvent, TimeSig } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { PAD_L, barWidth, symbolXs } from '@/services/music/notationLayout';

const H = 84;
const LINE = 54;

function NoteSymbol({ e, cx, ink }: { e: RhythmEvent; cx: number; ink: string }) {
  if (e.rest) {
    switch (e.value) {
      case 'half':
        return <Rect x={cx - 7} y={LINE - 5} width={14} height={5} fill={ink} />;
      case 'whole':
        return <Rect x={cx - 7} y={LINE} width={14} height={5} fill={ink} />;
      case 'quarter':
        return <Path d={`M${cx - 3} ${LINE - 18} l7 8 l-6 7 l7 8 q-7 1 -4 8`} fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />;
      default:
        return (
          <>
            <Path d={`M${cx + 4} ${LINE - 14} l-8 22`} stroke={ink} strokeWidth={2} strokeLinecap="round" />
            <Circle cx={cx - 2} cy={LINE - 8} r={2.4} fill={ink} />
            {e.value === 'sixteenth' ? <Circle cx={cx - 4} cy={LINE - 1} r={2.4} fill={ink} /> : null}
          </>
        );
    }
  }
  const hollow = e.value === 'half' || e.value === 'whole';
  const stem = e.value !== 'whole';
  const sx = cx + 5.4;
  return (
    <>
      <Ellipse
        cx={cx}
        cy={LINE}
        rx={e.value === 'whole' ? 7.5 : 5.8}
        ry={4.2}
        transform={`rotate(-20 ${cx} ${LINE})`}
        fill={hollow ? 'none' : ink}
        stroke={ink}
        strokeWidth={1.8}
      />
      {stem ? <Line x1={sx} y1={LINE - 1} x2={sx} y2={LINE - 32} stroke={ink} strokeWidth={1.8} strokeLinecap="round" /> : null}
      {e.value === 'eighth' || e.value === 'sixteenth' ? <Path d={`M${sx} ${LINE - 32} q11 5 8 17`} fill="none" stroke={ink} strokeWidth={1.8} strokeLinecap="round" /> : null}
      {e.value === 'sixteenth' ? <Path d={`M${sx} ${LINE - 25} q11 5 8 17`} fill="none" stroke={ink} strokeWidth={1.8} strokeLinecap="round" /> : null}
    </>
  );
}

export function BarNotation({ bar, sig, active = -1, label, accents = [] }: { bar: Bar; sig: TimeSig; active?: number; label: string; accents?: readonly number[] }) {
  const colors = useColors();
  const ink = colors.foreground;
  const W = barWidth(bar);
  const xs = symbolXs(bar);
  const symbols = bar.map((e, i) => {
    const cx = xs[i]!;
    return (
      <React.Fragment key={i}>
        {i === active ? <Rect x={cx - 12} y={8} width={26} height={H - 16} rx={8} fill={colors.selected} /> : null}
        <NoteSymbol e={e} cx={cx} ink={ink} />
        {accents.includes(i) ? <Path d={`M${cx - 4} 4 L${cx + 8} 9 L${cx - 4} 14`} fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" /> : null}
      </React.Fragment>
    );
  });
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: '100%', maxWidth: 420, alignSelf: 'center', direction: 'ltr' }}>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ aspectRatio: W / H }}>
        <Line x1={PAD_L - 6} y1={LINE} x2={W - 4} y2={LINE} stroke={ink} strokeWidth={1.4} />
        <Line x1={PAD_L - 6} y1={LINE - 16} x2={PAD_L - 6} y2={LINE + 16} stroke={ink} strokeWidth={1.4} />
        <Line x1={W - 4} y1={LINE - 16} x2={W - 4} y2={LINE + 16} stroke={ink} strokeWidth={1.4} />
        <SvgText x={18} y={LINE - 4} fontSize={22} fontWeight="700" textAnchor="middle" fill={ink}>{String(sig.beats)}</SvgText>
        <SvgText x={18} y={LINE + 19} fontSize={22} fontWeight="700" textAnchor="middle" fill={ink}>{String(sig.unit)}</SvgText>
        {symbols}
      </Svg>
    </View>
  );
}
