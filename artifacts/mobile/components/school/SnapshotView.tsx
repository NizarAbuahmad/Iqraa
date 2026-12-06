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
import { outlineOf } from '@/services/schoolReviewView';
import type { ReviewKind } from '@/services/school';
import { SPACE } from '@/constants/theme';

function Outline({ value }: { value: unknown }) {
  const { body } = useManagerText();
  return (
    <View style={{ gap: SPACE.xs }}>
      {outlineOf(value).map((l, i) => (
        <Text key={i} selectable style={[body, { paddingStart: Math.min(l.depth, 6) * SPACE.md }]}>{l.text}</Text>
      ))}
    </View>
  );
}

export function SnapshotView({ snapshot, kind }: { snapshot: Record<string, unknown>; kind: ReviewKind }) {
  const colors = useColors();
  const { ar, caption, heading } = useManagerText();
  if (kind === 'evaluation' && Array.isArray(snapshot.questions)) {
    const qs = snapshot.questions as { body: unknown; expectedAnswer: unknown; marks?: string }[];
    return (
      <View style={{ gap: SPACE.lg }}>
        {qs.map((q, i) => (
          <View key={i} style={{ gap: SPACE.sm, padding: SPACE.md, borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius, backgroundColor: colors.card }}>
            <Text style={heading}>{ar ? `السؤال ${i + 1}` : `Question ${i + 1}`}{q.marks ? `  (${q.marks})` : ''}</Text>
            <Outline value={q.body} />
            <Text style={[caption, { marginTop: SPACE.xs }]}>{ar ? 'الإجابة' : 'Answer'}</Text>
            <Outline value={q.expectedAnswer} />
          </View>
        ))}
      </View>
    );
  }
  const { kind: _kind, ...rest } = snapshot;
  return <Outline value={rest} />;
}
