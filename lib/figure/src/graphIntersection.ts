/**
 * A system of two lines asked to be solved by graphing is answered by the point where they meet, so a drawing that prints
 * that point as a labelled dot hands the student the answer. `graphMarksIntersection` is the server's backstop for the
 * prompt rule «never mark the intersection»: true when a labelled point sits at an x where its own function and another
 * drawn function agree. A given point elsewhere on a line is fine, and so is a graph of one function.
 */
import { compileExpression } from './expression.ts';
import type { Figure } from './types.ts';

export function graphMarksIntersection(figure: Figure): boolean {
  if (figure.kind !== 'function-graph' || figure.functions.length < 2 || !figure.points?.length) return false;
  const compiled = figure.functions.map(f => compileExpression(f.expr));
  return figure.points.some(p => {
    const own = compiled[p.on ?? 0]?.(p.at);
    if (own === null || own === undefined || !Number.isFinite(own)) return false;
    return compiled.some((fn, i) => {
      if (i === (p.on ?? 0) || !fn) return false;
      const other = fn(p.at);
      return other !== null && Number.isFinite(other) && Math.abs(own - other) <= 1e-6 * Math.max(1, Math.abs(own), Math.abs(other));
    });
  });
}
