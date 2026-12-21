/**
 * Write a question by hand, or fix one the generator wrote.
 *
 * One form for both: adding picks a type first, editing keeps the stored one.
 * The body ↔ form mapping lives in `services/questionDraft.ts` (tested there);
 * validation stays the server's, so its refusal is shown as-is.
 *
 * Mounted only while open, so its state starts from the question every time.
 */
import { TYPE } from '@/constants/theme';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import {
  addEvaluationQuestion,
  updateEvaluationQuestion,
  type CompetencyKey,
  type Difficulty,
  type EvaluationQuestion,
} from '@/services/evaluations';
import { editRefusedAsNotDraft } from '@/services/evaluationEditError';
import {
  EDITABLE_TYPES,
  countGaps,
  emptyForm,
  formFromQuestion,
  payloadFromForm,
  type EditableType,
  type QuestionForm,
} from '@/services/questionDraft';
import type { TranslationKey } from '@/services/i18n';
import { objectiveLabel } from '@/services/curriculumData';
import { COMPETENCIES } from '@/components/AddReadAloudModal';
import { palette } from '@/constants/colors';
import { toLatinDigits } from '@/services/latinDigits';

const ACCENT = palette.primary;
const ACCENT_FILL = palette.hero;

const TYPE_LABEL: Record<EditableType, TranslationKey> = {
  multiple_choice: 'typeMultipleChoice',
  true_false: 'typeTrueFalse',
  matching: 'typeMatching',
  fill_blank: 'typeFillBlank',
  short_answer: 'typeShortAnswer',
  open_ended: 'typeOpenEnded',
  problem_solving: 'typeProblemSolving',
  practical_task: 'typePracticalTask',
};

const DIFFICULTY_LABEL: Record<Difficulty, TranslationKey> = {
  basic: 'evalDifficultyBasic',
  standard: 'evalDifficultyStandard',
  advanced: 'evalDifficultyAdvanced',
};

