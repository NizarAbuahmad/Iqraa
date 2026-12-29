/**
 * Remedial plan for one exam («خطة العلاج»): the objectives the class missed, the students
 * under the line on each, what to reteach, and a worksheet / warm-up button per objective.
 *
 * Read-only: the server returns who is under the line (`getRemedialPlan`), the results
 * screen's own insights supply the reteach advice and wrong-answer tally, and
 * `buildPlanModel` joins them. Nothing is stored and no maths is written here.
 *
 * Export: `ExportMenu` with only the handlers a plan has. There is nothing saved to share a
 * link to, so «share» sends the plan's text through the system share sheet instead.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useLightStatusBar } from '@/hooks/useLightStatusBar';
import { useGapWarmup } from '@/hooks/useGapWarmup';
import { usePrintStyle } from '@/hooks/usePrintStyle';
import { getClassInsights, getEvaluation, getRemedialPlan } from '@/services/evaluations';
import { buildPlanModel, recheckAction } from '@/services/remedialPlan';
import { buildPlanDocx, buildPlanHTML, copyToClipboard, exportAsPDF, exportBuiltWord, formatPlanText, shareAsText } from '@/services/share';
import { exportFilename } from '@/services/exportFilename';
import { shareToastKey } from '@/services/shareText';
import { readableOn } from '@/services/readableColor';
import { buildGapWarmupRequest } from '@/services/lessonPrep';
import { displayLtr } from '@/services/mathCalc';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { BackButton } from '@/components/ui/BackButton';
import { Band } from '@/components/ui/Band';
import { Entrance } from '@/components/ui/Entrance';
import { useSurface } from '@/components/ui/Surface';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { Toast } from '@/components/ui/Toast';

const STALE_MS = 60_000;
/** White on the hero band, in both modes (`primaryForeground` is light-on-light in dark mode). As in school-settings. */
const ON_BAND = '#FFFFFF';

