/**
 * The treble staff: five lines, one note head, a hand-drawn treble clef, and (for a `place` item) nine tap bands, one
 * per position. Vector only (react-native-svg). Never mirrored: music reads left to right in an RTL screen. The clef
 * is drawn as a path, not the Unicode character, which Android system fonts and many web fonts lack. The path is a
 * first drawing: compare it with the book's page and adjust it in a browser before shipping.
 */
import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path } from 'react-native-svg';
import { STAFF_POSITIONS, type Clef } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { CLEF_SCALE, STAFF_VIEW, staffGeometry, staffLineYs } from '@/services/music/staff';

const { W, H, CLEF_W, LEFT, RIGHT, NOTE_X, STEP, BOTTOM_Y } = STAFF_VIEW;

// Drawn on a grid whose bottom line is y=100 and line gap 16; CLEF_SCALE and the transforms below fit it to the staff.
const TREBLE =
  'M 52 87 C 46 89 41 82 46 76 C 53 69 66 73 67 85 C 68 99 54 104 46 100 C 36 94 33 78 41 62 C 47 48 56 34 54 20 C 53 11 48 10 46 17 C 43 28 49 42 51 58 C 52 78 55 104 52 118 C 50 128 37 127 36 119 C 35 112 44 109 46 115';
const BASS = 'M 30 52 C 50 48 64 58 62 72 C 60 88 46 100 28 110';

// Maps the drawing grid (bottom line y=100) onto the staff's bottom line.
const FIT_Y = BOTTOM_Y - 100 * CLEF_SCALE;
const FIT_X = -30;

function ClefPath({ clef, ink }: { clef: Clef; ink: string }) {
  const stroke = { fill: 'none', stroke: ink, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  if (clef === 'bass') {
    return (
      <G transform={`translate(${FIT_X} ${FIT_Y}) scale(${CLEF_SCALE})`}>
        <Path d={BASS} {...stroke} />
        <Circle cx={30} cy={52} r={4} fill={ink} />
        <Circle cx={72} cy={44} r={2.6} fill={ink} />
        <Circle cx={72} cy={60} r={2.6} fill={ink} />
      </G>
    );
  }
  // The reversed clef is the treble clef mirrored about the clef box's middle.
  const flip = clef === 'reversed';
  const transform = flip ? `translate(${CLEF_W + 15} ${FIT_Y}) scale(${-CLEF_SCALE} ${CLEF_SCALE})` : `translate(${FIT_X} ${FIT_Y}) scale(${CLEF_SCALE})`;
  return (
    <G transform={transform}>
      <Path d={TREBLE} {...stroke} />
    </G>
  );
}

function Lines({ ink, from, to }: { ink: string; from: number; to: number }) {
  return (
    <>
      {staffLineYs().map(y => (
        <Line key={y} x1={from} y1={y} x2={to} y2={y} stroke={ink} strokeWidth={1.4} />
      ))}
    </>
  );
}

function NoteHead({ pos, ink, faint }: { pos: number; ink: string; faint?: boolean }) {
  const { y } = staffGeometry(pos);
  const up = pos < 4; // the stem goes up from low notes, down from the rest
  const sx = up ? NOTE_X + 10.5 : NOTE_X - 10.5;
  return (
    <G opacity={faint ? 0.45 : 1}>
      <Ellipse cx={NOTE_X} cy={y} rx={11} ry={7.5} transform={`rotate(-20 ${NOTE_X} ${y})`} fill={ink} />
      <Line x1={sx} y1={y} x2={sx} y2={up ? y - 4 * STEP * 1.2 : y + 4 * STEP * 1.2} stroke={ink} strokeWidth={2.2} strokeLinecap="round" />
    </G>
  );
}

export function StaffNotation({ note, ghost, onTap, blocked = [], bandLabel, label }: { note?: number; ghost?: number | null; onTap?: (pos: number) => void; blocked?: readonly number[]; bandLabel?: (pos: number) => string; label: string }) {
  const colors = useColors();
  const ink = colors.foreground;
  return (
    <View accessible={!onTap} accessibilityRole="image" accessibilityLabel={label} style={{ width: '100%', maxWidth: 400, alignSelf: 'center', direction: 'ltr', aspectRatio: W / H }}>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ position: 'absolute' }}>
        <Lines ink={ink} from={LEFT} to={RIGHT} />
        <ClefPath clef="treble" ink={ink} />
        {blocked.map(p => {
          const y = staffGeometry(p).y;
          return <Line key={`x${p}`} x1={NOTE_X - 16} y1={y} x2={NOTE_X + 16} y2={y} stroke={colors.mutedForeground} strokeWidth={2} strokeLinecap="round" strokeDasharray="3 4" opacity={0.7} />;
        })}
        {ghost !== null && ghost !== undefined ? <NoteHead pos={ghost} ink={colors.primary} faint /> : null}
        {note !== undefined ? <NoteHead pos={note} ink={ink} /> : null}
      </Svg>
      {onTap
        ? Array.from({ length: STAFF_POSITIONS }, (_, p) => {
            const top = staffGeometry(p).y - STEP / 2;
            const off = blocked.includes(p);
            return (
              <Pressable
                key={p}
                onPress={() => onTap(p)}
                disabled={off}
                accessibilityRole="button"
                accessibilityLabel={bandLabel ? bandLabel(p) : label}
                aria-disabled={off}
                style={{ position: 'absolute', left: 0, right: 0, top: `${(top / H) * 100}%`, height: `${(STEP / H) * 100}%` }}
              />
            );
          })
        : null}
    </View>
  );
}

/** A staff with only a clef on it: one of the three choices of a `clef` item. */
export function ClefDrawing({ clef, label }: { clef: Clef; label: string }) {
  const colors = useColors();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: '100%', aspectRatio: CLEF_W / H, direction: 'ltr' }}>
      <Svg viewBox={`0 0 ${CLEF_W} ${H}`} width="100%" height="100%">
        <Lines ink={colors.foreground} from={LEFT} to={CLEF_W - 8} />
        <ClefPath clef={clef} ink={colors.foreground} />
      </Svg>
    </View>
  );
}
