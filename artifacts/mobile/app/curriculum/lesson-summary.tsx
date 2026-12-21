import { TYPE } from '@/constants/theme';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { BackButton } from '@/components/ui/BackButton';
import { FigureView } from '@/components/ui/FigureView';
import { LessonLockedView } from '@/components/ui/LessonLockedView';
import { getLessonById as getKbLessonById } from '@/services/knowledgeBase';
import { getLessonById, getLessonsForUnit } from '@/services/curriculumData';
import { lockState } from '@/services/lessonLock';
import { useMasteryProgress } from '@/hooks/useMasteryProgress';
import {
  getLessonExplanation,
  reportLessonExplanation,
  type LessonExplanation,
} from '@/services/lessonExplanation';
import { readableOn } from '@/services/readableColor';
import { isolateForeignRuns } from '@/services/mathRender';
import { buildSummaryCards, type SummaryCard } from '@/services/lessonSummaryCards';
import { pickSelfTest, type SelfTestItem } from '@/services/lessonSelfTest';

type Phase = 'loading' | 'ready' | 'soon' | 'error';
type ReportState = 'idle' | 'sending' | 'sent' | 'failed';

/**
 * «ملخص الدرس»: a revision pass over the stored, approved explanation, then a
 * self-test. Read-only, and nothing here can start a generation. A lesson the
 * mastery lock holds shut shows the lock, as the lesson page does. Reveals are
 * keyed by `variantId`, so one explanation's open answers never carry to
 * another. Only the latest `load()` may set state.
 *
 * The self-test is not part of the approved explanation: every item says what
 * it is (the book citation, or «تمرين مولَّد»), and none claims to be checked.
 * A lesson with no self-test items simply has no «جرّب نفسك» card.
 */
