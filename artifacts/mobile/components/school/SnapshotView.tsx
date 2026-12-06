/**
 * A frozen copy, drawn read-only. An exam is numbered questions with their keys; every other
 * kind is the structured outline of its content (services/schoolReviewView.ts `outlineOf`).
 * LessonPlanView needs a typed LessonPlanOutput plus colours and a translator, which a snapshot
 * does not carry, so it is not used here (task 8 step 1): the outline serves every other kind.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useManagerText } from '@/components/school/ManagerPage';
import { examHeaderLine, formatMarks, outlineOf, questionMetaLine } from '@/services/schoolReviewView';
import type { ReviewKind } from '@/services/school';
import { SPACE } from '@/constants/theme';

function Outline({ value }: { value: unknown }) {
  const { body, lang } = useManagerText();
  return (
    <View style={{ gap: SPACE.xs }}>
      {outlineOf(value, 400, lang).map((l, i) => (
        <Text key={i} selectable style={[body, { paddingStart: Math.min(l.depth, 6) * SPACE.md }]}>{l.text}</Text>
      ))}
    </View>
  );
}

const hasContent = (v: unknown): boolean => outlineOf(v, 1).length > 0;

export function SnapshotView({ snapshot, kind }: { snapshot: Record<string, unknown>; kind: ReviewKind }) {
  const colors = useColors();
  const { ar, lang, caption, heading } = useManagerText();
  if (kind === 'evaluation' && Array.isArray(snapshot.questions)) {
    const qs = snapshot.questions as { body: unknown; expectedAnswer: unknown; marks?: string | number; rubric?: unknown; workedSteps?: unknown; type?: string; difficulty?: string }[];
    const header = examHeaderLine(snapshot, lang);
    return (
      <View style={{ gap: SPACE.lg }}>
        {!!header && <Text style={caption}>{header}</Text>}
        {qs.map((q, i) => (
          <View key={i} style={{ gap: SPACE.sm, padding: SPACE.md, borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius, backgroundColor: colors.card }}>
            <Text style={heading}>{ar ? `السؤال ${i + 1}` : `Question ${i + 1}`}{formatMarks(q.marks) !== null ? `  (${formatMarks(q.marks)})` : ''}</Text>
            {!!questionMetaLine(q as Record<string, unknown>, lang) && <Text style={caption}>{questionMetaLine(q as Record<string, unknown>, lang)}</Text>}
            <Outline value={q.body} />
            <Text style={[caption, { marginTop: SPACE.xs }]}>{ar ? 'الإجابة' : 'Answer'}</Text>
            <Outline value={q.expectedAnswer} />
            {hasContent(q.rubric) && (<><Text style={[caption, { marginTop: SPACE.xs }]}>{ar ? 'سلّم التصحيح' : 'Rubric'}</Text><Outline value={q.rubric} /></>)}
            {hasContent(q.workedSteps) && (<><Text style={[caption, { marginTop: SPACE.xs }]}>{ar ? 'خطوات الحل' : 'Worked steps'}</Text><Outline value={q.workedSteps} /></>)}
          </View>
        ))}
      </View>
    );
  }
  const { kind: _kind, ...rest } = snapshot;
  return <Outline value={rest} />;
}
