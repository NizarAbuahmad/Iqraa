/**
 * «بنك الأسئلة — المراجعة» — where the system admin reads the AI-drafted bank questions and approves or retires them.
 * system_admin only (`ADMIN_ROLES`, checked before any request). Nothing here calls a model.
 *
 * A card says what a person must know before approving: the stem and the key, how the key was established (the
 * checked label comes from `draftView` and only for a row the verifier really confirmed), whether the book text
 * supports it, and that chemistry has no verifier at all. Approving makes a draft visible to every teacher.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { confirm } from '@/services/confirm';
import { readableOn } from '@/services/readableColor';
import { goBack } from '@/services/navigation';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { BackButton } from '@/components/ui/BackButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadError } from '@/components/ui/LoadError';
import { useSurface } from '@/components/ui/Surface';
import { QuestionBankError } from '@/services/questionBankApi';
import { questionBankAdminApi } from '@/services/questionBankAdmin.default';
import {
  ADMIN_PAGE_SIZE, draftView, pageAfterEmptyReload, reportView, selectPage, toggleSelection,
  type AdminDraft, type AdminListQuery, type AdminReport, type ReportStatus,
} from '@/services/questionBankAdmin';
import {
  REPORTS_INITIAL_STATUS, REPORT_STATUSES, initialAdminTab, isForbiddenReportsError, isStaleReportsResponse, reportsOffsetAfterReload,
  resolveReportNotice, type AdminTab,
} from '@/services/questionBankAdminReports';
import type { BankType } from '@/services/questionBank';

const TYPE_LABEL = {
  multiple_choice: 'typeMultipleChoice',
  true_false: 'typeTrueFalse',
  matching: 'typeMatching',
  fill_blank: 'typeFillBlank',
  short_answer: 'typeShortAnswer',
  open_ended: 'typeOpenEnded',
  problem_solving: 'typeProblemSolving',
  practical_task: 'typePracticalTask',
} as const satisfies Record<BankType, string>;

// qb-admin:begin logic
const ADMIN_ROLES = ['system_admin'];
type Status = NonNullable<AdminListQuery['status']>;
type Subject = AdminListQuery['subject'];
type Notice = { text: string; error: boolean } | null;

function useAdminDrafts() {
  const { t } = useLanguage();
  const { user, isLoading: authLoading } = useAuth();
  const isAdmin = !!user && ADMIN_ROLES.includes(user.role);
  const [status, setStatus] = useState<Status>('draft');
  const [subject, setSubject] = useState<Subject>(undefined);
  const [lessonId, setLessonId] = useState<string | undefined>(undefined);
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<AdminDraft[]>([]);
  const [total, setTotal] = useState(0);
  const [lessons, setLessons] = useState<Map<string, AdminDraft>>(new Map());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const latch = useRef(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    setLoadFailed(false);
    const mine = ++seq.current;
    try {
      const page = await questionBankAdminApi.list({ status, subject, lessonId, limit: ADMIN_PAGE_SIZE, offset });
      if (mine !== seq.current) return; // a newer request (a quick filter tap) owns the screen now
      const back = pageAfterEmptyReload(offset, page.items.length, page.total);
      if (back !== null) { setOffset(back); return; } // the last page emptied: the offset change reloads
      setItems(page.items);
      setTotal(page.total);
      setLessons(prev => {
        const next = new Map(prev);
        for (const d of page.items) if (!next.has(d.lessonId)) next.set(d.lessonId, d);
        return next;
      });
    } catch (e) {
      if (mine !== seq.current) return;
      setItems([]);
      setTotal(0);
      if (e instanceof QuestionBankError && e.status === 403) setForbidden(true);
      else setLoadFailed(true);
    }
  }, [status, subject, lessonId, offset]);

  useEffect(() => {
    if (!isAdmin) return;
    setLoading(true);
    void load().finally(() => setLoading(false));
  }, [isAdmin, load]);

  // A new view of the list starts with nothing picked, so the count on the bar is always what is on screen.
  const reset = (apply: () => void) => { apply(); setOffset(0); setSelected(new Set()); setNotice(null); };
  const pickStatus = (s: Status) => reset(() => { setStatus(s); setLessons(new Map()); setLessonId(undefined); });
  const pickSubject = (s: Subject) => reset(() => { setSubject(s); setLessons(new Map()); setLessonId(undefined); });
  const pickLesson = (id: string | undefined) => reset(() => setLessonId(id));
  const goToPage = (next: number) => { setOffset(next); setSelected(new Set()); setNotice(null); };

  const run = async (kind: 'approve' | 'retire') => {
    if (latch.current || selected.size === 0) return;
    latch.current = true;
    setBusy(true);
    const ids = [...selected];
    try {
      const ok = await confirm({
        title: kind === 'approve' ? t('qbAdminApprove') : t('qbAdminRetire'),
        message: kind === 'approve' ? t('qbAdminApproveConfirm', ids.length) : t('qbAdminRetireConfirm', ids.length),
        confirmLabel: kind === 'approve' ? t('qbAdminApprove') : t('qbAdminRetire'),
        cancelLabel: t('cancel'),
        destructive: kind === 'retire',
      });
      if (!ok) return;
      try {
        if (kind === 'approve') {
          const r = await questionBankAdminApi.approve(ids);
          setNotice({ text: t('qbAdminApproved', r.approved, r.requested), error: false });
        } else {
          const r = await questionBankAdminApi.retire(ids);
          setNotice({ text: t('qbAdminRetired', r.retired, r.requested), error: false });
        }
      } catch {
        setNotice({ text: t('qbAdminActionFailed'), error: true });
      }
      // Whatever the server did, the list is read again and nothing stays picked: a partial result must show.
      setSelected(new Set());
      await load();
    } finally {
      latch.current = false;
      setBusy(false);
    }
  };

  return {
    authLoading, isAdmin, status, subject, lessonId, offset, items, total, lessons, selected, loading, busy,
    forbidden, loadFailed, notice, load, pickStatus, pickSubject, pickLesson, goToPage, run,
    toggle: (id: string) => setSelected(prev => toggleSelection(prev, id)),
    clear: () => setSelected(new Set()),
    pickPage: (all: boolean) => setSelected(prev => selectPage(prev, items.map(d => d.id), all)),
  };
}
// qb-admin:end logic

const REPORT_STATUS_LABEL = {
  open: 'qbAdminReportStatusOpen',
  approved: 'qbAdminReportStatusApproved',
  dismissed: 'qbAdminReportStatusDismissed',
} as const satisfies Record<ReportStatus, string>;

// qb-admin:begin logic
/** The reports tab: teachers' reports on catalog questions. Loads only while the tab is showing. */
function useAdminReports(enabled: boolean) {
  const { t } = useLanguage();
  const [status, setStatus] = useState<ReportStatus>(REPORTS_INITIAL_STATUS);
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<AdminReport[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const resolving = useRef(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    setLoadFailed(false);
    const mine = ++seq.current;
    try {
      const page = await questionBankAdminApi.listReports({ status, limit: ADMIN_PAGE_SIZE, offset });
      if (isStaleReportsResponse(mine, seq.current)) return; // a newer request (a quick status tap) owns the screen now
      const back = reportsOffsetAfterReload(offset, page.items.length, page.total);
      if (back !== null) { setOffset(back); return; } // the last page emptied: the offset change reloads
      setItems(page.items);
      setTotal(page.total);
    } catch (e) {
      if (isStaleReportsResponse(mine, seq.current)) return;
      setItems([]);
      setTotal(0);
      if (isForbiddenReportsError(e)) setForbidden(true);
      else setLoadFailed(true);
    }
  }, [status, offset]);

  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    if (!enabled) return;
    setLoading(true);
    void load().finally(() => setLoading(false));
  }, [enabled, load]);

  const pickStatus = (next: ReportStatus) => { setStatus(next); setOffset(0); setNotice(null); };
  const goToPage = (next: number) => { setOffset(next); setNotice(null); };

  const resolve = async (id: string, outcome: 'approved' | 'dismissed') => {
    if (resolving.current) return; // a second tap while one is in flight does nothing
    resolving.current = true;
    setResolvingId(id);
    try {
      if (outcome === 'approved') {
        const ok = await confirm({
          title: t('qbAdminReportApproveConfirmTitle'),
          message: t('qbAdminReportApproveConfirmBody'),
          confirmLabel: t('qbAdminReportApprove'),
          cancelLabel: t('cancel'),
          destructive: true,
        });
        if (!ok) return;
      }
      let failure: unknown = null;
      try {
        await questionBankAdminApi.resolveReport(id, outcome);
      } catch (e) {
        failure = e ?? new Error('resolve failed');
      }
      const said = resolveReportNotice(outcome, failure);
      setNotice({ text: t(said.key), error: said.error });
      if (said.reload) await loadRef.current(); // the latest load, never the one captured at tap time
    } finally {
      resolving.current = false;
      setResolvingId(null);
    }
  };

  return { status, offset, items, total, loading, resolvingId, forbidden, loadFailed, notice, load, pickStatus, goToPage, resolve };
}
// qb-admin:end logic

