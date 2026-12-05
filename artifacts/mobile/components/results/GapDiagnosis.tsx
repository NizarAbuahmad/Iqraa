/**
 * «تفاصيل الأخطاء» — under one gap in the class results: the wrong option the
 * class chose (counted by the API, shown always and free) and, on a tap, an AI
 * suggestion of why and how to reteach (spec 2026-12-04-answer-diagnosis).
 *
 * The tally and the suggestion are drawn apart on purpose: the first is fact,
 * the second carries the «اقتراح من الذكاء الاصطناعي» tag and never claims to
 * be verified. Colours come from useColors(), never the global palette.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import {
  diagnoseObjective,
  type ClassDistractors,
  type DiagnosedQuestion,
  type DiagnosisResult,
  type QuestionTally,
} from '@/services/evaluations';
import {
  barsFor,
  diagnosisErrorKey,
  diagnosisReasonKey,
  objectiveState,
  shortStem,
  topSentence,
} from '@/services/answerDiagnosis';
import { displayLtr } from '@/services/mathCalc';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';

export function GapDiagnosis({
  evaluationId,
  objectiveId,
  distractors,
}: {
  evaluationId: string;
  objectiveId: string;
  distractors: ClassDistractors | undefined;
}) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const tf = { true: t('practiceTrue'), false: t('practiceFalse') };

  const tallies = distractors?.byObjective[objectiveId];
  const state = objectiveState(tallies, distractors?.classBigEnough ?? false);

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // Kept with the tally signature it was made from: an AI card or error is
  // dropped the moment this objective's counts change (a re-marked paper).
  const sig = JSON.stringify(
    (tallies ?? []).map(q => [q.questionId, q.sat, q.unanswered, q.options.map(o => o.count)]),
  );
  const [made, setMade] = useState<{
    sig: string;
    result: DiagnosisResult | null;
    errorKey: 'aiQuotaSpent' | 'diagFailed' | 'diagDailyCap' | null;
  } | null>(null);
  const fresh = made && made.sig === sig ? made : null;
  const result = fresh?.result ?? null;
  const errorKey = fresh?.errorKey ?? null;

  if (state === 'hidden' || !tallies) return null;

  const shown: (QuestionTally | DiagnosedQuestion)[] =
    result?.status === 'ok' ? result.questions : tallies;
  const suggestion = (q: QuestionTally | DiagnosedQuestion) =>
    'diagnosis' in q ? q.diagnosis : null;

  const run = async () => {
    setBusy(true);
    setMade(null);
    const startedSig = sig;
    try {
      const out = await diagnoseObjective(evaluationId, objectiveId, lang === 'en' ? 'en' : 'ar');
      const key = out.status === 'unavailable' ? diagnosisReasonKey(out.reason) : null;
      setMade({ sig: startedSig, result: out, errorKey: key });
    } catch (err) {
      setMade({ sig: startedSig, result: null, errorKey: diagnosisErrorKey(err) });
    } finally {
      setBusy(false);
    }
  };

  const canAsk = state === 'ready' && distractors?.aiAvailable === true && result?.status !== 'ok';

  return (
    <View style={{ marginTop: SPACE.xs, gap: SPACE.sm }}>
      <Pressable
        onPress={() => setOpen(o => !o)}
        accessibilityRole="button"
        aria-expanded={open}
        style={{ flexDirection: rowDir, alignItems: 'center', gap: SPACE.xs, minHeight: 44 }}
      >
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.primary} />
        <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.micro }}>
          {t('diagTitle')}
        </Text>
      </Pressable>

      {open ? (
        <View style={{ gap: SPACE.md }}>
          {state === 'small_class' ? (
            <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.micro, lineHeight: 18, textAlign: align }}>
              {t('diagSmallClass')}
            </Text>
          ) : null}

          {shown.filter(q => q.candidate).map(q => {
            // The sentence's option text and key are raw option text (may hold
            // maths): isolate them left-to-right before they are interpolated.
            const raw = topSentence(q, tf);
            const sentence = raw
              ? {
                  key: raw.key,
                  args: raw.args.map((a, i) => (i === 2 || i === 3 ? displayLtr(a) : a)),
                }
              : null;
            const text = suggestion(q);
            return (
              <View key={q.questionId} style={{ gap: SPACE.xs }}>
                <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 21, textAlign: align }}>
                  {displayLtr(shortStem(q.stem))}
                </Text>

                {barsFor(q, tf).map(b => (
                  <View key={b.id} style={{ gap: SPACE.xxs }}>
                    <View style={{ flexDirection: rowDir, justifyContent: 'space-between', gap: SPACE.sm }}>
                      <Text
                        style={{
                          flexShrink: 1,
                          color: b.isTop ? colors.destructive : colors.foreground,
                          fontFamily: b.isKey || b.isTop ? 'ReadexPro_600SemiBold' : 'Almarai_400Regular',
                          fontSize: TYPE.micro,
                          textAlign: align,
                        }}
                      >
                        {displayLtr(b.text)}
                        {b.isKey ? `  ·  ${t('diagKeyMark')}` : ''}
                        {b.isTop && !b.isKey ? `  ·  ${t('diagTopMark')}` : ''}
                      </Text>
                      <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.micro }}>
                        {b.count}
                      </Text>
                    </View>
                    <View style={{ flexDirection: rowDir, height: 6, borderRadius: RADIUS.xs, backgroundColor: colors.muted, overflow: 'hidden' }}>
                      <View
                        style={{
                          height: '100%',
                          width: `${b.widthPct}%`,
                          borderRadius: RADIUS.xs,
                          backgroundColor: b.isTop ? colors.destructive : b.isKey ? colors.primary : colors.mutedForeground,
                        }}
                      />
                    </View>
                  </View>
                ))}

                {sentence ? (
                  <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.micro, textAlign: align }}>
                    {t(sentence.key, ...sentence.args)}
                    {q.unanswered > 0 ? `  ·  ${t('diagUnanswered', String(q.unanswered))}` : ''}
                  </Text>
                ) : null}

                {text ? (
                  <View
                    style={{
                      gap: SPACE.xs,
                      padding: SPACE.md,
                      borderRadius: RADIUS.md,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.card,
                    }}
                  >
                    <View style={{ flexDirection: rowDir, alignItems: 'center', gap: SPACE.xs }}>
                      <Ionicons name="sparkles-outline" size={16} color={colors.mutedForeground} />
                      <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.micro }}>
                        {t('diagSuggestionTag')}
                      </Text>
                    </View>
                    {([
                      ['diagMisconception', text.misconception],
                      ['diagReteach', text.reteach],
                      ['diagCheckQuestion', text.checkQuestion],
                    ] as const).map(([labelKey, body]) => (
                      <View key={labelKey} style={{ gap: SPACE.xxs }}>
                        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.micro, textAlign: align }}>
                          {t(labelKey)}
                        </Text>
                        <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 21, textAlign: align }}>
                          {body}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}

          {result?.status === 'unavailable' && result.reason === 'no_pattern' ? (
            <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.micro, lineHeight: 18, textAlign: align }}>
              {t('diagNoPattern')}
            </Text>
          ) : null}

          {errorKey ? (
            <Text style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', fontSize: TYPE.micro, lineHeight: 18, textAlign: align }}>
              {t(errorKey)}
            </Text>
          ) : null}

          {canAsk ? (
            <Pressable
              onPress={() => { void run(); }}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t('diagButton')}
              aria-busy={busy}
              aria-disabled={busy}
              style={{
                alignSelf: 'flex-start',
                flexDirection: rowDir,
                alignItems: 'center',
                gap: SPACE.xs,
                minHeight: 44,
                paddingHorizontal: SPACE.md,
                borderRadius: RADIUS.sm,
                borderWidth: 1,
                borderColor: colors.primary,
                opacity: busy ? 0.7 : 1,
              }}
            >
              {busy
                ? <ActivityIndicator size="small" color={colors.primary} />
                : <Ionicons name="sparkles-outline" size={16} color={colors.primary} />}
              <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.micro }}>
                {busy ? t('diagWorking') : t('diagButton')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