export function EditQuestionModal({
  onClose,
  onStale,
  evaluationId,
  objectiveIds,
  question,
  onSaved,
}: {
  onClose: () => void;
  /** The server refused because the exam is no longer a draft: the screen should reload it. */
  onStale?: () => void;
  evaluationId: string;
  objectiveIds: string[];
  /** The question to edit; absent to add a new one. */
  question?: EvaluationQuestion;
  onSaved: (question: EvaluationQuestion, totalMarks: number) => void;
}) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const align = isRTL ? 'right' : 'left';

  const [type, setType] = useState<EditableType>((question?.type as EditableType) ?? 'multiple_choice');
  const [form, setForm] = useState<QuestionForm>(() => (question ? formFromQuestion(question) : emptyForm()));
  const [marks, setMarks] = useState(question ? String(Number(question.marks)) : '1');
  const [difficulty, setDifficulty] = useState<Difficulty>(question?.difficulty ?? 'standard');
  const [objectiveId, setObjectiveId] = useState(objectiveIds[0] ?? '');
  const [competency, setCompetency] = useState<CompetencyKey>('understanding');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (patch: Partial<QuestionForm>) => setForm(f => ({ ...f, ...patch }));
  const marksValue = Number(toLatinDigits(marks));
  const canSave = marksValue > 0 && !!objectiveId && !busy;

  async function save() {
    setBusy(true);
    setError('');
    try {
      const { body, expectedAnswer, rubric } = payloadFromForm(type, form, marksValue, question);
      const result = question
        ? await updateEvaluationQuestion(evaluationId, question.id, { marks: marksValue, difficulty, body, expectedAnswer })
        : await addEvaluationQuestion(evaluationId, {
            type,
            objectiveId,
            competencyKey: competency,
            marks: marksValue,
            difficulty,
            body,
            expectedAnswer,
            rubric,
          });
      onSaved(result.question, result.totalMarks);
      onClose();
    } catch (err) {
      if (editRefusedAsNotDraft(err)) {
        // The server's own line is English; say it in the teacher's language.
        setError(t('evaluationEditNoLongerDraft'));
        onStale?.();
      } else {
        setError(err instanceof Error ? err.message : t('questionSaveFailed'));
      }
    } finally {
      setBusy(false);
    }
  }

  const label = (key: TranslationKey, ...args: string[]) => (
    <Text style={[styles.label, { color: colors.foreground, textAlign: align }]}>{t(key, ...args)}</Text>
  );
  const input = (value: string, onChange: (v: string) => void, opts: { multiline?: boolean; placeholder?: string } = {}) => (
    <TextInput
      value={value}
      onChangeText={onChange}
      multiline={opts.multiline}
      placeholder={opts.placeholder}
      placeholderTextColor={colors.mutedForeground}
      style={[
        styles.input,
        opts.multiline && styles.multiline,
        { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card, textAlign: align, writingDirection: isRTL ? 'rtl' : 'ltr' },
      ]}
    />
  );
  const chip = (key: string, text: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      style={[styles.chip, { borderColor: selected ? ACCENT : colors.controlBorder, backgroundColor: selected ? palette.selected : colors.card }]}
    >
      <Text style={{ color: selected ? ACCENT : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>{text}</Text>
    </Pressable>
  );
  const row = { flexDirection: isRTL ? 'row-reverse' : 'row' } as const;

  function typeFields() {
    switch (type) {
      case 'multiple_choice':
        return (
          <>
            {label('questionStemLabel')}
            {input(form.prompt, v => set({ prompt: v }), { multiline: true })}
            {label('questionOptionsLabel')}
            {form.options.map((text, i) => {
              const on = form.correct.includes(i);
              return (
                <View key={i} style={[row, { alignItems: 'center', gap: 8 }]}>
                  <Pressable onPress={() => set({ correct: [i] })} hitSlop={8} accessibilityRole="radio" aria-checked={on}>
                    <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? ACCENT : colors.mutedForeground} />
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    {input(text, v => set({ options: form.options.map((o, k) => (k === i ? v : o)) }), {
                      placeholder: t('questionOptionN', String(i + 1)),
                    })}
                  </View>
                </View>
              );
            })}
          </>
        );
      case 'true_false':
        return (
          <>
            {label('questionStatementLabel')}
            {input(form.prompt, v => set({ prompt: v }), { multiline: true })}
            {label('questionAnswerLabel')}
            <View style={[row, { gap: 8 }]}>
              {chip('t', t('practiceTrue'), form.truth, () => set({ truth: true }))}
              {chip('f', t('practiceFalse'), !form.truth, () => set({ truth: false }))}
            </View>
          </>
        );
      case 'fill_blank': {
        const gaps = countGaps(form.prompt);
        return (
          <>
            {label('questionStemLabel')}
            <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>{t('questionBlankTextHint')}</Text>
            {input(form.prompt, v => set({ prompt: v }), { multiline: true })}
            {Array.from({ length: gaps }, (_, i) => (
              <View key={i} style={{ gap: 6 }}>
                {label('questionBlankN', String(i + 1))}
                {input(form.blanks[i] ?? '', v => {
                  const blanks = [...form.blanks];
                  blanks[i] = v;
                  set({ blanks });
                })}
              </View>
            ))}
          </>
        );
      }
      case 'matching':
        return (
          <>
            {label('questionPairsLabel')}
            {form.pairs.map((p, i) => (
              <View key={i} style={[row, { gap: 8 }]}>
                <View style={{ flex: 1 }}>
                  {input(p.left, v => set({ pairs: form.pairs.map((q, k) => (k === i ? { ...q, left: v } : q)) }))}
                </View>
                <Ionicons name="swap-horizontal" size={20} color={colors.mutedForeground} style={{ alignSelf: 'center' }} />
                <View style={{ flex: 1 }}>
                  {input(p.right, v => set({ pairs: form.pairs.map((q, k) => (k === i ? { ...q, right: v } : q)) }))}
                </View>
              </View>
            ))}
            <View style={row}>{chip('add', `+ ${t('questionAddPair')}`, false, () => set({ pairs: [...form.pairs, { left: '', right: '' }] }))}</View>
          </>
        );
      case 'practical_task':
        return (
          <>
            {label('questionStemLabel')}
            {input(form.prompt, v => set({ prompt: v }), { multiline: true })}
            {label('questionCriteriaLabel')}
            {input(form.list, v => set({ list: v }), { multiline: true })}
          </>
        );
      default:
        return (
          <>
            {label('questionStemLabel')}
            {input(form.prompt, v => set({ prompt: v }), { multiline: true })}
            {type === 'problem_solving' && (
              <>
                {label('questionScenarioLabel')}
                {input(form.scenario, v => set({ scenario: v }), { multiline: true })}
              </>
            )}
            {label('questionModelAnswerLabel')}
            {input(form.modelAnswer, v => set({ modelAnswer: v }), { multiline: true })}
            {label('questionKeyConceptsLabel')}
            {input(form.list, v => set({ list: v }), { multiline: true })}
          </>
        );
    }
  }

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardSafeView>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={[styles.header, row, { borderColor: colors.border }]}>
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg }}>
              {t(question ? 'questionEditTitle' : 'questionAddTitle')}
            </Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('close')}>
              <Ionicons name="close" size={24} color={colors.mutedForeground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 20, gap: 10 }} keyboardShouldPersistTaps="handled">
            {!question && (
              <>
                {label('questionTypeLabel')}
                <View style={[row, styles.wrap]}>
                  {EDITABLE_TYPES.map(k => chip(k, t(TYPE_LABEL[k]), type === k, () => setType(k)))}
                </View>
              </>
            )}

            {typeFields()}

            {label('marksLabel')}
            <View style={{ width: 120 }}>
              <TextInput
                value={marks}
                onChangeText={setMarks}
                keyboardType="numeric"
                style={[styles.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card, textAlign: align }]}
              />
            </View>

            {label('evalDifficultyLabel')}
            <View style={[row, { gap: 8 }]}>
              {(Object.keys(DIFFICULTY_LABEL) as Difficulty[]).map(d =>
                chip(d, t(DIFFICULTY_LABEL[d]), difficulty === d, () => setDifficulty(d)),
              )}
            </View>

            {!question && objectiveIds.length > 1 && (
              <>
                {label('readAloudObjectiveLabel')}
                {objectiveIds.map((id, i) => {
                  const on = objectiveId === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => setObjectiveId(id)}
                      accessibilityRole="radio"
                      aria-checked={on}
                      style={[row, styles.objectiveRow, { borderColor: on ? ACCENT : colors.controlBorder, backgroundColor: on ? palette.selected : colors.card }]}
                    >
                      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? ACCENT : colors.mutedForeground} />
                      <Text numberOfLines={2} style={{ flex: 1, color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
                        {objectiveLabel(id, lang) ?? t('readAloudObjectiveN', String(i + 1))}
                      </Text>
                    </Pressable>
                  );
                })}
              </>
            )}

            {!question && (
              <>
                {label('readAloudCompetencyLabel')}
                <View style={[row, styles.wrap]}>
                  {COMPETENCIES.map(c => chip(c.key, t(c.label), competency === c.key, () => setCompetency(c.key)))}
                </View>
              </>
            )}

            {!!error && <Text style={{ color: '#B91C1C', fontSize: 13, textAlign: align }}>{error}</Text>}

            <Pressable
              onPress={() => void save()}
              disabled={!canSave}
              style={[styles.saveBtn, { backgroundColor: ACCENT_FILL, opacity: canSave ? 1 : 0.5 }]}
            >
              {busy ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>{t('questionSaveBtn')}</Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </View>
      </KeyboardSafeView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '92%', borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  header: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1 },
  label: { fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, marginTop: 6 },
  hint: { fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 22 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: TYPE.body, fontFamily: 'Almarai_400Regular' },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  wrap: { flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  objectiveRow: { alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  saveBtn: { alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingVertical: 16, marginTop: 10 },
});
