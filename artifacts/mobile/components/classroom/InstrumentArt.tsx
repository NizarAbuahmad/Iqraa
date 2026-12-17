import React from 'react';
import { Circle, G, Line, Polygon, Polyline, Text as SvgText } from 'react-native-svg';
import { DECK_ACCENT } from '@/services/deckTheme';
import {
  RULER_THICK,
  gripPoint,
  protractorPoint,
  rulerCorners,
  rulerEdge,
  type Grip,
  type Instruments,
  type Pt,
} from '@/services/boardInstruments';

/** Drawn in the board's own paper colours so they read on a white page; they are never exported. */
const BODY = '#F4C95D';
const BODY_LINE = '#B7791F';
const GRIP_R = 11;

/** A tick every this much along the ruler (stored units, about 25 px on a 1280 page), the fifth one longer. */
const TICK = 0.02;

const pts = (list: Pt[], w: number) => list.map(p => `${p.x * w},${p.y * w}`).join(' ');

/**
 * The ruler and the protractor on the page. `bodies` are drawn UNDER the strokes (ink beside the ruler's
 * edge keeps its colour, and what is traced inside the protractor stays clear); `grips` are the handles
 * that move and turn them, drawn on top of everything and only while touches can take hold of them.
 */
export function InstrumentArt({ instruments, canvasW, layer, digits }: {
  instruments: Instruments;
  canvasW: number;
  layer: 'bodies' | 'grips';
  /** Turns a protractor number into the language's digits. */
  digits: (n: number) => string;
}) {
  const { ruler, protractor } = instruments;
  const w = canvasW;
  const gripList: Grip[] = ['ruler-move', 'ruler-end', 'protractor-move', 'protractor-end'];
  return (
    <>
      {layer === 'bodies' && ruler ? <RulerArt ruler={ruler} w={w} /> : null}
      {layer === 'bodies' && protractor ? <ProtractorArt protractor={protractor} w={w} digits={digits} /> : null}
      {layer === 'grips'
        ? gripList.map(g => {
            const p = gripPoint(instruments, g);
            if (!p) return null;
            return (
              <G key={g}>
                <Circle cx={p.x * w} cy={p.y * w} r={GRIP_R} fill="#fff" fillOpacity={0.9} stroke={DECK_ACCENT} strokeWidth={2} />
                {g.endsWith('move') ? <Circle cx={p.x * w} cy={p.y * w} r={3} fill={DECK_ACCENT} /> : null}
              </G>
            );
          })
        : null}
    </>
  );
}

function RulerArt({ ruler, w }: { ruler: NonNullable<Instruments['ruler']>; w: number }) {
  const edge = rulerEdge(ruler);
  const dx = Math.cos(ruler.angle);
  const dy = Math.sin(ruler.angle);
  // Inward normal (towards the ruler's middle) from the drawing edge.
  const nx = -Math.sin(ruler.angle);
  const ny = Math.cos(ruler.angle);
  const ticks: React.ReactElement[] = [];
  const count = Math.floor(ruler.len / TICK);
  for (let i = 0; i <= count; i++) {
    const long = i % 5 === 0;
    const len = (long ? RULER_THICK * 0.45 : RULER_THICK * 0.25);
    const x = edge.a.x + dx * i * TICK;
    const y = edge.a.y + dy * i * TICK;
    ticks.push(
      <Line key={i} x1={x * w} y1={y * w} x2={(x + nx * len) * w} y2={(y + ny * len) * w} stroke={BODY_LINE} strokeWidth={long ? 1.5 : 1} />,
    );
  }
  return (
    <G pointerEvents="none">
      <Polygon points={pts(rulerCorners(ruler), w)} fill={BODY} fillOpacity={0.4} stroke={BODY_LINE} strokeWidth={1} />
      <Line x1={edge.a.x * w} y1={edge.a.y * w} x2={edge.b.x * w} y2={edge.b.y * w} stroke={BODY_LINE} strokeWidth={2} />
      {ticks}
    </G>
  );
}

function ProtractorArt({ protractor, w, digits }: { protractor: NonNullable<Instruments['protractor']>; w: number; digits: (n: number) => string }) {
  const arc: Pt[] = [];
  for (let d = 0; d <= 180; d += 5) arc.push(protractorPoint(protractor, d));
  const base0 = protractorPoint(protractor, 0);
  const base1 = protractorPoint(protractor, 180);
  const marks: React.ReactElement[] = [];
  for (let d = 0; d <= 180; d += 5) {
    const long = d % 10 === 0;
    const o = protractorPoint(protractor, d);
    const i = protractorPoint(protractor, d, long ? 0.9 : 0.94);
    marks.push(<Line key={d} x1={o.x * w} y1={o.y * w} x2={i.x * w} y2={i.y * w} stroke={BODY_LINE} strokeWidth={long ? 1.5 : 1} />);
  }
  const labels: React.ReactElement[] = [];
  for (let d = 0; d <= 180; d += 30) {
    const p = protractorPoint(protractor, d, 0.78);
    labels.push(
      <SvgText key={d} x={p.x * w} y={p.y * w + 4} fontSize={13} fill={BODY_LINE} textAnchor="middle">
        {digits(d)}
      </SvgText>,
    );
  }
  const c = { x: protractor.x * w, y: protractor.y * w };
  return (
    <G pointerEvents="none">
      <Polygon points={pts(arc, w)} fill={BODY} fillOpacity={0.3} stroke={BODY_LINE} strokeWidth={1} />
      <Polyline points={pts([base0, base1], w)} stroke={BODY_LINE} strokeWidth={2} />
      {marks}
      {labels}
      <Line x1={c.x - 7} y1={c.y} x2={c.x + 7} y2={c.y} stroke={BODY_LINE} strokeWidth={1.5} />
      <Line x1={c.x} y1={c.y - 7} x2={c.x} y2={c.y + 7} stroke={BODY_LINE} strokeWidth={1.5} />
    </G>
  );
}
