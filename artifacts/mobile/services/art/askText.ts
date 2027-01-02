/**
 * Which words go with an ask, a colour and a sort's two bins. Pure, so `node --test` can check that every key exists in
 * both languages (`artAskText.test.ts`); the views turn a key into text with `t`.
 */
import type { Ask, ColourName, SortRule } from '@workspace/curriculum/art';

export type AskText = { key: string; colour?: ColourName; n?: number };

export function askText(ask: Ask): AskText {
  switch (ask.type) {
    case 'stroke-style': return { key: { curved: 'artAskCurved', zigzag: 'artAskZigzag', dotted: 'artAskDotted', straight: 'artAskStraight' }[ask.style] };
    case 'orientation': return { key: ask.orientation === 'horizontal' ? 'artAskHorizontal' : 'artAskVertical' };
    case 'weight': return { key: ask.weight === 'thick' ? 'artAskThick' : 'artAskThin' };
    case 'shape': return { key: { circle: 'artAskCircle', square: 'artAskSquare', triangle: 'artAskTriangle', rectangle: 'artAskRectangle' }[ask.shape] };
    case 'colour': return { key: 'artAskColour', colour: ask.colour };
    case 'symmetric': return { key: ask.value ? 'artAskSymmetric' : 'artAskNotSymmetric' };
    case 'distance': return { key: ask.value === 'near' ? 'artAskNear' : 'artAskFar' };
    case 'repeats': return { key: ask.value ? 'artAskRepeats' : 'artAskNoRepeat' };
    case 'tone': return { key: ask.which === 'darkest' ? 'artAskDarkest' : 'artAskLightest' };
    case 'gradation': return { key: 'artAskGradation' };
    case 'odd': return { key: 'artAskOdd' };
    case 'radial': return { key: ask.value ? 'artAskRadial' : 'artAskNotRadial' };
    case 'radial-count': return { key: 'artAskRadialCount', n: ask.n };
    case 'depth': return { key: 'artAskDepth' };
    case 'receding': return { key: 'artAskReceding' };
    case 'monochrome': return { key: ask.value ? 'artAskMono' : 'artAskNotMono' };
    case 'shadow-side': return { key: 'artAskShadowSide' };
    case 'shadow-length': return { key: ask.which === 'longest' ? 'artAskShadowLong' : 'artAskShadowShort' };
    case 'dominant': return { key: ask.value ? 'artAskDominant' : 'artAskNoDominant' };
    case 'hatch': return { key: ask.directions === 'one' ? 'artAskHatchOne' : 'artAskHatchTwo' };
    case 'hatch-dark': return { key: ask.which === 'darkest' ? 'artAskHatchDarkest' : 'artAskHatchLightest' };
    case 'space': return { key: ask.which === 'positive' ? 'artAskSpacePositive' : 'artAskSpaceNegative' };
    case 'complementary': return { key: ask.value ? 'artAskComplementary' : 'artAskNotComplementary' };
    case 'complement-of': return { key: 'artAskComplementOf', colour: ask.colour };
    case 'proportion': return { key: 'artAskProportion' };
    case 'converge': return { key: ask.value ? 'artAskConverge' : 'artAskNotConverge' };
    case 'vp-on-horizon': return { key: 'artAskVpHorizon' };
    case 'vp-side': return { key: { left: 'artAskVpLeft', centre: 'artAskVpCentre', right: 'artAskVpRight' }[ask.side] };
  }
}

/** `red` → `artColourRed`. */
export const colourKey = (c: ColourName): string => `artColour${c.charAt(0).toUpperCase()}${c.slice(1)}`;

/** The two bin labels of a sort, in bin order (0 first). */
export const BIN_KEYS: Record<SortRule['type'], readonly [string, string]> = {
  temperature: ['artBinWarm', 'artBinCool'],
  'primary-secondary': ['artBinPrimary', 'artBinSecondary'],
  value: ['artBinLight', 'artBinDark'],
};