export default function QuestionBankAdminScreen() {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const surface = useSurface();
  const s = useAdminDrafts();
  const params = useLocalSearchParams<{ tab?: string | string[] }>();
  const [tab, setTab] = useState<AdminTab>(() => initialAdminTab(params.tab));
  const r = useAdminReports(s.isAdmin && tab === 'reports');
  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';
  const topPad = insets.top + (insets.top === 0 ? 16 : 0);
  const uiLang = lang === 'ar' ? 'ar' : 'en';

  if (s.authLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const forbiddenView = (
    <View style={[styles.center, { backgroundColor: colors.background, padding: SPACE.xxl }]}>
      <Ionicons name="lock-closed-outline" size={ICON.xl} color={colors.mutedForeground} />
      <Text style={[styles.title, { color: colors.foreground, marginTop: SPACE.md, textAlign: 'center' }]}>
        {t('qbAdminForbidden')}
      </Text>
      <Pressable accessibilityRole="button" onPress={() => goBack()} style={styles.target}>
        <Text style={[styles.link, { color: readableOn(colors.primary, colors.background) }]}>{t('back')}</Text>
      </Pressable>
    </View>
  );

  if (!s.isAdmin || s.forbidden) {
    return forbiddenView;
  }
  if (r.forbidden) return forbiddenView; // the reports route answered 403: same state as the drafts tab

  const chip = (label: string, on: boolean, onPress: () => void, key: string, off = false) => (
    <Pressable
      key={key}
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      aria-pressed={on}
      aria-disabled={off}
      style={[
        styles.chip,
        { backgroundColor: on ? colors.primary : colors.card, borderColor: on ? colors.primary : colors.border, opacity: off ? 0.5 : 1 },
      ]}
    >
      <Text style={[styles.chipText, { color: on ? colors.primaryForeground : colors.foreground }]}>{label}</Text>
    </Pressable>
  );

  const lessonChips = [...s.lessons.values()];
  const pageEnd = Math.min(s.offset + s.items.length, s.total);
  const allOnPage = s.items.length > 0 && s.items.every(d => s.selected.has(d.id));

  const renderCard = (d: AdminDraft) => {
    const v = draftView(d, uiLang);
    const on = s.selected.has(d.id);
    const basisInk = v.checkedByVerifier
      ? readableOn(colors.success, colors.card)
      : readableOn(colors.warning, colors.card);
    const weakInk = readableOn(colors.warning, colors.card);
    return (
      <View key={d.id} style={[surface, styles.card, on && { borderColor: colors.primary }]}>
        <View style={[styles.cardRow, { flexDirection: row }]}>
          <Pressable
            onPress={() => s.toggle(d.id)}
            accessibilityRole="checkbox"
            aria-checked={on}
            accessibilityLabel={t('qbAdminSelectOne')}
            style={styles.select}
          >
            <View style={[styles.box, { borderColor: on ? colors.primary : colors.mutedForeground, backgroundColor: on ? colors.primary : colors.card }]}>
              {on ? <Ionicons name="checkmark" size={ICON.lg} color={colors.primaryForeground} /> : null}
            </View>
          </Pressable>
          <View style={styles.cardBody}>
            <Text style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>{v.lessonTitle}</Text>
            <View style={[styles.chips, { flexDirection: row }]}>
              <Text style={[styles.tag, { color: colors.foreground, borderColor: colors.border }]}>{t(TYPE_LABEL[d.type])}</Text>
              <Text style={[styles.meta, { color: colors.mutedForeground }]}>{t('qbAdminMarks', v.marks)}</Text>
              <View style={[styles.badge, { flexDirection: row }]}>
                <Ionicons name={v.checkedByVerifier ? 'checkmark-circle' : 'help-circle-outline'} size={ICON.md} color={basisInk} />
                <Text style={[styles.meta, { color: basisInk }]}>{t(v.basisLabelKey)}</Text>
              </View>
            </View>
            <Text selectable style={[styles.stem, { color: colors.foreground, textAlign: align }]}>{v.stem}</Text>
            {v.options ? (
              <View style={styles.options}>
                {v.options.map(o => (
                  <View key={o.id} style={[styles.option, { flexDirection: row }]}>
                    <Ionicons
                      name={o.correct ? 'checkmark-circle' : 'ellipse-outline'}
                      size={ICON.lg}
                      color={o.correct ? readableOn(colors.primary, colors.card) : colors.mutedForeground}
                    />
                    <Text
                      selectable
                      style={[styles.optionText, { color: o.correct ? colors.foreground : colors.mutedForeground, textAlign: align }, o.correct && styles.bold]}
                    >
                      {o.text}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            {v.keyText ? (
              <Text selectable style={[styles.meta, { color: colors.foreground, textAlign: align }]}>
                {t('qbAdminKeyLabel')}: {v.keyText}
              </Text>
            ) : null}
            <Text style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>{t(v.verdictKey)}</Text>
            {v.chemistryNoVerifier ? (
              <Text style={[styles.meta, { color: weakInk, textAlign: align }]}>{t('qbAdminChemNoVerifier')}</Text>
            ) : null}
            {v.groundingKey ? (
              <Text style={[styles.meta, { color: v.weakGrounding ? weakInk : colors.mutedForeground, textAlign: align }]}>
                {t(v.groundingKey)}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    );
  };

  const renderReportCard = (rep: AdminReport) => {
    const v = reportView(rep, uiLang);
    const { checkedByVerifier: checked, basisLabelKey, verdictKey, chemistryNoVerifier: noVerifier } = v;
    const basisInk = checked ? readableOn(colors.success, colors.card) : readableOn(colors.warning, colors.card);
    const weakInk = readableOn(colors.warning, colors.card);
    const inFlight = r.resolvingId !== null;
    return (
      <View key={v.id} style={[surface, styles.card]}>
        <View style={styles.cardBody}>
          <Text style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>{v.lessonTitle}</Text>
          <View style={[styles.chips, { flexDirection: row }]}>
            <Text style={[styles.tag, { color: colors.foreground, borderColor: colors.border }]}>{t(TYPE_LABEL[rep.type])}</Text>
            <View style={[styles.badge, { flexDirection: row }]}>
              <Ionicons name={checked ? 'checkmark-circle' : 'help-circle-outline'} size={ICON.md} color={basisInk} />
              <Text style={[styles.meta, { color: basisInk }]}>{t(basisLabelKey)}</Text>
            </View>
            {v.retired ? (
              <View style={[styles.badge, { flexDirection: row }]}>
                <Ionicons name="remove-circle-outline" size={ICON.md} color={weakInk} />
                <Text style={[styles.meta, { color: weakInk }]}>{t('qbAdminReportRetired')}</Text>
              </View>
            ) : null}
          </View>
          <Text selectable style={[styles.stem, { color: colors.foreground, textAlign: align }]}>{v.stem}</Text>
          {v.options ? (
            <View style={styles.options}>
              {v.options.map(o => (
                <View key={o.id} style={[styles.option, { flexDirection: row }]}>
                  <Ionicons
                    name={o.correct ? 'checkmark-circle' : 'ellipse-outline'}
                    size={ICON.lg}
                    color={o.correct ? readableOn(colors.primary, colors.card) : colors.mutedForeground}
                  />
                  <Text
                    selectable
                    style={[styles.optionText, { color: o.correct ? colors.foreground : colors.mutedForeground, textAlign: align }, o.correct && styles.bold]}
                  >
                    {o.text}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {v.keyText ? (
            <Text selectable style={[styles.meta, { color: colors.foreground, textAlign: align }]}>
              {t('qbAdminKeyLabel')}: {v.keyText}
            </Text>
          ) : null}
          <Text style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>{t(verdictKey)}</Text>
          {noVerifier ? (
            <Text style={[styles.meta, { color: weakInk, textAlign: align }]}>{t('qbAdminChemNoVerifier')}</Text>
          ) : null}
          <View style={[styles.reportBox, { borderColor: colors.border }]}>
            <Text style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>{t('qbAdminReportBy', v.reporterName)}</Text>
            <Text style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>{t('qbAdminReportReason')}</Text>
            <Text selectable style={[styles.stem, { color: colors.foreground, textAlign: align }]}>{v.reason ?? t('qbAdminReportNoReason')}</Text>
            {v.openCount > 0 ? (
              <Text style={[styles.meta, { color: colors.foreground, textAlign: align }]}>{t('qbAdminReportOpenCount', v.openCount)}</Text>
            ) : null}
          </View>
          {v.open ? (
            <View style={[styles.barActions, { flexDirection: row }]}>
              <Pressable
                onPress={() => { void r.resolve(v.id, 'dismissed'); }}
                disabled={inFlight}
                accessibilityRole="button"
                accessibilityLabel={t('qbAdminReportDismiss')}
                aria-disabled={inFlight}
                style={[styles.action, { borderColor: colors.border, opacity: inFlight ? 0.5 : 1 }]}
              >
                <Text style={[styles.actionText, { color: colors.foreground }]}>{t('qbAdminReportDismiss')}</Text>
              </Pressable>
              <Pressable
                onPress={() => { void r.resolve(v.id, 'approved'); }}
                disabled={inFlight}
                accessibilityRole="button"
                accessibilityLabel={t('qbAdminReportApprove')}
                aria-disabled={inFlight}
                style={[styles.action, { borderColor: colors.destructive, opacity: inFlight ? 0.5 : 1 }]}
              >
                <Text style={[styles.actionText, { color: colors.destructive }]}>{t('qbAdminReportApprove')}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  const reportsEnd = Math.min(r.offset + r.items.length, r.total);

  const reportsBody = (
    <View style={styles.body}>
      {r.loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: SPACE.section }} />
      ) : r.loadFailed ? (
        <LoadError message={t('qbAdminReportsLoadFailed')} onRetry={() => { void r.load(); }} />
      ) : r.items.length === 0 ? (
        <EmptyState icon="checkmark-done-outline" title={t('qbAdminReportsEmpty')} />
      ) : (
        <>
          {r.items.map(renderReportCard)}
          <View style={[styles.pager, { flexDirection: row }]}>
            <Pressable
              onPress={() => r.goToPage(Math.max(0, r.offset - ADMIN_PAGE_SIZE))}
              disabled={r.offset === 0 || r.resolvingId !== null}
              accessibilityRole="button"
              aria-disabled={r.offset === 0 || r.resolvingId !== null}
              style={[styles.pagerBtn, { borderColor: colors.border, opacity: r.offset === 0 || r.resolvingId !== null ? 0.4 : 1 }]}
            >
              <Text style={[styles.chipText, { color: colors.foreground }]}>{t('qbAdminPrev')}</Text>
            </Pressable>
            <Text style={[styles.meta, { color: colors.mutedForeground }]}>{t('qbAdminPage', r.offset + 1, reportsEnd, r.total)}</Text>
            <Pressable
              onPress={() => r.goToPage(r.offset + ADMIN_PAGE_SIZE)}
              disabled={reportsEnd >= r.total || r.resolvingId !== null}
              accessibilityRole="button"
              aria-disabled={reportsEnd >= r.total || r.resolvingId !== null}
              style={[styles.pagerBtn, { borderColor: colors.border, opacity: reportsEnd >= r.total || r.resolvingId !== null ? 0.4 : 1 }]}
            >
              <Text style={[styles.chipText, { color: colors.foreground }]}>{t('qbAdminNext')}</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );

  const tabSwitch = (
    <View style={[styles.filters, { flexDirection: row }]}>
      {chip(t('qbAdminTabDrafts'), tab === 'drafts', () => setTab('drafts'), 'tabDrafts')}
      {chip(t('qbAdminTabReports'), tab === 'reports', () => setTab('reports'), 'tabReports')}
    </View>
  );

  if (tab === 'reports') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: SPACE.page, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ paddingTop: topPad, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md }}>
            <BackButton color={colors.foreground} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start' }} />
            <Text style={[styles.title, { color: colors.foreground, textAlign: align }]}>{t('qbAdminTitle')}</Text>
          </View>
          {tabSwitch}
          <View style={[styles.filters, { flexDirection: row }]}>
            {REPORT_STATUSES.map(st => chip(t(REPORT_STATUS_LABEL[st]), r.status === st, () => r.pickStatus(st), `rs-${st}`, r.resolvingId !== null))}
          </View>
          {r.notice ? (
            <Text
              accessibilityRole="alert"
              style={[styles.noticeText, { color: r.notice.error ? colors.destructive : colors.foreground, textAlign: align }]}
            >
              {r.notice.text}
            </Text>
          ) : null}
          {reportsBody}
        </ScrollView>
      </View>
    );
  }

  const canApprove = s.status === 'draft';
  const barPad = Math.max(insets.bottom, SPACE.md);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: SPACE.page, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ paddingTop: topPad, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md }}>
          <BackButton color={colors.foreground} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start' }} />
          <Text style={[styles.title, { color: colors.foreground, textAlign: align }]}>{t('qbAdminTitle')}</Text>
        </View>

        {tabSwitch}
        <View style={[styles.filters, { flexDirection: row }]}>
          {chip(t('qbAdminDraftsChip'), s.status === 'draft', () => s.pickStatus('draft'), 'draft')}
          {chip(t('qbAdminApprovedChip'), s.status === 'approved', () => s.pickStatus('approved'), 'approved')}
        </View>
        <View style={[styles.filters, { flexDirection: row }]}>
          {chip(t('qbAdminSubjectAll'), !s.subject, () => s.pickSubject(undefined), 'sAll')}
          {chip(t('qbAdminSubjectMath'), s.subject === 'math', () => s.pickSubject('math'), 'sMath')}
          {chip(t('qbAdminSubjectChem'), s.subject === 'chem', () => s.pickSubject('chem'), 'sChem')}
        </View>
        {lessonChips.length > 0 ? (
          <View style={[styles.filters, { flexDirection: row }]}>
            {chip(t('qbAdminLessonAll'), !s.lessonId, () => s.pickLesson(undefined), 'lAll')}
            {lessonChips.map(d =>
              chip(draftView(d, uiLang).lessonTitle, s.lessonId === d.lessonId, () => s.pickLesson(d.lessonId), d.lessonId),
            )}
          </View>
        ) : null}

        {s.notice ? (
          <Text
            accessibilityRole="alert"
            style={[styles.noticeText, { color: s.notice.error ? colors.destructive : colors.foreground, textAlign: align }]}
          >
            {s.notice.text}
          </Text>
        ) : null}

        <View style={styles.body}>
          {s.loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: SPACE.section }} />
          ) : s.loadFailed ? (
            <LoadError message={t('qbAdminLoadFailed')} onRetry={() => { void s.load(); }} />
          ) : s.items.length === 0 ? (
            <EmptyState icon="checkmark-done-outline" title={t('qbAdminEmpty')} />
          ) : (
            <>
              <Pressable
                onPress={() => s.pickPage(!allOnPage)}
                accessibilityRole="checkbox"
                aria-checked={allOnPage}
                style={[styles.selectAll, { flexDirection: row }]}
              >
                <View style={[styles.box, { borderColor: allOnPage ? colors.primary : colors.mutedForeground, backgroundColor: allOnPage ? colors.primary : colors.card }]}>
                  {allOnPage ? <Ionicons name="checkmark" size={ICON.lg} color={colors.primaryForeground} /> : null}
                </View>
                <Text style={[styles.meta, { color: colors.foreground }]}>{t('qbAdminSelectPage')}</Text>
              </Pressable>
              {s.items.map(renderCard)}
              <View style={[styles.pager, { flexDirection: row }]}>
                <Pressable
                  onPress={() => s.goToPage(Math.max(0, s.offset - ADMIN_PAGE_SIZE))}
                  disabled={s.offset === 0}
                  accessibilityRole="button"
                  aria-disabled={s.offset === 0}
                  style={[styles.pagerBtn, { borderColor: colors.border, opacity: s.offset === 0 ? 0.4 : 1 }]}
                >
                  <Text style={[styles.chipText, { color: colors.foreground }]}>{t('qbAdminPrev')}</Text>
                </Pressable>
                <Text style={[styles.meta, { color: colors.mutedForeground }]}>{t('qbAdminPage', s.offset + 1, pageEnd, s.total)}</Text>
                <Pressable
                  onPress={() => s.goToPage(s.offset + ADMIN_PAGE_SIZE)}
                  disabled={pageEnd >= s.total}
                  accessibilityRole="button"
                  aria-disabled={pageEnd >= s.total}
                  style={[styles.pagerBtn, { borderColor: colors.border, opacity: pageEnd >= s.total ? 0.4 : 1 }]}
                >
                  <Text style={[styles.chipText, { color: colors.foreground }]}>{t('qbAdminNext')}</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {s.selected.size > 0 ? (
        <View style={[styles.bar, { backgroundColor: colors.card, borderTopColor: colors.border, paddingBottom: barPad }]}>
          <Text style={[styles.barCount, { color: colors.foreground, textAlign: align }]}>{t('qbAdminSelected', s.selected.size)}</Text>
          <View style={[styles.barActions, { flexDirection: row }]}>
            <Pressable
              onPress={s.clear}
              accessibilityRole="button"
              style={styles.target}
            >
              <Text style={[styles.link, { color: readableOn(colors.primary, colors.card) }]}>{t('qbAdminClearSelection')}</Text>
            </Pressable>
            <Pressable
              onPress={() => { void s.run('retire'); }}
              disabled={s.busy}
              accessibilityRole="button"
              aria-disabled={s.busy}
              style={[styles.action, { borderColor: colors.destructive, opacity: s.busy ? 0.5 : 1 }]}
            >
              <Text style={[styles.actionText, { color: colors.destructive }]}>{t('qbAdminRetire')}</Text>
            </Pressable>
            {canApprove ? (
              <Pressable
                onPress={() => { void s.run('approve'); }}
                disabled={s.busy}
                accessibilityRole="button"
                aria-disabled={s.busy}
                style={[styles.action, { backgroundColor: colors.primary, borderColor: colors.primary, opacity: s.busy ? 0.5 : 1 }]}
              >
                <Text style={[styles.actionText, { color: colors.primaryForeground }]}>{t('qbAdminApprove')}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: TYPE.title, lineHeight: 30, fontFamily: 'ReadexPro_700Bold', marginTop: SPACE.sm },
  link: { fontSize: TYPE.body, fontFamily: 'ReadexPro_600SemiBold' },
  target: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.md },
  filters: { flexWrap: 'wrap', gap: SPACE.sm, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.sm },
  chip: { minHeight: 44, minWidth: 44, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: TYPE.caption, fontFamily: 'ReadexPro_500Medium' },
  noticeText: { fontSize: TYPE.body, lineHeight: 24, fontFamily: 'Almarai_400Regular', paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm },
  body: { padding: SPACE.lg, gap: SPACE.md },
  selectAll: { minHeight: 44, alignItems: 'center', gap: SPACE.md },
  card: { padding: SPACE.md },
  cardRow: { alignItems: 'flex-start', gap: SPACE.md },
  select: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  box: { width: 24, height: 24, borderRadius: RADIUS.sm, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, gap: SPACE.sm },
  reportBox: { borderTopWidth: 1, paddingTop: SPACE.sm, gap: SPACE.xs },
  chips: { flexWrap: 'wrap', alignItems: 'center', gap: SPACE.sm },
  tag: { fontSize: TYPE.caption, fontFamily: 'ReadexPro_500Medium', borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xxs },
  meta: { fontSize: TYPE.caption, lineHeight: 20, fontFamily: 'Almarai_400Regular' },
  badge: { alignItems: 'center', gap: SPACE.xs },
  stem: { fontSize: TYPE.body, lineHeight: 26, fontFamily: 'Almarai_400Regular' },
  options: { gap: SPACE.xs },
  option: { alignItems: 'flex-start', gap: SPACE.sm },
  optionText: { flex: 1, fontSize: TYPE.body, lineHeight: 24, fontFamily: 'Almarai_400Regular' },
  bold: { fontFamily: 'ReadexPro_600SemiBold' },
  pager: { alignItems: 'center', justifyContent: 'space-between', marginTop: SPACE.sm },
  pagerBtn: { minHeight: 44, minWidth: 44, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bar: { borderTopWidth: 1, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, gap: SPACE.sm },
  barCount: { fontSize: TYPE.body, fontFamily: 'ReadexPro_500Medium' },
  barActions: { flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: SPACE.md },
  action: { minHeight: 44, minWidth: 44, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: TYPE.body, fontFamily: 'ReadexPro_600SemiBold' },
});
