/**
 * One review, for the manager or the teacher who sent it: the frozen copy, the notes, and
 * the actions the server says this viewer may take (`canComment`, `canApprove`). The copy is
 * the snapshot only; the live material is never fetched here.
 */
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useColors } from '@/hooks/useColors';
import { MY_SCHOOL_QUERY_KEY, approveReview, commentOnReview, getReview, type ReviewDetail } from '@/services/school';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { reviewKindLabel, reviewStatusLabel, staleLine } from '@/services/schoolReviewView';
import { readableOn } from '@/services/readableColor';
import { dateLocale } from '@/services/dateLabels';
import { Chip, useManagerText } from '@/components/school/ManagerPage';
import { SnapshotView } from '@/components/school/SnapshotView';
import { SPACE, TYPE } from '@/constants/theme';

export function ReviewThread({ reviewId }: { reviewId: string }) {
  const colors = useColors();
  const { ar, lang, row, body, caption, heading } = useManagerText();
  const queryClient = useQueryClient();
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const inFlight = useRef(false);
  const seq = useRef(0);

  const prevId = useRef(reviewId);
  if (prevId.current !== reviewId) { prevId.current = reviewId; seq.current++; setDetail(null); setLoadError(''); }

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const d = await getReview(reviewId);
      if (mine !== seq.current) return;
      setLoadError('');
      setDetail(d);
    } catch (e) {
      if (mine === seq.current) setLoadError(schoolErrorMessage(e, lang));
    }
  }, [reviewId, lang]);
  useFocusEffect(useCallback(() => { void load(); return () => { seq.current++; }; }, [load]));

  const act = async (fn: () => Promise<unknown>, after?: () => void) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await fn();
      after?.();
      void queryClient.invalidateQueries({ queryKey: MY_SCHOOL_QUERY_KEY });
      await load();
    } catch (e) {
      setError(schoolErrorMessage(e, lang));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const send = () => {
    const text = draft.trim();
    if (!text) return;
    void act(() => commentOnReview(reviewId, text), () => setDraft(''));
  };
  const approve = () => void act(() => approveReview(reviewId));

  if (loadError && !detail) {
    return (
      <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
        <Text style={[body, { color: colors.destructive }]}>{loadError}</Text>
        <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={() => void load()} />
      </View>
    );
  }
  if (!detail) return <ActivityIndicator color={colors.primary} />;

  const stale = staleLine(detail, lang);
  const when = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' });
  const isManager = detail.viewer === 'manager';
  const sideLabel = (s: 'teacher' | 'manager') => (s === 'manager' ? (ar ? 'المدير' : 'Manager') : (ar ? 'المعلم' : 'Teacher'));

  return (
    <>
      <View style={{ gap: SPACE.xs }}>
        <View style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm, flexWrap: 'wrap' }}>
          <Text accessibilityRole="header" style={[heading, { flex: 1, minWidth: 160 }]}>{detail.title}</Text>
          <View style={{ borderWidth: 1.5, borderColor: colors.primary, borderRadius: colors.radius, paddingHorizontal: SPACE.md, paddingVertical: SPACE.xs }}>
            <Text style={{ color: readableOn(colors.primary, colors.card), fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label }}>{reviewStatusLabel(detail.status, lang)}</Text>
          </View>
        </View>
        <Text style={caption}>
          {[reviewKindLabel(detail.sourceKind, lang), detail.teacherName, when(detail.createdAt)].filter(Boolean).join(' · ')}
          {detail.formerTeacher ? (ar ? ' · معلم سابق' : ' · Former teacher') : ''}
        </Text>
      </View>
      {!!detail.teacherNote && (
        <View style={{ gap: SPACE.xxs }}>
          <Text style={caption}>{ar ? 'ملاحظة المعلم' : "Teacher's note"}</Text>
          <Text selectable style={body}>{detail.teacherNote}</Text>
        </View>
      )}
      {!!stale && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{stale}</Text>}
      <SnapshotView snapshot={detail.snapshot} kind={detail.sourceKind} />

      <View style={{ gap: SPACE.md }}>
        <Text style={heading}>{ar ? 'الملاحظات' : 'Notes'}</Text>
        {detail.comments.length === 0 && <Text style={caption}>{ar ? 'لا ملاحظات بعد.' : 'No notes yet.'}</Text>}
        {detail.comments.map(c => (
          <View key={c.id} style={{ gap: SPACE.xxs, padding: SPACE.md, borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius, backgroundColor: colors.card }}>
            <Text style={caption}>{`${c.authorName} · ${sideLabel(c.side)} · ${when(c.createdAt)}`}</Text>
            <Text selectable style={body}>{c.body}</Text>
          </View>
        ))}
      </View>

      {detail.canComment ? (
        <View style={{ gap: SPACE.sm }}>
          <Text style={caption}>{isManager ? (ar ? 'أضف ملاحظة' : 'Add a note') : (ar ? 'ردّ' : 'Reply')}</Text>
          <TextInput
            value={draft} onChangeText={setDraft} multiline maxLength={2000}
            accessibilityLabel={isManager ? (ar ? 'أضف ملاحظة' : 'Add a note') : (ar ? 'ردّ' : 'Reply')}
            placeholderTextColor={colors.mutedForeground}
            style={{
              minHeight: 88, padding: SPACE.md, borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius,
              backgroundColor: colors.card, color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body,
              textAlign: row === 'row-reverse' ? 'right' : 'left', textAlignVertical: 'top',
            }}
          />
          <View style={{ flexDirection: row, gap: SPACE.sm, flexWrap: 'wrap' }}>
            <Chip label={ar ? 'إرسال' : 'Send'} color={colors.primary} disabled={busy || !draft.trim()} onPress={send} />
          </View>
        </View>
      ) : detail.formerTeacher ? (
        <Text style={caption}>{ar ? 'معلم سابق: لا يمكن إضافة ملاحظات' : 'Former teacher: notes cannot be added'}</Text>
      ) : null}

      {detail.canApprove && (
        <View style={{ flexDirection: row }}>
          <Chip label={ar ? 'اعتماد' : 'Approve'} color={colors.primary} disabled={busy} onPress={approve} />
        </View>
      )}
      {!!error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{error}</Text>}
      {!!loadError && (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{loadError}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={() => void load()} />
        </View>
      )}
    </>
  );
}