export default function RemedialPlanScreen() {
  const colors = useColors();
  const surface = useSurface();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const language: 'ar' | 'en' = lang === 'ar' ? 'ar' : 'en';
  const isAr = language === 'ar';
  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';
  const accent = readableOn(colors.primary, colors.card);
  useLightStatusBar();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['remedial-plan', id],
    queryFn: async () => {
      const [{ evaluation }, plan, view] = await Promise.all([
        getEvaluation(id as string),
        getRemedialPlan(id as string),
        getClassInsights(id as string),
      ]);
      return { evaluation, plan, recommendations: view.recommendations, distractors: view.distractors };
    },
    enabled: !!id,
    staleTime: STALE_MS,
  });

  const warm = useGapWarmup(language, t('generationFailed'));
  // The objective whose warm-up was last started, so a failure sits under its own card.
  const [warmFor, setWarmFor] = useState<string | null>(null);
  const startWarmup = (objectiveId: string) => {
    // No lesson to build on: start() would return silently, leaving an older error to show under this card.
    if (!buildGapWarmupRequest(objectiveId, language)) { setWarmFor(null); return; }
    setWarmFor(objectiveId);
    void warm.start(objectiveId);
  };

  const model = useMemo(() => (data
    ? buildPlanModel({
        plan: data.plan,
        recommendations: data.recommendations,
        distractors: data.distractors,
        lang: language,
        examTitle: (isAr ? data.evaluation.titleAr : data.evaluation.title) || data.evaluation.title || data.evaluation.titleAr,
      })
    : null), [data, language, isAr]);

  const [showExport, setShowExport] = useState(false);
  const [printStyle, setPrintStyle] = usePrintStyle();
  const [loadingPDF, setLoadingPDF] = useState(false);
  const [loadingWord, setLoadingWord] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const showToast = useCallback((msg: string) => { setToastMsg(msg); setToastVisible(true); }, []);

  const filename = () => exportFilename(model ? `${model.title} ${model.examTitle}`.trim() : t('remedialPlanTitle'));
  const onShare = async () => {
    if (!model) return;
    const key = shareToastKey(await shareAsText(formatPlanText(model, isAr), model.title));
    if (key) showToast(t(key));
  };
  const onCopy = async () => {
    if (!model) return;
    await copyToClipboard(formatPlanText(model, isAr));
    showToast(t('copiedToClipboard'));
  };
  const onPDF = async () => {
    if (!model) return;
    setLoadingPDF(true);
    try { await exportAsPDF(buildPlanHTML(model, isAr, printStyle), filename()); }
    catch { showToast(t('generationFailed')); }
    finally { setLoadingPDF(false); }
  };
  const onWord = async () => {
    if (!model) return;
    setLoadingWord(true);
    try { await exportBuiltWord(docx => buildPlanDocx(model, isAr, docx), filename()); }
    catch { showToast(t('generationFailed')); }
    finally { setLoadingWord(false); }
  };
  const exportLabels = {
    title: t('exportTitle'),
    shareLabel: t('remedialPlanShareText'), shareSub: t('remedialPlanShareTextSub'),
    copyLabel: t('exportCopy'), copySub: t('exportCopySub'),
    pdfLabel: t('exportPDF'), pdfSub: t('exportPDFSub'),
    wordLabel: t('exportWord'), wordSub: t('exportWordSub'),
    cancel: t('cancel'),
  };

  const busy = warm.busyId !== null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Band color={colors.hero} motif="leaf" style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={[styles.headerTop, { flexDirection: row }]}>
          <BackButton color={ON_BAND} />
          {model && !model.empty ? (
            <Pressable
              onPress={() => setShowExport(true)}
              accessibilityRole="button"
              accessibilityLabel={t('remedialPlanPrint')}
              style={[styles.printBtn, { flexDirection: row, borderColor: ON_BAND }]}
            >
              <Ionicons name="print-outline" size={ICON.md} color={ON_BAND} />
              <Text style={{ color: ON_BAND, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.dense }}>
                {t('remedialPlanPrint')}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={{ color: ON_BAND, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: align }} numberOfLines={1}>
          {t('remedialPlanTitle')}
        </Text>
        {model ? (
          <Text style={{ color: ON_BAND, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }} numberOfLines={1}>
            {model.examTitle}
          </Text>
        ) : null}
      </Band>

      {isLoading ? (
        <View style={styles.center}><ActivityIndicator color={accent} /></View>
      ) : !model ? (
        <View style={[styles.center, { padding: 24, gap: 12 }]}>
          <Ionicons name="alert-circle" size={ICON.xl} color={colors.destructive} />
          <Text style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: 'center' }}>
            {t('remedialPlanLoadFailed')}
          </Text>
          <Pressable
            onPress={() => { void refetch(); }}
            accessibilityRole="button"
            style={[styles.btn, { borderColor: accent }]}
          >
            <Text style={{ color: accent, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.dense }}>{t('retry')}</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 20, gap: SPACE.md, paddingBottom: insets.bottom + 32 }}>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.dense, lineHeight: 20, textAlign: align }}>
            {model.paperLine}{model.leftOutLine ? ` · ${model.leftOutLine}` : ''}
          </Text>

          {model.empty ? (
            <View style={[surface, { padding: 16 }]}>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
                {model.emptyLine}
              </Text>
            </View>
          ) : model.cards.map((card, i) => {
            // The printed re-check line stays as the hint; the button is there only when the new-exam screen can pre-fill it.
            const recheck = data ? recheckAction(card, data.evaluation) : null;
            return (
            <Entrance key={card.objectiveId} index={i}>
              <View style={[surface, { padding: 16, gap: 10 }]}>
                <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
                  {i + 1}. {card.title}
                </Text>
                {card.lessonTitle ? (
                  <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.dense, lineHeight: 20, textAlign: align }}>
                    {card.lessonTitle}
                  </Text>
                ) : null}
                <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.dense, textAlign: align }}>
                  {card.percentLine} · {card.gapLine}
                </Text>

                {card.names.length > 0 ? (
                  <View style={{ gap: 6 }}>
                    <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.dense, textAlign: align }}>
                      {t('remedialPlanNames')}
                    </Text>
                    <View style={[styles.chips, { flexDirection: row }]}>
                      {card.names.map((n, k) => (
                        <View key={`${n.name}-${k}`} style={[styles.chip, { backgroundColor: colors.muted }]}>
                          <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.dense }}>
                            {n.name} · {n.percent}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                <View style={{ gap: 4 }}>
                  <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.dense, textAlign: align }}>
                    {t('remedialPlanReteach')}
                  </Text>
                  <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
                    • {card.reteach[0]}
                  </Text>
                  {card.patterns.map((p, k) => (
                    <Text key={k} style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
                      • {p.lead}{p.choice !== null ? displayLtr(p.choice) : ''}{p.mid}{displayLtr(p.stem)}
                    </Text>
                  ))}
                </View>
                <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.dense, lineHeight: 20, textAlign: align }}>
                  {card.recheck}
                </Text>

                {recheck || card.worksheet || card.canWarmup ? (
                  <View style={[styles.chips, { flexDirection: row }]}>
                    {recheck ? (
                      <Pressable
                        onPress={() => router.push(recheck as never)}
                        accessibilityRole="button"
                        accessibilityLabel={t('remedialPlanRecheck')}
                        style={[styles.btn, { borderColor: accent, flexDirection: row }]}
                      >
                        <Ionicons name="checkmark-done-outline" size={ICON.md} color={accent} />
                        <Text style={{ color: accent, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.dense }}>
                          {t('remedialPlanRecheck')}
                        </Text>
                      </Pressable>
                    ) : null}
                    {card.worksheet ? (
                      <Pressable
                        onPress={() => router.push(card.worksheet as never)}
                        accessibilityRole="button"
                        style={[styles.btn, { borderColor: accent, flexDirection: row }]}
                      >
                        <Ionicons name="document-text-outline" size={ICON.md} color={accent} />
                        <Text style={{ color: accent, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.dense }}>
                          {t('remedialPlanWorksheet')}
                        </Text>
                      </Pressable>
                    ) : null}
                    {card.canWarmup ? (
                      <Pressable
                        onPress={() => startWarmup(card.objectiveId)}
                        disabled={busy}
                        accessibilityRole="button"
                        aria-disabled={busy}
                        aria-busy={warm.busyId === card.objectiveId}
                        style={[styles.btn, { borderColor: accent, flexDirection: row, opacity: busy ? 0.6 : 1 }]}
                      >
                        {warm.busyId === card.objectiveId
                          ? <ActivityIndicator size="small" color={accent} />
                          : <Ionicons name="flash-outline" size={ICON.md} color={accent} />}
                        <Text style={{ color: accent, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.dense }}>
                          {t('remedialPlanWarmup')}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                {recheck ? (
                  <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.dense, lineHeight: 20, textAlign: align }}>
                    {t('remedialPlanRecheckNote')}
                  </Text>
                ) : null}
                {warm.error && warmFor === card.objectiveId ? (
                  <Text style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', fontSize: TYPE.dense, lineHeight: 20, textAlign: align }}>
                    {warm.error}
                  </Text>
                ) : null}
              </View>
            </Entrance>
            );
          })}
        </ScrollView>
      )}

      <ExportMenu
        visible={showExport}
        onClose={() => setShowExport(false)}
        onShare={onShare}
        onCopy={onCopy}
        onPDF={onPDF}
        onWord={onWord}
        printStyle={{ value: printStyle, onChange: setPrintStyle }}
        isRTL={isRTL}
        loadingPDF={loadingPDF}
        loadingWord={loadingWord}
        labels={exportLabels}
      />
      <Toast visible={toastVisible} message={toastMsg} onHide={() => setToastVisible(false)} bottomOffset={insets.bottom + 24} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 16, gap: 8 },
  headerTop: { alignItems: 'center', justifyContent: 'space-between' },
  printBtn: { alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, minHeight: 44 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  chips: { flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: 4 },
  btn: { alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, minHeight: 44 },
});
