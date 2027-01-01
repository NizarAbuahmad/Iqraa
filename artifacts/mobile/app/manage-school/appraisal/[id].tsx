/**
 * One appraisal, as the school's manager fills it in (spec 2026-12-29-teacher-appraisal-design.md §5).
 * Editable while a draft; once final (or if the teacher has left) it is read-only. The strip of the
 * teacher's recent activity is context only: nothing in it reaches the ratings.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import {
  createAppraisal, finaliseAppraisal, getAppraisal, getTeacherOverview, saveAppraisal,
  type AppraisalDetail, type AppraisalRating,
} from '@/services/school';
import {
  APPRAISAL_CRITERIA, APPRAISAL_SCALE, COMMENT_MAX, NOTE_MAX, averageRating, canFinalise, criterionLabel, ratingLabel, ratingMeaning, setNote, setRating, toPayload,
} from '@/services/teacherAppraisal';
import type { ActivityCounts } from '@/services/schoolFollowUp';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { confirm } from '@/services/confirm';
import { Chip, CountsBlock, ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { RatingPicker } from '@/components/school/RatingPicker';
import { AppraisalReadOnly } from '@/components/school/AppraisalReadOnly';
import { SPACE, TYPE } from '@/constants/theme';

export default function AppraisalScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const appraisalId = (Array.isArray(id) ? id[0] : id) ?? '';
  return <ManagerPage>{() => <Appraisal appraisalId={appraisalId} />}</ManagerPage>;
}

function Appraisal({ appraisalId }: { appraisalId: string }) {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption, heading } = useManagerText();
  const [detail, setDetail] = useState<AppraisalDetail | null>(null);
  const [ratings, setRatings] = useState<AppraisalRating[]>([]);
  const [comment, setComment] = useState('');
  const [counts, setCounts] = useState<ActivityCounts | null>(null);
  const [error, setError] = useState('');
  const [note, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const seq = useRef(0);

  // Set by every edit, cleared when the server copy is applied (a save or finalise). While set, a refetch on
  // focus must not replace what the manager has typed.
  const dirty = useRef(false);
  const langRef = useRef(lang);
  langRef.current = lang;
  const edit = (fn: () => void) => { dirty.current = true; fn(); };

  const apply = useCallback((d: AppraisalDetail) => {
    // A load started before this save/finalise must not land after it and restore the older ratings.
    seq.current++;
    dirty.current = false;
    setDetail(d);
    setRatings(d.ratings);
    setComment(d.overallComment);
  }, []);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setError('');
    getAppraisal(appraisalId).then(
      r => { if (mine === seq.current && !dirty.current) apply(r.appraisal); },
      e => { if (mine === seq.current) setError(schoolErrorMessage(e, langRef.current)); },
    );
  }, [appraisalId, apply]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));

  // Recent activity, beside the form and nowhere else. A teacher who has left has no overview (404): skip it quietly.
  const teacherId = detail?.teacherId ?? null;
  const schoolId = detail?.schoolId ?? '';
  const former = detail?.former ?? true;
  useEffect(() => {
    setCounts(null);
    if (!teacherId || former) return;
    let live = true;
    getTeacherOverview(schoolId, teacherId, 'month').then(o => { if (live) setCounts(o.counts); }, () => {});
    return () => { live = false; };
  }, [schoolId, teacherId, former]);

  const run = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    if (working.current) return null;
    working.current = true;
    setBusy(true);
    setError('');
    setNoteText('');
    try {
      return await fn();
    } catch (e) {
      setError(schoolErrorMessage(e, lang));
      return null;
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const save = () => run(async () => {
    const r = await saveAppraisal(appraisalId, { ratings: toPayload(ratings), overallComment: comment });
    apply(r.appraisal);
    setNoteText(ar ? 'حُفظت المسودة.' : 'Draft saved.');
    return r.appraisal;
  });

  const finalise = async () => {
    const saved = await save();
    if (!saved) return;
    if (!canFinalise(saved.ratings)) { setError(ar ? 'قيّم المعايير الستة كلها أولًا.' : 'Rate all six criteria first.'); return; }
    const ok = await confirm({
      title: ar ? 'اعتماد التقييم؟' : 'Finalise this appraisal?',
      message: ar ? 'سيراه المعلم، ولا يمكن تعديله بعد الاعتماد.' : 'The teacher will see it, and it cannot be edited afterwards.',
      confirmLabel: ar ? 'اعتماد التقييم' : 'Finalise',
      cancelLabel: ar ? 'إلغاء' : 'Cancel',
    });
    if (!ok) return;
    // Edited while the dialog was open: the server's copy lacks those edits, so finalising would freeze a copy
    // the manager never confirmed. Stop and keep what they typed.
    if (dirty.current) return;
    await run(async () => { apply((await finaliseAppraisal(appraisalId)).appraisal); });
  };

  const replace = () => run(async () => {
    if (!detail?.teacherId) return;
    const r = await createAppraisal(detail.schoolId, detail.teacherId, detail.id);
    router.replace(`/manage-school/appraisal/${r.appraisal.id}` as never);
  });

  if (!detail) {
    if (error) {
      return (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{error}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
        </View>
      );
    }
    return <ActivityIndicator color={colors.primary} />;
  }

  if (!detail.canEdit) {
    return (
      <View style={{ gap: SPACE.lg }}>
        <AppraisalReadOnly appraisal={detail} lang={lang} />
        {!!error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{error}</Text>}
        {detail.status === 'final' && !detail.supersededById && !detail.former ? (
          <View style={{ alignItems: 'flex-start' }}>
            <Chip label={ar ? 'كتابة تقييم بديل' : 'Write a replacement'} color={colors.primary} onPress={() => void replace()} disabled={busy} />
          </View>
        ) : null}
      </View>
    );
  }

  const avg = averageRating(ratings.map(r => r.rating));
  return (
    <View style={{ gap: SPACE.lg }}>
      <Text accessibilityRole="header" style={heading}>{detail.teacherName}</Text>
      <Text style={caption}>{ar ? 'تقييم داخلي للمدرسة، وليس تقييمًا رسميًا. لا يراه المعلم إلا بعد الاعتماد.' : 'An internal school appraisal, not an official one. The teacher sees it only once it is finalised.'}</Text>
      {counts ? (
        <View style={{ gap: SPACE.xs }}>
          <Text style={caption}>{ar ? 'نشاط المعلم في آخر شهر (للاطلاع فقط، ولا يدخل في أي تقدير)' : 'The teacher’s activity this month (for reference only; it feeds no rating)'}</Text>
          <CountsBlock counts={counts} />
        </View>
      ) : null}
      <View style={{ gap: SPACE.xxs }}>
        <Text style={[caption, { color: colors.foreground }]}>{ar ? 'مقياس التقدير' : 'Rating scale'}</Text>
        {APPRAISAL_SCALE.map(s => <Text key={s.value} style={caption}>{`${s.value}. ${s[lang]}`}</Text>)}
      </View>
      {APPRAISAL_CRITERIA.map(c => {
        const r = ratings.find(x => x.criterion === c.id);
        return (
          <View key={c.id} style={{ gap: SPACE.sm }}>
            <Text style={body}>{criterionLabel(c.id, lang)}</Text>
            <RatingPicker value={r?.rating ?? null} lang={lang} label={criterionLabel(c.id, lang)} disabled={busy}
              onChange={v => edit(() => setRatings(list => setRating(list, c.id, v)))} />
            {r ? (
              <>
                <Text style={caption}>{`${ratingLabel(r.rating, lang)}: ${ratingMeaning(r.rating, lang)}`}</Text>
                <TextInput value={r.note} onChangeText={t => edit(() => setRatings(list => setNote(list, c.id, t)))} multiline maxLength={NOTE_MAX}
                  editable={!busy} placeholder={ar ? 'ملاحظة قصيرة (اختياري)' : 'A short note (optional)'} placeholderTextColor={colors.mutedForeground}
                  accessibilityLabel={`${criterionLabel(c.id, lang)}. ${ar ? 'ملاحظة' : 'Note'}`}
                  style={{ minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius, padding: SPACE.sm, color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }} />
              </>
            ) : null}
          </View>
        );
      })}
      {avg !== null ? <Text style={caption}>{ar ? `المتوسط (للاطلاع فقط): ${avg.toFixed(1)}` : `Average (for reference only): ${avg.toFixed(1)}`}</Text> : null}
      <View style={{ gap: SPACE.sm }}>
        <Text style={body}>{ar ? 'تعليق عام' : 'Overall comment'}</Text>
        <TextInput value={comment} onChangeText={t => edit(() => setComment(t.slice(0, COMMENT_MAX)))} multiline maxLength={COMMENT_MAX} editable={!busy}
          placeholder={ar ? 'تعليق عام (اختياري)' : 'An overall comment (optional)'} placeholderTextColor={colors.mutedForeground}
          accessibilityLabel={ar ? 'تعليق عام' : 'Overall comment'}
          style={{ minHeight: 88, borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius, padding: SPACE.sm, color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }} />
      </View>
      {!!error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{error}</Text>}
      {!!note && <Text accessibilityRole="alert" style={caption}>{note}</Text>}
      {!canFinalise(ratings) ? <Text style={caption}>{ar ? 'قيّم المعايير الستة أولًا' : 'Rate all six criteria first'}</Text> : null}
      <View style={{ flexDirection: row, gap: SPACE.sm, flexWrap: 'wrap' }}>
        <Chip label={ar ? 'حفظ المسودة' : 'Save draft'} color={colors.primary} onPress={() => void save()} disabled={busy} />
        <Chip label={ar ? 'اعتماد التقييم' : 'Finalise appraisal'} color={colors.primary} onPress={() => void finalise()} disabled={busy || !canFinalise(ratings)} />
      </View>
    </View>
  );
}
