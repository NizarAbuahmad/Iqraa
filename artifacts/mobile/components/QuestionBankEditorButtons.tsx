/**
 * The two question-bank buttons in the evaluation editor.
 *
 * «احفظ في بنكي» sits on a question card and files a copy of the question in the teacher's own bank. It changes nothing on
 * the card (no badge, no "verified"): saving is the teacher's keeping a question, not a statement about its key. It is
 * offered only where the bank can hold the question (`saveTargetLesson`), and works on a published paper too, since the
 * route reads the question and never writes the paper.
 *
 * «من البنك» opens the bank screen in pick mode for this evaluation (draft only: the editor decides where it renders).
 *
 * The editor owns the flag check and the toast; these two only draw a button and report back through `onToast`.
 */
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { ICON } from '@/constants/icons';
import { RADIUS, TYPE } from '@/constants/theme';
import { questionBankApi } from '@/services/questionBankApi.default';
import { bankFailureKey, bankScreenParams, classifyBankError, saveTargetLesson } from '@/services/questionBank';
import type { EvaluationQuestion } from '@/services/evaluations';

export function SaveToBankButton({ question, onToast }: { question: EvaluationQuestion; onToast: (message: string) => void }) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const [saving, setSaving] = useState(false);
  // A state flag alone lets two quick presses both pass before the first re-render; the ref closes that gap.
  const savingRef = useRef(false);
  const lessonId = saveTargetLesson(question);
  if (!lessonId) return null;

  const onPress = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const { created } = await questionBankApi.saveFromEvaluationQuestion({ evaluationQuestionId: question.id, lessonId });
      onToast(created ? t('qbSaved') : t('qbAlreadySaved'));
    } catch (err) {
      onToast(t(bankFailureKey(classifyBankError(err))));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Pressable
      onPress={() => { void onPress(); }}
      disabled={saving}
      accessibilityRole="button"
      accessibilityLabel={t('qbSaveToMyBank')}
      aria-busy={saving}
      style={[styles.saveBtn, { flexDirection: isRTL ? 'row-reverse' : 'row', alignSelf: isRTL ? 'flex-end' : 'flex-start', opacity: saving ? 0.6 : 1 }]}
    >
      {saving ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <Ionicons name="bookmark-outline" size={ICON.md} color={colors.primary} />
      )}
      <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.label }}>{t('qbSaveToMyBank')}</Text>
    </Pressable>
  );
}

export function FromBankButton({
  evaluationId, objectiveIds, disabled,
}: { evaluationId: string; objectiveIds: readonly string[]; disabled: boolean }) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  // One push per press burst: a second tap before the screen opens would stack two bank screens.
  const pushedRef = useRef(false);
  const open = () => {
    if (pushedRef.current) return;
    pushedRef.current = true;
    setTimeout(() => { pushedRef.current = false; }, 1000);
    router.push({ pathname: '/ai-tools/question-bank', params: bankScreenParams(evaluationId, objectiveIds, lang) });
  };
  return (
    <Pressable
      onPress={open}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t('qbFromBank')}
      style={[styles.fromBtn, { borderColor: colors.primary, opacity: disabled ? 0.6 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <Ionicons name="library-outline" size={ICON.md} color={colors.primary} />
      <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label }}>{t('qbFromBank')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  saveBtn: { alignItems: 'center', gap: 6, minHeight: 44, paddingVertical: 8, paddingHorizontal: 4 },
  fromBtn: { alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, paddingVertical: 13, borderRadius: RADIUS.sm, borderWidth: 1.5, marginBottom: 10 },
});
