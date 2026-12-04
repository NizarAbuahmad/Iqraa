/**
 * Send a readiness check («اختبار جاهزية») to one of the teacher's classes from
 * the lesson-plan screen: one auto-marked multiple-choice question per prior
 * concept of the lesson's unit, written by the model and reviewed here.
 *
 * Steps: pick a class; the questions are drafted (`POST /readiness/draft`) —
 * or, with live AI off or failing, the teacher writes them in the same boxes;
 * edit or remove; send, which stores the paper (`POST /readiness`) and
 * publishes it at once so the code can go on the board. Results come back to
 * the lesson plan through `GET /readiness/latest`.
 *
 * Has text inputs inside a `<Modal>`, so its body sits in `KeyboardSafeView`
 * (CLAUDE.md: a Modal is its own window the Stack cannot reach).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useLanguage } from '@/context/LanguageContext';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { EvaluationError, publishEvaluation } from '@/services/evaluations';
import {
  createReadiness,
  draftReadiness,
  getReadinessConcepts,
  type ReadinessConcept,
  type ReadinessQuestion,
} from '@/services/readiness';
import {
  blankReadinessQuestion,
  editedReadinessQuestion,
  readinessQuestionReady,
  READINESS_MAX_TEXT,
} from '@/services/readinessQuestions';
import { listClasses, type ClassGroup } from '@/services/roster';
import { classesForSend } from '@/services/worksheetAssignment';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';

type Props = {
  visible: boolean;
  /** The KB lesson the plan is for. */
  lessonId: string;
  gradeId: string;
  subjectId: string;
  language: 'ar' | 'en';
  accent: string;
  /** Text on an `accent` fill. */
  accentText: string;
  colors: { card: string; border: string; muted: string; foreground: string; mutedForeground: string; destructive?: string };
  onClose: () => void;
  /** After the paper is stored and published. */
  onSent: () => void;
};

type DraftState = 'idle' | 'writing' | 'ready' | 'ai_off' | 'ai_failed' | 'no_concepts';

