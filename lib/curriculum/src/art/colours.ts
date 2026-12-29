/**
 * The art room's colours (docs/superpowers/specs/2026-12-20-art-room-slice-1-design.md). A figure names a colour; this table
 * is the only place a name becomes a hex, and the mixing, warm/cool and tone rules all read it, so a key cannot disagree
 * with what the child sees. Figure colours are lesson content: they do not come from the theme.
 */
export const COLOURS = {
  red: '#D62828',
  yellow: '#F4C20D',
  blue: '#1D4ED8',
  orange: '#F28C28',
  green: '#2E9E4F',
  purple: '#7E3FBF',
  pink: '#EC4899',
  brown: '#8B5A2B',
} as const;
export type ColourName = keyof typeof COLOURS;
export const COLOUR_NAMES = Object.keys(COLOURS) as ColourName[];

export const PRIMARY: readonly ColourName[] = ['red', 'yellow', 'blue'];
export const SECONDARY: readonly ColourName[] = ['orange', 'green', 'purple'];
export const WARM: readonly ColourName[] = ['red', 'orange', 'yellow'];
export const COOL: readonly ColourName[] = ['blue', 'green', 'purple'];

/** The book's mixes. Order does not matter; anything else is not a mix the lessons teach. */
const MIXES: Readonly<Record<string, ColourName>> = { 'red+yellow': 'orange', 'blue+red': 'purple', 'blue+yellow': 'green' };
export const mix = (a: ColourName, b: ColourName): ColourName | null => MIXES[[a, b].sort().join('+')] ?? null;

export const temperature = (c: ColourName): 'warm' | 'cool' | null => (WARM.includes(c) ? 'warm' : COOL.includes(c) ? 'cool' : null);

/** The colour opposite on the wheel: red-green, blue-orange, yellow-purple. Pink and brown are not on the wheel. */
const COMPLEMENTS: Readonly<Partial<Record<ColourName, ColourName>>> = {
  red: 'green', green: 'red', blue: 'orange', orange: 'blue', yellow: 'purple', purple: 'yellow',
};
export const complementOf = (c: ColourName): ColourName | null => COMPLEMENTS[c] ?? null;

/** 0 is the lightest tint, 2 is the colour itself, 4 is the darkest shade. */
export type Tone = 0 | 1 | 2 | 3 | 4;

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (c: readonly number[]): string => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const toward = (hex: string, target: [number, number, number], f: number): string => toHex(rgb(hex).map((v, i) => v + (target[i]! - v) * f));

export function toneHex(c: ColourName, tone: Tone): string {
  const base = COLOURS[c];
  if (tone === 2) return base;
  return tone < 2 ? toward(base, [255, 255, 255], (2 - tone) * 0.4) : toward(base, [0, 0, 0], (tone - 2) * 0.35);
}

const lin = (v: number): number => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
/** WCAG relative luminance of a #RRGGBB colour. */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map(lin) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** Every figure is drawn on this paper with this outline, so a pale colour (yellow) is never lost against it. */
export const PAPER = '#FBFAF6';
export const INK = '#1F2937';
/** A cast shadow's grey, drawn under an object. */
export const SHADOW = '#9AA3B0';
