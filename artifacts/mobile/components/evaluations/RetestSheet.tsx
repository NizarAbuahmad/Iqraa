/**
 * «اختبار قصير للتحقق» — the sheet a teacher opens from the class gaps to make a
 * short re-check paper on what the class missed.
 *
 * It makes a DRAFT and opens it; nothing is published or sent from here. The
 * teacher reads the questions on the ordinary exam screen and publishes there.
 * Three calls, in order: the server makes the draft (`createRetest`), the app asks
 * for its questions (`generateEvaluation`, which can outlast the 15 s default, and
 * is retryable: a second tap finds the same draft and only writes questions if it
 * has none), and, if ticked, the sitting date is pre-filled a few days out.
 *
 * The audience is the whole class. Students-below-the-line waits for the group
 * check's writer (design doc, decision 1).
 *
 * No text input here, so no `KeyboardSafeView`: the Modal never raises a keyboard.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import {
  createRetest,
  generateEvaluation,
  getEvaluation,
  setEvaluationExamSchedule,
  type ClassObjectiveScore,
} from '@/services/evaluations';
import {
  defaultRetestSelection,
  retestCandidates,
  retestFailureKey,
  suggestedRetestDate,
  toggleRetestObjective,
} from '@/services/retestLoop';
import { generateFailure } from '@/services/evaluationGenerateError';
import { generationWarnings } from '@/services/generationWarnings';
import { ammanToday, formatDueDate } from '@/services/homework';
import { selectedRow } from '@/services/readableColor';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';

export function RetestSheet({
  visible,
  onClose,
  evaluationId,
  scores,
}: {
  visible: boolean;
  onClose: () => void;
  /** The exam the class sat; the re-check follows it. */
  evaluationId: string;
  /** The class's objective scores from the insights; only those under the line are offered. */
  scores: readonly ClassObjectiveScore[];
}) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  const candidates = retestCandidates([...scores]);

  const [selected, setSelected] = useState<string[]>([]);
  const [planDate, setPlanDate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setSelected(defaultRetestSelection(scores));
    setPlanDate(true);
    setError('');
    // Reopened on another exam's scores, not on every refetch of the same ones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, evaluationId]);

  const date = suggestedRetestDate(ammanToday());
  const row = selectedRow(colors.primary, colors.card);

  const onMake = async () => {
    if (busy || selected.length === 0) return;
    setBusy(true);
    setError('');
    let stage: 'make' | 'write' = 'make';
    try {
      const { evaluation, created } = await createRetest(evaluationId, { objectiveIds: selected });
      stage = 'write';
      let warnings: string[] = [];
      // A draft that came back (a second tap, or a retry after a failed write) keeps
      // its questions; only one with none gets them written.
      const needsQuestions = created || (await getEvaluation(evaluation.id)).questions.length === 0;
      if (needsQuestions) warnings = generationWarnings(await generateEvaluation(evaluation.id), lang);
      if (created && planDate) {
        // Best effort: a missing date is one tap on the exam screen, not a failed re-check.
        try {
          await setEvaluationExamSchedule(evaluation.id, { examDate: date });
        } catch {
          /* the draft is made and written; the teacher can date it there */
        }
      }
      onClose();
      router.push({
        pathname: '/evaluations/[id]',
        params: { id: evaluation.id, ...(warnings.length ? { warnings: warnings.join('\n') } : {}) },
      });
    } catch (err) {
      setError(t(stage === 'make' ? retestFailureKey(err) : generateFailure(err).messageKey));
    } finally {
      setBusy(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={busy ? () => {} : onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.title, textAlign: align }}>
            {t('retestSheetTitle')}
          </Text>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
            {t('retestPick')}
          </Text>

          <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: SPACE.sm }}>
            {candidates.map(o => {
              const on = selected.includes(o.objectiveId);
              const title = (lang === 'ar' ? o.titleAr : o.title) || o.titleAr || o.objectiveId;
              return (
                <Pressable
                  key={o.objectiveId}
                  onPress={() => setSelected(cur => toggleRetestObjective(cur, o.objectiveId))}
                  disabled={busy}
                  accessibilityRole="checkbox"
                  aria-checked={on}
                  style={[
                    styles.row,
                    {
                      borderColor: on ? colors.primary : colors.border,
                      backgroundColor: on ? row.fill : 'transparent',
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <Ionicons
                    name={on ? 'checkbox' : 'square-outline'}
                    size={24}
                    color={on ? row.ink : colors.mutedForeground}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: on ? row.ink : colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
                      {title}
                    </Text>
                    <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 21, textAlign: align }}>
                      {t('resultPercentLabel', String(o.percent))} · {t('classBelowLine', String(o.studentsBelowGap), String(o.studentCount))}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.label, lineHeight: 22, textAlign: align }}>
            {t('retestAudience')}
          </Text>

          <Pressable
            onPress={() => setPlanDate(v => !v)}
            disabled={busy}
            accessibilityRole="checkbox"
            aria-checked={planDate}
            style={[styles.dateRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons
              name={planDate ? 'checkbox' : 'square-outline'}
              size={24}
              color={planDate ? colors.primary : colors.mutedForeground}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.label, lineHeight: 22, textAlign: align }}>
                {t('retestPlanDate', formatDueDate(date))}
              </Text>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 21, textAlign: align }}>
                {t('retestPlanDateNote')}
              </Text>
            </View>
          </Pressable>

          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 21, textAlign: align }}>
            {t('retestNothingSent')}
          </Text>

          {error ? (
            <Text accessibilityRole="alert" style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', fontSize: TYPE.label, lineHeight: 22, textAlign: align }}>
              {error}
            </Text>
          ) : null}

          <View style={[styles.actions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Pressable onPress={onClose} disabled={busy} accessibilityRole="button" style={styles.btn}>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                {t('cancel')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void onMake()}
              disabled={busy || selected.length === 0}
              aria-disabled={busy || selected.length === 0}
              accessibilityRole="button"
              style={[
                styles.btn,
                styles.confirm,
                { backgroundColor: selected.length === 0 ? colors.border : colors.primary, flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              {busy ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : null}
              <Text
                style={{
                  color: selected.length === 0 ? colors.mutedForeground : colors.primaryForeground,
                  fontFamily: 'ReadexPro_600SemiBold',
                  fontSize: TYPE.body,
                }}
              >
                {busy ? t('retestMaking') : t('retestMake')}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACE.xxl,
  },
  card: { width: '100%', maxWidth: 480, borderRadius: RADIUS.lg, padding: SPACE.xl, gap: SPACE.md },
  row: {
    alignItems: 'center',
    gap: SPACE.md,
    minHeight: 48,
    paddingVertical: SPACE.md,
    paddingHorizontal: SPACE.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  dateRow: { alignItems: 'center', gap: SPACE.md, minHeight: 48 },
  actions: { justifyContent: 'flex-end', alignItems: 'center', gap: SPACE.sm },
  confirm: { minWidth: 140, alignItems: 'center', justifyContent: 'center', gap: SPACE.sm },
  btn: { minHeight: 44, paddingHorizontal: SPACE.xl, paddingVertical: SPACE.md, borderRadius: RADIUS.md, justifyContent: 'center' },
});