export function ReadinessSheet({
  visible, lessonId, gradeId, subjectId, language, accent, accentText, colors, onClose, onSent,
}: Props) {
  const { t, isRTL } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  const row: 'row' | 'row-reverse' = isRTL ? 'row-reverse' : 'row';

  const [classes, setClasses] = useState<ClassGroup[] | null>(null);
  const [classId, setClassId] = useState<string | null>(null);
  const [concepts, setConcepts] = useState<ReadinessConcept[]>([]);
  const [questions, setQuestions] = useState<ReadinessQuestion[]>([]);
  const [draft, setDraft] = useState<DraftState>('idle');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sentCode, setSentCode] = useState('');
  /**
   * The paper saved by a send whose publish then failed. A retry publishes this
   * one instead of saving another, or every retry left a draft exam behind.
   */
  const [savedId, setSavedId] = useState<string | null>(null);

  /** Blank boxes for every concept the draft did not cover, in the concepts' order. */
  const withBlanks = (list: ReadinessConcept[], drafted: ReadinessQuestion[]) =>
    list.map(c => drafted.find(q => q.objectiveId === c.objectiveId) ?? blankReadinessQuestion(c.objectiveId));

  const write = useCallback(async () => {
    setDraft('writing');
    setError('');
    try {
      const out = await draftReadiness(lessonId, language);
      setConcepts(out.concepts);
      setQuestions(withBlanks(out.concepts, out.questions));
      setDraft('ready');
    } catch (err) {
      const aiOff = err instanceof EvaluationError && (err.code === 'live_mode_off' || err.code === 'budget_exceeded' || err.code === 'user_quota_exceeded');
      if (err instanceof EvaluationError && err.code === 'no_prior_knowledge') { setDraft('no_concepts'); return; }
      // The teacher writes their own: fetch the concept list for the boxes.
      try {
        const list = await getReadinessConcepts(lessonId);
        setConcepts(list.concepts);
        setQuestions(prev => (prev.length > 0 ? prev : withBlanks(list.concepts, [])));
        setDraft(aiOff ? 'ai_off' : 'ai_failed');
      } catch (inner) {
        setDraft(inner instanceof EvaluationError && inner.status === 404 ? 'no_concepts' : 'ai_failed');
      }
    }
  }, [lessonId, language]);

  // A new lesson starts a new paper; closing and reopening the sheet keeps the
  // teacher's edits (and does not ask the model again).
  useEffect(() => {
    setQuestions([]);
    setSavedId(null);
    setSentCode('');
    setDraft('idle');
  }, [lessonId]);

  useEffect(() => {
    if (!visible) return;
    setError('');
    let alive = true;
    listClasses()
      .then(list => {
        if (!alive) return;
        const ordered = classesForSend(list, gradeId, subjectId);
        setClasses(ordered);
        setClassId(ordered.length === 1 ? ordered[0]!.id : null);
      })
      .catch(() => { if (alive) { setClasses([]); setError(t('sendToClassLoadFailed')); } });
    return () => { alive = false; };
  }, [visible, gradeId, subjectId, t]);

  // Draft once per paper: when the sheet first opens, and again after a send.
  useEffect(() => {
    if (!visible) return;
    if (sentCode) { setSentCode(''); setSavedId(null); setQuestions([]); void write(); return; }
    if (draft === 'idle') void write();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Once saved (publish pending a retry), the stored questions are what will go out.
  const edit = (i: number, patch: Partial<ReadinessQuestion>) => {
    if (!savedId) setQuestions(prev => prev.map((q, j) => (j === i ? editedReadinessQuestion(q, patch) : q)));
  };
  const remove = (i: number) => { if (!savedId) setQuestions(prev => prev.filter((_, j) => j !== i)); };

  const allReady = questions.length > 0 && questions.every(readinessQuestionReady);
  // Once saved, the paper's class is fixed: a retry only publishes it.
  const canSend = (!!classId || !!savedId) && allReady && !sending && !sentCode;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setError('');
    try {
      let id = savedId;
      if (!id) {
        const evaluation = await createReadiness({
          lessonId,
          classGroupId: classId!,
          language,
          questions: questions.map(q => ({ ...q, stem: q.stem.trim(), options: q.options.map(o => o.trim()) })),
        });
        id = evaluation.id;
        setSavedId(id);
      }
      const published = await publishEvaluation(id);
      setSavedId(null);
      setSentCode(published.shareCode ?? '');
      onSent();
    } catch (err) {
      if (err instanceof EvaluationError && err.code === 'no_level_scale') setError(t('evaluationSetupNotReady'));
      else setError(t('readinessSendFailed'));
    } finally {
      setSending(false);
    }
  };

  const conceptText = (id: string) => concepts.find(c => c.objectiveId === id)?.text ?? '';
  const choice = (on: boolean) => [styles.choice, { borderColor: on ? accent : colors.border, borderWidth: on ? 2 : 1, flexDirection: row }];
  const inputStyle: TextStyle[] = [styles.input, { color: colors.foreground, backgroundColor: colors.muted, borderColor: colors.border, textAlign: align }];
  const note = (text: string, color = colors.mutedForeground) => (
    <Text style={[styles.note, { color, textAlign: align }]}>{text}</Text>
  );

  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardSafeView>
        {/* The backdrop does not close: a stray tap would hide five typed questions. Cancel does (and keeps them). */}
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <Text style={[styles.title, { color: colors.foreground, textAlign: align }]}>{t('readinessTitle')}</Text>
            <ScrollView contentContainerStyle={{ gap: SPACE.sm, paddingBottom: SPACE.sm }} keyboardShouldPersistTaps="handled">
              {sentCode ? note(t('readinessSent', sentCode), colors.foreground) : draft === 'no_concepts' ? note(t('readinessNoConcepts')) : (
                <>
                  {note(t('readinessIntro'))}
                  <Text style={[styles.label, { color: colors.mutedForeground, textAlign: align }]}>{t('sendToClassClass')}</Text>
                  {classes === null ? <ActivityIndicator color={accent} /> : classes.length === 0 ? note(t('sendToClassNoClasses')) : classes.map(c => (
                    <Pressable key={c.id} accessibilityRole="radio" aria-checked={classId === c.id} onPress={() => setClassId(c.id)} style={choice(classId === c.id)}>
                      <Ionicons name={classId === c.id ? 'radio-button-on' : 'radio-button-off'} size={ICON.md} color={classId === c.id ? accent : colors.mutedForeground} />
                      <Text style={[styles.choiceText, { color: colors.foreground, textAlign: align }]}>{(isRTL ? c.nameAr : c.name) || c.name || c.nameAr}</Text>
                    </Pressable>
                  ))}

                  {draft === 'writing' ? (
                    <View style={[styles.writing, { flexDirection: row }]}>
                      <ActivityIndicator color={accent} />
                      {note(t('readinessWriting'))}
                    </View>
                  ) : null}
                  {draft === 'ai_off' ? note(t('readinessAiOff')) : null}
                  {draft === 'ai_failed' ? (
                    <View style={{ gap: SPACE.sm }}>
                      {note(t('readinessAiFailed'))}
                      <Pressable accessibilityRole="button" onPress={() => { void write(); }} style={[styles.retry, { borderColor: accent }]}>
                        <Text style={[styles.retryText, { color: colors.foreground }]}>{t('readinessRetry')}</Text>
                      </Pressable>
                    </View>
                  ) : null}

                  {draft !== 'writing' && questions.map((q, i) => (
                    <View key={q.objectiveId} style={[styles.question, { borderColor: colors.border }]}>
                      <View style={[styles.qHead, { flexDirection: row }]}>
                        <Text style={[styles.concept, { color: colors.mutedForeground, textAlign: align }]}>{`${i + 1}. ${conceptText(q.objectiveId)}`}</Text>
                        {questions.length > 1 ? (
                          <Pressable accessibilityRole="button" accessibilityLabel={t('readinessRemove')} onPress={() => remove(i)} hitSlop={10} style={styles.iconButton}>
                            <Ionicons name="trash-outline" size={ICON.md} color={colors.mutedForeground} />
                          </Pressable>
                        ) : null}
                      </View>
                      <TextInput
                        accessibilityLabel={t('readinessStem')}
                        placeholder={t('readinessStem')}
                        placeholderTextColor={colors.mutedForeground}
                        value={q.stem}
                        onChangeText={stem => edit(i, { stem })}
                        maxLength={READINESS_MAX_TEXT}
                        editable={!savedId}
                        multiline
                        style={inputStyle}
                      />
                      {q.options.map((o, j) => (
                        <View key={j} style={[styles.optionRow, { flexDirection: row }]}>
                          <Pressable
                            accessibilityRole="radio"
                            accessibilityLabel={`${t('readinessMarkCorrect')}: ${t('readinessOption', j + 1)}`}
                            aria-checked={q.correctIndex === j}
                            onPress={() => edit(i, { correctIndex: j })}
                            style={styles.iconButton}
                          >
                            <Ionicons
                              name={q.correctIndex === j ? 'checkmark-circle' : 'ellipse-outline'}
                              size={ICON.lg}
                              color={q.correctIndex === j ? accent : colors.mutedForeground}
                            />
                          </Pressable>
                          <TextInput
                            accessibilityLabel={t('readinessOption', j + 1)}
                            placeholder={t('readinessOption', j + 1)}
                            placeholderTextColor={colors.mutedForeground}
                            value={o}
                            onChangeText={text => edit(i, { options: q.options.map((x, k) => (k === j ? text : x)) })}
                            maxLength={READINESS_MAX_TEXT}
                            editable={!savedId}
                            style={[inputStyle, { flex: 1 }]}
                          />
                        </View>
                      ))}
                    </View>
                  ))}
                  {draft !== 'writing' && questions.length > 0 && !allReady ? note(t('readinessIncomplete')) : null}
                </>
              )}
              {error ? note(error, colors.destructive ?? '#B42318') : null}
            </ScrollView>

            {sentCode || draft === 'no_concepts' ? null : (
              <Pressable
                accessibilityRole="button"
                disabled={!canSend}
                aria-disabled={!canSend}
                onPress={() => { void send(); }}
                style={[styles.send, { backgroundColor: accent, opacity: canSend ? 1 : 0.5 }]}
              >
                {sending ? <ActivityIndicator color={accentText} /> : <Text style={[styles.sendText, { color: accentText }]}>{t('readinessSend')}</Text>}
              </Pressable>
            )}
            <Pressable accessibilityRole="button" onPress={onClose} style={[styles.cancel, { backgroundColor: colors.muted }]}>
              <Text style={[styles.sendText, { color: colors.foreground }]}>{sentCode ? t('close') : t('cancel')}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '92%', borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, borderTopWidth: 1, padding: SPACE.xl, paddingBottom: SPACE.section },
  handle: { width: 40, height: 4, borderRadius: RADIUS.xs, alignSelf: 'center', marginBottom: SPACE.lg },
  title: { fontSize: TYPE.bodyLg, marginBottom: SPACE.md, fontFamily: 'ReadexPro_600SemiBold' },
  label: { fontSize: TYPE.caption, fontFamily: 'ReadexPro_500Medium', marginTop: SPACE.sm },
  note: { fontSize: TYPE.caption, lineHeight: 20, fontFamily: 'Almarai_400Regular', flexShrink: 1 },
  choice: { alignItems: 'center', gap: SPACE.sm, padding: SPACE.md, borderRadius: RADIUS.md, minHeight: 44 },
  choiceText: { flex: 1, fontSize: TYPE.label, lineHeight: 20, fontFamily: 'Almarai_400Regular' },
  writing: { alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.sm },
  retry: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: SPACE.md, minHeight: 44, justifyContent: 'center' },
  retryText: { fontSize: TYPE.label, fontFamily: 'ReadexPro_500Medium' },
  question: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, gap: SPACE.sm, marginTop: SPACE.sm },
  qHead: { alignItems: 'center', gap: SPACE.sm },
  concept: { flex: 1, fontSize: TYPE.caption, lineHeight: 20, fontFamily: 'ReadexPro_500Medium' },
  input: { borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, fontSize: TYPE.label, minHeight: 44, fontFamily: 'Almarai_400Regular' },
  optionRow: { alignItems: 'center', gap: SPACE.sm },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  send: { marginTop: SPACE.md, padding: SPACE.md, alignItems: 'center', borderRadius: RADIUS.md, minHeight: 44, justifyContent: 'center' },
  sendText: { fontSize: TYPE.body, fontFamily: 'ReadexPro_600SemiBold' },
  cancel: { marginTop: SPACE.sm, padding: SPACE.md, alignItems: 'center', borderRadius: RADIUS.md, minHeight: 44, justifyContent: 'center' },
});
