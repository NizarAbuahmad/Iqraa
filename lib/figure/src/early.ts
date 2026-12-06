import type { EarlyFigure, Figure } from './types.ts';

export type FigureMode = 'question' | 'answer';

export const EARLY_KINDS = ['number-line', 'ten-frame', 'hundred-chart', 'fact-triangle'] as const;

export const isEarlyFigure = (f: Figure): f is EarlyFigure => (EARLY_KINDS as readonly string[]).includes(f.kind);