export default function LessonSummaryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const { lessonId, subjectColor } = useLocalSearchParams<{ lessonId: string; subjectColor?: string }>();
  const kb = lessonId ? getKbLessonById(lessonId) : undefined;
  const lessonTitle = kb ? (lang === 'ar' ? kb.titleAr || kb.titleEn : kb.titleEn || kb.titleAr) : '';
  const accent = subjectColor ?? colors.primary;
  // `accent` is for text on the page; a fill under white text needs the readable one.
  const accentFill = readableOn(accent, '#FFFFFF');
  const align = { textAlign: isRTL ? 'right' : 'left' } as const;
  const dir = { writingDirection: isRTL ? 'rtl' : 'ltr' } as const;

  const [phase, setPhase] = useState<Phase>('loading');
  const [explanation, setExplanation] = useState<LessonExplanation | null>(null);
  const [reports, setReports] = useState<Record<string, ReportState>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latestLoad.current;
    if (!lessonId) { setExplanation(null); setPhase('soon'); return; }
    setPhase('loading');
    try {
      const result = await getLessonExplanation(lessonId, lang === 'ar' ? 'ar' : 'en');
      if (mine !== latestLoad.current) return;
      if (result.status === 'ok') { setExplanation(result.explanation); setPhase('ready'); }
      else { setExplanation(null); setPhase('soon'); }
    } catch {
      if (mine !== latestLoad.current) return;
      setPhase('error');
    }
  }, [lessonId, lang]);

  useEffect(() => {
    void load();
    return () => { latestLoad.current += 1; };
  }, [load]);

  const variantId = explanation?.variantId ?? '';
  const cards: SummaryCard[] = useMemo(() => (explanation ? buildSummaryCards(explanation.content) : []), [explanation]);
  // Picked once per explanation and language, so a re-render never swaps the questions under the student.
  const selfTest: SelfTestItem[] = useMemo(
    () => (kb && variantId ? pickSelfTest(kb, lang === 'ar' ? 'ar' : 'en') : []),
    [kb, variantId, lang],
  );
  const report: ReportState = reports[variantId] ?? 'idle';

  // The summary is part of the lesson, so the mastery lock that shuts the lesson
  // page shuts it too: a locked lesson can be reached from the summaries list,
  // a deep link or the back stack. Same helper and same screen as `lesson-detail`.
  const masteryProgress = useMasteryProgress();
  const catalogLesson = lessonId ? getLessonById(lessonId) : undefined;
  const lock = catalogLesson ? lockState(getLessonsForUnit(catalogLesson.unitId).map(l => l.id), masteryProgress) : null;
  const lessonLocked = catalogLesson ? lock!.locked.has(catalogLesson.id) : false;

  const sendReport = async () => {
    if (!variantId || report === 'sending' || report === 'sent') return;
    const setFor = (state: ReportState) => setReports(r => ({ ...r, [variantId]: state }));
    setFor('sending');
    try { await reportLessonExplanation(variantId); setFor('sent'); } catch { setFor('failed'); }
  };

  const card = [styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }];
  const heading = (text: string) => (
    <Text style={[styles.cardLabel, align, { color: accent, fontFamily: 'ReadexPro_600SemiBold' }]}>{text}</Text>
  );
  const body = [styles.body, align, { color: colors.foreground, fontFamily: 'Almarai_400Regular' }];
  const strong = [body, dir, styles.strong];
  const small = [styles.sourceLabel, align, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }];

  // A disclosure: it stays after the tap (a screen reader hears «expanded») and a second tap hides it.
  const reveal = (key: string, buttonLabel: string, content: React.ReactNode) => {
    const id = `${variantId}:${key}`;
    const open = shown[id] === true;
    return (
      <>
        <Pressable
          accessibilityRole="button"
          aria-expanded={open}
          onPress={() => setShown(s => ({ ...s, [id]: !s[id] }))}
          style={[styles.revealBtn, { borderColor: accent, borderRadius: colors.radius }]}
        >
          <Text style={{ color: accent, fontFamily: 'ReadexPro_500Medium', fontSize: 14 }}>{buttonLabel}</Text>
        </Pressable>
        {open ? (
          <View style={[styles.revealed, { backgroundColor: colors.muted, borderRadius: colors.radius }]}>{content}</View>
        ) : null}
      </>
    );
  };

  const renderCard = (c: SummaryCard, i: number) => {
    switch (c.kind) {
      case 'know':
        return (
          <View key={i} style={card}>
            {heading(t('lessonSummaryKnow'))}
            {c.items.map((item, j) => (
              <View key={j} style={styles.item}>
                <Text style={[styles.itemTitle, align, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold' }]}>{item.title}</Text>
                <Text style={[body, dir]}>{isolateForeignRuns(item.point)}</Text>
              </View>
            ))}
          </View>
        );
      case 'example':
        return (
          <View key={i} style={card}>
            {heading(t('lessonExplainExample'))}
            <Text style={strong}>{isolateForeignRuns(c.problem)}</Text>
            {reveal(
              `${i}:solution`,
              t('lessonSummarySolution'),
              <>
                {c.steps.map((s, j) => <Text key={j} style={[body, dir]}>{`${j + 1}. `}{isolateForeignRuns(s)}</Text>)}
                {c.visual ? <FigureView figure={c.visual} lang={lang} /> : null}
                <Text style={[body, dir, styles.strong, { color: accent }]}>{`${t('lessonExplainAnswer')}: `}{isolateForeignRuns(c.answer)}</Text>
              </>,
            )}
          </View>
        );
      case 'mistakes':
        return (
          <View key={i} style={card}>
            {heading(t('lessonSummaryMistakes'))}
            {c.items.map((m, j) => <Text key={j} style={[body, dir]}>{isolateForeignRuns(m)}</Text>)}
          </View>
        );
    }
  };

  const reportLink = (
    <Pressable
      accessibilityRole="button"
      aria-disabled={report === 'sending' || report === 'sent'}
      disabled={report === 'sending' || report === 'sent'}
      onPress={() => void sendReport()}
      hitSlop={8}
      style={styles.reportBtn}
    >
      <Text
        style={[align, {
          color: report === 'failed' ? colors.destructive : colors.mutedForeground,
          fontFamily: 'Almarai_400Regular',
          fontSize: TYPE.caption,
          textDecorationLine: report === 'sent' ? 'none' : 'underline',
        }]}
      >
        {report === 'sent' ? t('lessonExplainReported') : report === 'failed' ? t('lessonExplainReportFailed') : t('lessonExplainReport')}
      </Text>
    </Pressable>
  );

  const nothing = cards.length === 0 && selfTest.length === 0;

  if (lessonLocked) return <LessonLockedView awaiting={lock?.awaiting ?? false} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.header, { backgroundColor: colors.card, paddingTop: insets.top + 12, borderBottomColor: colors.border }]}>
        <BackButton color={colors.foreground} style={[styles.backBtn, { alignSelf: isRTL ? 'flex-end' : 'flex-start' }]} />
        <Text style={[styles.title, align, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold' }]}>{t('lessonSummaryTitle')}</Text>
        {lessonTitle ? <Text style={[styles.subtitle, align, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{lessonTitle}</Text> : null}
      </View>

      {phase === 'loading' ? (
        <View style={styles.center} aria-busy><ActivityIndicator color={accent} /></View>
      ) : phase === 'error' ? (
        <View style={styles.center}>
          <Text style={[styles.notice, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('lessonSummaryError')}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load()} style={[styles.retry, { backgroundColor: accentFill, borderRadius: colors.radius }]}>
            <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>{t('lessonExplainRetry')}</Text>
          </Pressable>
        </View>
      ) : phase === 'soon' ? (
        <View style={styles.center}>
          <Text style={[styles.notice, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('lessonSummaryEmpty')}</Text>
        </View>
      ) : nothing ? (
        <View style={styles.center}>
          <Text style={[styles.notice, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('lessonSummaryEmpty')}</Text>
          {reportLink}
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 48 + insets.bottom }]} showsVerticalScrollIndicator={false}>
          {cards.map(renderCard)}
          {reportLink}
          {selfTest.length > 0 ? (
            <View style={card}>
              {heading(t('lessonSummaryTryYourself'))}
              {selfTest.map(item => {
                // A book item is named by its citation; anything else is a generated exercise and says so.
                const source = item.source === 'book' ? item.label : t('lessonSummaryGenerated');
                return (
                  <View key={item.id} style={styles.item}>
                    {source ? <Text style={small}>{source}</Text> : null}
                    <Text style={strong}>{isolateForeignRuns(item.question)}</Text>
                    {item.caveat ? <Text style={small}>{item.caveat}</Text> : null}
                    {reveal(
                      `test:${item.id}`,
                      t('lessonExplainShowAnswer'),
                      <Text style={[body, dir]}>{isolateForeignRuns(item.answer)}</Text>,
                    )}
                  </View>
                );
              })}
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: 1 },
  backBtn: { padding: 4, marginBottom: 4 },
  title: { fontSize: 24, marginBottom: 2 },
  subtitle: { fontSize: TYPE.body, lineHeight: 22 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 },
  notice: { fontSize: TYPE.body, lineHeight: 24, textAlign: 'center' },
  retry: { paddingHorizontal: 24, paddingVertical: 12 },
  scroll: { padding: 20, paddingBottom: 48, gap: 16 },
  card: { borderWidth: 1, padding: 16, gap: 12 },
  cardLabel: { fontSize: TYPE.caption },
  item: { gap: 6 },
  itemTitle: { fontSize: TYPE.body, lineHeight: 24 },
  sourceLabel: { fontSize: TYPE.caption },
  body: { fontSize: TYPE.body, lineHeight: 25 },
  strong: { fontFamily: 'ReadexPro_500Medium' },
  revealed: { padding: 12, gap: 4 },
  revealBtn: { borderWidth: 1, paddingVertical: 12, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  reportBtn: { alignSelf: 'center', paddingVertical: 12, minHeight: 44, justifyContent: 'center' },
});
