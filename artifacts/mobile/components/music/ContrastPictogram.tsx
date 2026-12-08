import React from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';
import type { Contrast } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';

type P = { ink: string; fill: string };
const S = { strokeWidth: 5, strokeLinecap: 'round' as const, fill: 'none' };

const Speaker = ({ ink, fill }: P) => <Path d="M14 40 H28 L48 24 V76 L28 60 H14 Z" fill={fill} stroke={ink} strokeWidth={4} strokeLinejoin="round" />;
const Loud = (p: P) => (<G><Speaker {...p} /><Path d="M58 38 Q66 50 58 62" stroke={p.ink} {...S} /><Path d="M66 28 Q80 50 66 72" stroke={p.ink} {...S} /><Path d="M74 18 Q94 50 74 82" stroke={p.ink} {...S} /></G>);
const Soft = (p: P) => (<G><Speaker {...p} /><Path d="M58 38 Q66 50 58 62" stroke={p.ink} {...S} /></G>);
const Fast = ({ ink, fill }: P) => (
  <G>
    <Ellipse cx={52} cy={62} rx={26} ry={16} fill={fill} stroke={ink} strokeWidth={3} />
    <Circle cx={82} cy={52} r={11} fill={fill} stroke={ink} strokeWidth={3} />
    <Ellipse cx={78} cy={30} rx={4} ry={13} fill={fill} stroke={ink} strokeWidth={3} />
    <Ellipse cx={88} cy={31} rx={4} ry={12} fill={fill} stroke={ink} strokeWidth={3} />
    <Line x1={4} y1={50} x2={18} y2={50} stroke={ink} {...S} strokeWidth={4} />
    <Line x1={2} y1={64} x2={16} y2={64} stroke={ink} {...S} strokeWidth={4} />
    <Line x1={6} y1={78} x2={20} y2={78} stroke={ink} {...S} strokeWidth={4} />
  </G>
);
const Slow = ({ ink, fill }: P) => (
  <G>
    <Path d="M20 70 A30 30 0 0 1 80 70 Z" fill={fill} stroke={ink} strokeWidth={3} strokeLinejoin="round" />
    <Circle cx={88} cy={64} r={8} fill={fill} stroke={ink} strokeWidth={3} />
    <Rect x={30} y={70} width={9} height={11} rx={3} fill={ink} />
    <Rect x={60} y={70} width={9} height={11} rx={3} fill={ink} />
  </G>
);
const Long = ({ ink, fill }: P) => <Rect x={8} y={40} width={84} height={20} rx={10} fill={fill} stroke={ink} strokeWidth={3} />;
const Short = ({ ink, fill }: P) => <Rect x={36} y={40} width={28} height={20} rx={10} fill={fill} stroke={ink} strokeWidth={3} />;
const Dots = ({ xs, fill, ink }: P & { xs: readonly number[] }) => (<G>{xs.map(x => <Circle key={x} cx={x} cy={50} r={7} fill={fill} stroke={ink} strokeWidth={2} />)}</G>);
const Steady = (p: P) => <Dots {...p} xs={[14, 32, 50, 68, 86]} />;
const Unsteady = (p: P) => <Dots {...p} xs={[10, 20, 56, 66, 90]} />;
const Thin = ({ ink, fill }: P) => <Rect x={47} y={10} width={6} height={80} rx={3} fill={fill} stroke={ink} strokeWidth={2} />;
const Thick = ({ ink, fill }: P) => <Rect x={36} y={10} width={28} height={80} rx={8} fill={fill} stroke={ink} strokeWidth={3} />;
const Up = ({ ink }: P) => (<G><Path d="M12 82 H34 V64 H56 V46 H78 V28" stroke={ink} {...S} /><Path d="M68 38 L78 26 L88 38" stroke={ink} {...S} /></G>);
const Down = ({ ink }: P) => (<G><Path d="M12 28 H34 V46 H56 V64 H78 V82" stroke={ink} {...S} /><Path d="M68 72 L78 84 L88 72" stroke={ink} {...S} /></G>);

const DRAW: Record<Contrast, readonly [React.FC<P>, React.FC<P>]> = {
  loudness: [Loud, Soft],
  tempo: [Fast, Slow],
  length: [Long, Short],
  regularity: [Steady, Unsteady],
  pitch: [Thin, Thick], // رفيع is "thin", غليظ is "thick": the book's own words are the picture
  direction: [Up, Down],
};

/** The drawing of one pole of a contrast. Decorative: the ask's words carry the meaning. */
export function ContrastPictogram({ contrast, pole, size = 96 }: { contrast: Contrast; pole: 0 | 1; size?: number }) {
  const colors = useColors();
  const Draw = DRAW[contrast][pole];
  return (
    <Svg viewBox="0 0 100 100" width={size} height={size} accessibilityElementsHidden aria-hidden>
      <Draw ink={colors.foreground} fill={colors.primary} />
    </Svg>
  );
}
