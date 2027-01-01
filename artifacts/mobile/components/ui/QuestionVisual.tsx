/**
 * The drawing an exam question carries (`body.visual`). The server already
 * re-gates it before a student receives it; this gates again, because the
 * teacher's screen reads the stored body directly.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { drawingLabel } from '@/services/ai/bookFirst';
import { hasAnswerView, resolveFigure, type Figure, type FigureSide } from '@workspace/figure';
import { FigureView } from './FigureView';

export function questionVisualOf(body: Record<string, unknown>): Figure | null {
  return resolveFigure(body['visual']);
}

export function QuestionVisual({ body, lang }: { body: Record<string, unknown>; lang: 'ar' | 'en' }) {
  const figure = questionVisualOf(body);
  return figure ? <FigureView figure={figure} lang={lang} /> : null;
}

/** A drawing carried by a worksheet or quiz question: gated here again, because the stored paper is read directly. */
export function DrawnFigure({ figure, lang, side = 'question' }: { figure: unknown; lang: 'ar' | 'en'; side?: FigureSide }) {
  const gated = resolveFigure(figure);
  return gated ? <FigureView figure={gated} lang={lang} side={side} /> : null;
}

/**
 * A question's drawing as the teacher's KEY shows it: the same figure with its answer written in. Nothing for a kind without
 * an answer view (`hasAnswerView`: only a hundred chart with a blank and a fact triangle have one), so the key still shows no
 * figure for a number line, counters or a chart, as #1629 chose. Gated here again, like `DrawnFigure`.
 */
export function KeyFigure({ figure, lang }: { figure: unknown; lang: 'ar' | 'en' }) {
  const gated = resolveFigure(figure);
  return gated && hasAnswerView(gated) ? <FigureView figure={gated} lang={lang} side="answer" /> : null;
}

/** A lesson plan’s or activity’s book drawings, each under the number the text calls it by. */
export function BookDrawings({ figures, lang }: { figures: unknown[] | undefined; lang: 'ar' | 'en' }) {
  const colors = useColors();
  return (
    <>
      {figures?.map((figure, i) => (
        <View key={i}>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: 'center' }}>{drawingLabel(i, lang === 'ar')}</Text>
          <DrawnFigure figure={figure} lang={lang} />
        </View>
      ))}
    </>
  );
}
