/**
 * One teacher, as their school's manager sees them (spec 2026-12-04-school-manager-design.md
 * §3.3): counts, classes (no students), the live list of what reached students, and this
 * teacher's reviews. A published row opens a frozen copy for review (openPublished); the
 * reviews list is history, not a ranking.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { getTeacherOverview, listSchoolReviews, openPublished, type PublishedItem, type ReviewStatus, type ReviewSummary, type TeacherOverview } from '@/services/school';
import { reviewKindLabel, reviewKindOfPublished, reviewListMayBeIncomplete, reviewStatusLabel } from '@/services/schoolReviewView';
import { SCHOOL_PERIODS, periodLabel } from '@/services/schoolFollowUp';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { gradeLabel, subjectLabel } from '@/services/classSubjects';
import { dateLocale } from '@/services/dateLabels';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { Chip, CountsBlock, ListCard, ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { AppraisalSection } from '@/components/school/AppraisalSection';
import { PressableScale } from '@/components/ui/PressableScale';
import { ICON } from '@/constants/icons';
import { SPACE } from '@/constants/theme';

const KIND_AR: Record<PublishedItem['kind'], string> = { exam: 'امتحان', homework: 'واجب', material: 'مادة مشاركة مع الطلاب', resource: 'مورد للصف' };
const KIND_EN: Record<PublishedItem['kind'], string> = { exam: 'Exam', homework: 'Homework', material: 'Shared material', resource: 'Class resource' };

export default function SchoolTeacherScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const teacherId = (Array.isArray(id) ? id[0] : id) ?? '';
  return <ManagerPage>{school => <Teacher schoolId={school.id} teacherId={teacherId} />}</ManagerPage>;
}

function Teacher({ schoolId, teacherId }: { schoolId: string; teacherId: string }) {
  const colors = useColors();
  const { user } = useAuth();
  const { ar, lang, isRTL, row, body, caption, heading } = useManagerText();
  const [periodIdx, setPeriodIdx] = useState(0);
  const [data, setData] = useState<TeacherOverview | null>(null);
  const [error, setError] = useState('');
  const [reviews, setReviews] = useState<ReviewSummary[] | null>(null);
  const [reviewsError, setReviewsError] = useState('');
  const [openError, setOpenError] = useState('');
  const [openingKey, setOpeningKey] = useState('');
  const [mayBeIncomplete, setMayBeIncomplete] = useState(false);
  const opening = useRef(false);
  const period = SCHOOL_PERIODS[periodIdx]!;
  const seq = useRef(0);
  const reviewSeq = useRef(0);

  // This teacher's reviews, every status, newest first; filtered here because the list
  // endpoint has no teacher filter. Two limits, both accepted: (a) each list is capped at
  // 200 server-side (LIST_LIMIT in api lib/schoolReviews.ts) BEFORE this client filter, so
  // a busy school can hide old rows (the note under the list says so); (b) a manager_opened
  // review that is still pending is in none of the three lists until someone comments or
  // approves it. The manager is taken to its screen on opening, so that is fine.
  useEffect(() => { setReviews(null); setMayBeIncomplete(false); }, [teacherId]);
  const loadReviews = useCallback(() => {
    const mine = ++reviewSeq.current;
    setReviewsError('');
    const statuses: ReviewStatus[] = ['pending', 'commented', 'approved'];
    Promise.all(statuses.map(s => listSchoolReviews(schoolId, s))).then(
      all => {
        if (mine !== reviewSeq.current) return;
        setMayBeIncomplete(reviewListMayBeIncomplete(all.map(r => r.items.length)));
        const list = all.flatMap(r => r.items).filter(r => r.teacherId === teacherId);
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setReviews(list);
      },
      e => { if (mine === reviewSeq.current) setReviewsError(schoolErrorMessage(e, lang)); },
    );
  }, [schoolId, teacherId, lang]);

  const openItem = async (p: PublishedItem) => {
    if (opening.current) return;
    opening.current = true;
    setOpenError('');
    setOpeningKey(`${p.kind}:${p.id}`);
    try {
      const r = await openPublished(schoolId, teacherId, reviewKindOfPublished(p.kind), p.id);
      router.push(`/manage-school/reviews/${r.review.id}` as never);
    } catch (e) {
      setOpenError(schoolErrorMessage(e, lang));
    } finally {
      opening.current = false;
      setOpeningKey('');
    }
  };

  const load = useCallback(() => {
    const mine = ++seq.current;
    setError('');
    setOpenError('');
    if (!teacherId) { setError(schoolErrorMessage({ status: 404, message: 'Not found' }, lang)); return; }
    getTeacherOverview(schoolId, teacherId, period).then(
      d => { if (mine === seq.current) setData(d); },
      e => { if (mine === seq.current) { setData(null); setError(schoolErrorMessage(e, lang)); } },
    );
  }, [schoolId, teacherId, period, lang]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));
  useFocusEffect(useCallback(() => { loadReviews(); return () => { reviewSeq.current++; }; }, [loadReviews]));

  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' });
  const nameOf = (t: { firstName: string; lastName: string }) => `${t.firstName} ${t.lastName}`.trim();

  // The teacher may be gone (404): then there is nothing to show but the error and a retry.
  if (error && !data) {
    return (
      <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
        <Text style={[body, { color: colors.destructive }]}>{error}</Text>
        <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
      </View>
    );
  }
  if (!data) return <ActivityIndicator color={colors.primary} />;
  const fresh = data.period === period && data.teacher.id === teacherId;
  return (
    <>
      <Text accessibilityRole="header" style={heading}>{nameOf(data.teacher)}</Text>
      <SegmentedControl label={ar ? 'الفترة' : 'Period'} options={SCHOOL_PERIODS.map(p => periodLabel(p, lang))}
        index={periodIdx} onChange={setPeriodIdx} accent={colors.primary} />
      {!!error && (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{error}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
        </View>
      )}
      {fresh ? <CountsBlock counts={data.counts} /> : !error && <ActivityIndicator color={colors.primary} />}
      <View style={{ gap: SPACE.md }}>
        <Text style={heading}>{ar ? 'الصفوف' : 'Classes'}</Text>
        {data.classes.length === 0 ? <Text style={caption}>{ar ? 'لا صفوف بعد.' : 'No classes yet.'}</Text> : (
          <ListCard rows={data.classes.map(k => {
            const name = (ar && k.nameAr.trim()) || k.name;
            const detail = [gradeLabel(k.gradeId, lang), ...k.subjectIds.map(s => subjectLabel(s, lang))].filter(Boolean).join(' · ');
            return (
              <View key={k.id} accessible accessibilityLabel={detail ? `${name}. ${detail}` : name} style={{ gap: SPACE.xxs }}>
                <Text style={body}>{name}</Text>
                {!!detail && <Text style={caption}>{detail}</Text>}
              </View>
            );
          })} />
        )}
      </View>
      <View style={{ gap: SPACE.md }}>
        <Text style={heading}>{ar ? 'ما وصل إلى الطلاب' : 'What reached students'}</Text>
        <Text style={caption}>{ar ? 'آخر ما وصل إلى الطلاب (لا يتأثر باختيار الفترة)' : 'Latest to reach students (not affected by the period)'}</Text>
        {!!openError && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{openError}</Text>}
        {data.published.length === 0 ? <Text style={caption}>{ar ? 'لا شيء بعد.' : 'Nothing yet.'}</Text> : (
          <ListCard rows={data.published.map(p => {
            const detail = [(ar ? KIND_AR : KIND_EN)[p.kind], p.className, p.subjectId ? subjectLabel(p.subjectId, lang) : ''].filter(Boolean).join(' · ');
            return (
              <PressableScale key={`${p.kind}:${p.id}`} accessibilityRole="button"
                aria-busy={openingKey === `${p.kind}:${p.id}`} disabled={!!openingKey}
                accessibilityLabel={`${p.title}. ${detail}. ${day(p.at)}. ${ar ? 'اضغط لعرض النسخة' : 'Tap to view the copy'}`}
                onPress={() => { void openItem(p); }}
                style={{ flexDirection: row, gap: SPACE.sm, alignItems: 'center', minHeight: 44, opacity: openingKey === `${p.kind}:${p.id}` ? 0.5 : 1 }}>
                <View style={{ flex: 1, gap: SPACE.xxs }}>
                  <Text numberOfLines={2} style={body}>{p.title}</Text>
                  <Text style={caption}>{detail}</Text>
                </View>
                <Text style={caption}>{day(p.at)}</Text>
                <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />
              </PressableScale>
            );
          })} />
        )}
      </View>
      <View style={{ gap: SPACE.md }}>
        <Text style={heading}>{ar ? 'المراجعات' : 'Reviews'}</Text>
        {!!reviewsError && (
          <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
            <Text style={[body, { color: colors.destructive }]}>{reviewsError}</Text>
            <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={loadReviews} />
          </View>
        )}
        {!reviews && !reviewsError && <ActivityIndicator color={colors.primary} />}
        {reviews && reviews.length === 0 && <Text style={caption}>{ar ? 'لا مراجعات بعد.' : 'No reviews yet.'}</Text>}
        {reviews && reviews.length > 0 && (
          <ListCard rows={reviews.map(r => {
            const line = [reviewKindLabel(r.sourceKind, lang), reviewStatusLabel(r.status, lang), day(r.createdAt)].join(' · ');
            return (
              <PressableScale key={r.id} accessibilityRole="button" accessibilityLabel={`${r.title}. ${line}`}
                onPress={() => router.push(`/manage-school/reviews/${r.id}` as never)}
                style={{ flexDirection: row, gap: SPACE.sm, alignItems: 'center', minHeight: 44 }}>
                <View style={{ flex: 1, gap: SPACE.xxs }}>
                  <Text numberOfLines={2} style={body}>{r.title}</Text>
                  <Text style={caption}>{line}</Text>
                </View>
                <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />
              </PressableScale>
            );
          })} />
        )}
        {mayBeIncomplete && <Text style={caption}>{ar ? 'قد لا تظهر كل المراجعات القديمة.' : 'Older reviews may not all be shown.'}</Text>}
      </View>
      {/* A manager has no appraisal of themselves: the server answers 404 (list) and 403 (create). */}
      {teacherId.toLowerCase() !== (user?.id ?? '').toLowerCase() ? <AppraisalSection schoolId={schoolId} teacherId={teacherId} /> : null}
    </>
  );
}
