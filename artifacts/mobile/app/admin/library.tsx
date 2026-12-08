/**
 * Library upload — where Iqrra staff publish ready-made resources.
 *
 * Grade → subject → lesson (optional) → category → title, then a file (up to
 * 25 MB, straight to storage) or a link (long videos, online games). Below the
 * form, what is already published for the grade, with delete.
 *
 * Role-gated client-side for the UI only; the server enforces `system_admin`
 * on every write (api-server routes/library.ts).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';

import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { PickerField } from '@/components/ui/PickerField';
import { confirm } from '@/services/confirm';
import { getLessonById, getLessonsForUnit, getUnitsForSubjectGrade } from '@/services/knowledgeBase';
import {
  LIBRARY_CATEGORIES,
  MAX_LIBRARY_FILE_BYTES,
  addLibraryLink,
  deleteLibraryItem,
  listLibraryChecked,
  updateLibraryItem,
  uploadLibraryFile,
  type LibraryCategory,
  type LibraryItem,
} from '@/services/libraryApi';
import type { TranslationKey } from '@/services/i18n';
import { getSubjectsForGrade, getVisibleGrades } from '@workspace/curriculum';
import { allPremade } from '@workspace/curriculum/premade';
import { usePremadeReady, premadeOrEmpty } from '@/services/usePremadeReady';
import { buildResourceCatalog } from '@/services/resourceCatalog';
import { gradeCoverage, libraryCoverage } from '@/services/libraryCoverage';
import { SPACE, TYPE, RADIUS } from '@/constants/theme';
import { palette } from '@/constants/colors';
import { BackButton } from '@/components/ui/BackButton';

const ACCENT = palette.primary;

const CATEGORY_LABEL: Record<LibraryCategory, TranslationKey> = {
  infographic: 'libraryCatInfographic',
  video: 'libraryCatVideo',
  audio: 'libraryCatAudio',
  game: 'libraryCatGame',
  worksheet: 'libraryCatWorksheet',
  template: 'libraryCatTemplate',
  presentation: 'libraryCatPresentation',
  document: 'libraryCatDocument',
  image: 'libraryCatImage',
};

type Picked = { name: string; mimeType: string; size: number; uri: string; file?: File };

/** The item's subject by name, or its id when the catalog no longer has it. */
function subjectName(item: LibraryItem, lang: string): string {
  const subject = getSubjectsForGrade(item.gradeId).find(s => s.id === item.subjectId);
  return subject ? (lang === 'ar' ? subject.nameAr : subject.name) : item.subjectId;
}

/** The item's grade by name, or its id when the catalog does not list it. */
function gradeName(item: LibraryItem, lang: string): string {
  const grade = getVisibleGrades().find(g => g.id === item.gradeId);
  return grade ? (lang === 'ar' ? grade.nameAr : grade.name) : item.gradeId;
}

/** Every lesson of one subject in one grade, in book order. */
function lessonsOf(subjectId: string, gradeId: string) {
  return getUnitsForSubjectGrade(subjectId, gradeId).flatMap(u => getLessonsForUnit(u.id));
}

/**
 * Where an item is filed, in words: subject, then lesson. The list showed raw
 * ids («mathematics · kbl-math-s1-nccd-u1_l1»), so an admin could not see
 * that an edit had moved anything.
 */
function placeName(item: LibraryItem, lang: string): string {
  const lesson = item.lessonId ? getLessonById(item.lessonId) : undefined;
  const parts = [subjectName(item, lang)];
  if (item.lessonId) parts.push(lesson ? (lang === 'ar' ? lesson.titleAr : lesson.titleEn) : item.lessonId);
  return parts.join(' · ');
}

export default function LibraryAdminScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ gradeId?: string }>();
  const align = isRTL ? 'right' : 'left';

  const grades = getVisibleGrades();
  const [gradeIdx, setGradeIdx] = useState(() => Math.max(0, grades.findIndex(g => g.id === params.gradeId)));
  const gradeId = grades[gradeIdx]?.id ?? '';
  const subjects = useMemo(() => getSubjectsForGrade(gradeId), [gradeId]);
  const [subjectIdx, setSubjectIdx] = useState(0);
  const subjectId = subjects[subjectIdx]?.id ?? '';
  /** Item currently being edited — null means "add new". */
  const [editing, setEditing] = useState<LibraryItem | null>(null);
  const editingId = editing?.id ?? null;
  // Editing keeps an item's grade and subject (PATCH cannot move them), so its
  // lesson list is its own subject's — not whatever the pickers above held.
  const lessonGradeId = editing?.gradeId ?? gradeId;
  const lessonSubjectId = editing?.subjectId ?? subjectId;
  const lessons = useMemo(() => lessonsOf(lessonSubjectId, lessonGradeId), [lessonSubjectId, lessonGradeId]);
  // A whole subject or one lesson. There was a «الفصل الأول/الثاني» scope too,
  // dropped on 2026-11-13: nothing a teacher sees read it (no filter, no badge),
  // so tagging an item with a semester changed nothing.
  const [scope, setScope] = useState<'all' | 'lesson'>('all');
  const [lessonIdx, setLessonIdx] = useState(0);
  const [category, setCategory] = useState<LibraryCategory>('infographic');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const [mode, setMode] = useState<'file' | 'link'>('file');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [existing, setExisting] = useState<LibraryItem[]>([]);
  /** The last load failed — the coverage list must not then call every lesson empty. */
  const [loadFailed, setLoadFailed] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  const reload = useCallback(() => {
    void listLibraryChecked(gradeId).then(rows => {
      setExisting(rows ?? []);
      setLoadFailed(rows === null);
    });
  }, [gradeId]);
  useEffect(reload, [reload]);

  // What a teacher's «من المكتبة لهذا الدرس» would find for each lesson of the
  // picked subject: the same catalog (a file with no URL is a dead row and
  // counts for nothing), the ready-made sheets included, joined by lesson id.
  const subjectLessons = useMemo(() => lessonsOf(subjectId, gradeId), [subjectId, gradeId]);
  const premadeReady = usePremadeReady();
  const catalog = useMemo(
    () =>
      buildResourceCatalog({
        uploaded: existing,
        premade: premadeOrEmpty(premadeReady, allPremade).filter(sheet => sheet.gradeId === gradeId),
        qr: [],
      }),
    [existing, gradeId, premadeReady],
  );
  const coverage = useMemo(
    () => libraryCoverage(subjectLessons, catalog, subjectId),
    [catalog, subjectId, subjectLessons],
  );
  // The whole grade at a glance: every subject, worst first.
  const gradeRows = useMemo(
    () => gradeCoverage(subjects.map(s => ({ subjectId: s.id, lessons: lessonsOf(s.id, gradeId) })), catalog),
    [catalog, subjects, gradeId],
  );

  // A lesson belongs to one subject; a subject list belongs to one grade. Reset
  // in the pickers' handlers, not in an effect on the ids: an effect also fired
  // after «edit» filled the form, and threw away the item's own lesson.
  const pickGrade = (i: number) => {
    setGradeIdx(i);
    setSubjectIdx(0);
    setLessonIdx(0);
    setScope('all');
  };
  const pickSubject = (i: number) => {
    setSubjectIdx(i);
    setLessonIdx(0);
    setScope('all');
  };

  if (user?.role !== 'system_admin') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }}>{t('libraryAdminNotAllowed')}</Text>
      </View>
    );
  }

  /** File the next upload under a lesson the coverage list says has nothing. */
  const fileUnder = (lessonId: string) => {
    setScope('lesson');
    setLessonIdx(Math.max(0, lessons.findIndex(l => l.id === lessonId)));
    setMessage(null);
  };

  const startEdit = (item: LibraryItem) => {
    setEditing(item);
    setTitle(item.titleAr);
    setDescription(item.description ?? '');
    setCategory(item.category);
    setThumbnailUrl(item.thumbnailUrl ?? '');
    setThumbnailFailed(false);
    setScope(item.lessonId ? 'lesson' : 'all');
    // The picker shows the item's own lesson. -1 when the KB no longer has it:
    // the picker is then blank and saving keeps the id it already had.
    setLessonIdx(item.lessonId ? lessonsOf(item.subjectId, item.gradeId).findIndex(l => l.id === item.lessonId) : 0);
    setMessage(null);
    // The form sits above the list the pencil lives in; without this the form fills
    // in off-screen and the tap looks like it did nothing.
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const cancelEdit = () => {
    setEditing(null);
    setScope('all');
    setLessonIdx(0);
    setTitle('');
    setDescription('');
    setThumbnailUrl('');
    setThumbnailFailed(false);
    setPicked(null);
    setUrl('');
    setMessage(null);
  };

  const pickFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    if (result.canceled || !result.assets?.[0]) return;
    const a = result.assets[0];
    setPicked({ name: a.name, mimeType: a.mimeType ?? '', size: a.size ?? 0, uri: a.uri, file: a.file });
    if (!title.trim()) setTitle(a.name.replace(/\.[^.]+$/, ''));
    setMessage(null);
  };

  const save = async () => {
    setMessage(null);
    const meta = {
      gradeId,
      subjectId,
      lessonId: scope === 'lesson' ? (lessons[lessonIdx]?.id ?? editing?.lessonId ?? null) : null,
      // Always none: saving an edit also clears a semester tag left from before
      // the option went, so no item carries a filing nobody can see or change.
      semester: null,
      category,
      titleAr: title.trim(),
      description: description.trim(),
      thumbnailUrl: thumbnailUrl.trim() || null,
    };
    if (!editingId && (!meta.gradeId || !meta.subjectId || !meta.titleAr || (mode === 'file' ? !picked : !url.trim()))) {
      setMessage({ ok: false, text: t('libraryAdminMissing') });
      return;
    }
    // Mirrors the server's own check (libraryResource.ts) — catching it here
    // means the admin sees why instead of a save that "worked" but truncated
    // a long signed URL into a dead link.
    if (meta.thumbnailUrl && (meta.thumbnailUrl.length > 2000 || !/^https:\/\//.test(meta.thumbnailUrl))) {
      setMessage({ ok: false, text: t('libraryAdminThumbnailBadUrl') });
      return;
    }
    if (!editingId && mode === 'file' && picked && picked.size > MAX_LIBRARY_FILE_BYTES) {
      setMessage({ ok: false, text: t('libraryAdminTooBig') });
      return;
    }
    if (editingId && !meta.titleAr) {
      setMessage({ ok: false, text: t('libraryAdminMissing') });
      return;
    }
    setBusy(true);
    try {
      if (editingId) {
        await updateLibraryItem(editingId, {
          titleAr: meta.titleAr,
          description: meta.description,
          category: meta.category,
          thumbnailUrl: meta.thumbnailUrl ?? null,
          semester: meta.semester,
          lessonId: meta.lessonId,
        });
        setEditing(null);
        setScope('all');
        setLessonIdx(0);
      } else if (mode === 'file' && picked) {
        // Web hands back a File; native a file:// uri that fetch turns into a Blob.
        const blob = picked.file ?? (await (await fetch(picked.uri)).blob());
        await uploadLibraryFile(meta, blob, picked.mimeType || blob.type);
      } else {
        await addLibraryLink(meta, url.trim());
      }
      setMessage({ ok: true, text: t('libraryAdminSaved') });
      setTitle('');
      setDescription('');
      setPicked(null);
      setUrl('');
      setThumbnailUrl('');
      setThumbnailFailed(false);
      reload();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: LibraryItem) => {
    const ok = await confirm({
      title: t('libraryAdminDeleteConfirm'),
      message: item.titleAr,
      confirmLabel: t('libraryAdminDelete'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok) return;
    if (!(await deleteLibraryItem(item.id))) return;
    // Deleting the item being edited left the form in edit mode, and its next save was a PATCH to a 404.
    if (item.id === editingId) cancelEdit();
    reload();
  };

  const input: TextStyle[] = [
    styles.input,
    { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius, textAlign: align },
  ];
  const label: TextStyle[] = [styles.label, { color: colors.foreground, textAlign: align }];

  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: 60, maxWidth: 720, width: '100%', alignSelf: 'center' }}
    >
      <View style={[styles.header, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <BackButton color={colors.foreground} />
        <Text style={[styles.title, { color: colors.foreground, textAlign: align }]}>{t('libraryAdminTitle')}</Text>
      </View>

      {editing ? (
        // Grade and subject are not editable: PATCH cannot move an item, and
        // pickers that looked editable here saved nothing.
        <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align, marginBottom: 8 }]}>
          {t('libraryAdminEditPlace', `${gradeName(editing, lang)} · ${subjectName(editing, lang)}`)}
        </Text>
      ) : (
        <>
          <PickerField
            label={t('libraryAdminGrade')}
            value={lang === 'ar' ? grades[gradeIdx]?.nameAr ?? '' : grades[gradeIdx]?.name ?? ''}
            options={grades.map(g => (lang === 'ar' ? g.nameAr : g.name))}
            onChange={pickGrade}
            colors={colors}
            isRTL={isRTL}
            accent={ACCENT}
          />
          <PickerField
            label={t('libraryAdminSubject')}
            value={lang === 'ar' ? subjects[subjectIdx]?.nameAr ?? '' : subjects[subjectIdx]?.name ?? ''}
            options={subjects.map(s => (lang === 'ar' ? s.nameAr : s.name))}
            onChange={pickSubject}
            colors={colors}
            isRTL={isRTL}
            accent={ACCENT}
          />
          {subjectLessons.length > 0 ? (
            <View style={[styles.coverage, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.coverageTitle, { color: colors.foreground, textAlign: align }]}>
                {loadFailed
                  ? t('libraryCoverageFailed')
                  : coverage.empty.length === 0
                    ? t('libraryCoverageAllCovered', subjectLessons.length)
                    : t('libraryCoverageEmpty', coverage.empty.length, subjectLessons.length)}
              </Text>
              {!loadFailed && coverage.empty.length > 0 ? (
                <>
                  <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>
                    {t('libraryCoverageHint')}
                    {coverage.subjectWide > 0 ? ` ${t('libraryCoverageSubjectWide', coverage.subjectWide)}` : ''}
                  </Text>
                  <View style={[styles.coverageChips, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    {coverage.empty.map(lesson => (
                      <Pressable
                        key={lesson.id}
                        onPress={() => fileUnder(lesson.id)}
                        accessibilityRole="button"
                        accessibilityLabel={t('libraryCoverageFileUnder', lesson.titleAr)}
                        style={({ pressed }) => [
                          styles.coverageChip,
                          { borderColor: colors.border, backgroundColor: colors.muted, opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        <Text style={[styles.coverageChipText, { color: colors.foreground }]}>{lesson.titleAr}</Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : null}
            </View>
          ) : null}
          {!loadFailed && gradeRows.length > 1 ? (
            <View style={[styles.coverage, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.coverageTitle, { color: colors.foreground, textAlign: align }]}>
                {t('libraryCoverageGradeTitle')}
              </Text>
              {gradeRows.map(row => {
                const subject = subjects.find(s => s.id === row.subjectId);
                const name = subject ? (lang === 'ar' ? subject.nameAr : subject.name) : row.subjectId;
                const selected = row.subjectId === subjectId;
                return (
                  <Pressable
                    key={row.subjectId}
                    onPress={() => pickSubject(Math.max(0, subjects.findIndex(s => s.id === row.subjectId)))}
                    accessibilityRole="button"
                    aria-selected={selected}
                    style={({ pressed }) => [
                      styles.gradeRow,
                      {
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                        borderColor: selected ? ACCENT : colors.controlBorder,
                        backgroundColor: colors.muted,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.coverageChipText, { color: colors.foreground, flex: 1, textAlign: align }]}>{name}</Text>
                    <Text style={[styles.coverageTitle, { color: row.empty === 0 ? colors.mutedForeground : colors.foreground }]}>
                      {row.empty === 0 ? t('libraryCoverageRowDone', row.total) : t('libraryCoverageRow', row.empty, row.total)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </>
      )}
      <Text style={label}>{t('libraryAdminScope')}</Text>
      <View style={[styles.chips, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {(['all', 'lesson'] as const).map(s => (
          <Pressable
            key={s}
            onPress={() => setScope(s)}
            accessibilityRole="button"
            aria-selected={s === scope}
            style={[styles.chip, { backgroundColor: s === scope ? ACCENT : colors.muted }]}
          >
            <Text style={{ color: s === scope ? palette.primaryForeground : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>
              {s === 'all' ? t('libraryAdminScopeAll') : t('libraryAdminScopeLesson')}
            </Text>
          </Pressable>
        ))}
      </View>
      {scope === 'lesson' ? (
        <PickerField
          label={t('libraryAdminLesson')}
          value={lessons[lessonIdx]?.titleAr ?? ''}
          options={lessons.map(l => l.titleAr)}
          onChange={setLessonIdx}
          colors={colors}
          isRTL={isRTL}
          accent={ACCENT}
          maxHeight={320}
        />
      ) : null}

      <Text style={label}>{t('libraryAdminCategory')}</Text>
      <View style={[styles.chips, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {LIBRARY_CATEGORIES.map(c => (
          <Pressable
            key={c}
            onPress={() => setCategory(c)}
            accessibilityRole="button"
            aria-selected={c === category}
            style={[styles.chip, { backgroundColor: c === category ? ACCENT : colors.muted }]}
          >
            <Text style={{ color: c === category ? palette.primaryForeground : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>
              {t(CATEGORY_LABEL[c])}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={label}>{t('libraryAdminItemTitle')}</Text>
      <TextInput value={title} onChangeText={setTitle} style={input} maxLength={200} />
      <Text style={label}>{t('libraryAdminDescription')}</Text>
      <TextInput value={description} onChangeText={setDescription} style={[...input, { minHeight: 70 }]} multiline maxLength={1000} />
      <Text style={label}>{t('libraryAdminThumbnail')}</Text>
      <TextInput
        value={thumbnailUrl}
        onChangeText={v => { setThumbnailUrl(v); setThumbnailFailed(false); }}
        style={input}
        autoCapitalize="none"
        keyboardType="url"
        placeholder="https://"
      />
      {thumbnailUrl.trim() ? (
        thumbnailFailed ? (
          <Text style={[styles.hint, { color: '#B42318', textAlign: align, marginBottom: 8 }]}>
            {t('libraryAdminThumbnailPreviewFailed')}
          </Text>
        ) : (
          <Image
            source={{ uri: thumbnailUrl.trim() }}
            style={[styles.thumbPreview, { borderColor: colors.border, borderRadius: colors.radius }]}
            resizeMode="cover"
            onError={() => setThumbnailFailed(true)}
          />
        )
      ) : null}

      {/* The file or link itself is immutable (PATCH changes metadata only), so
          editing offers neither: a URL typed here used to be silently dropped. */}
      {editing ? null : (
      <>
      <View style={[styles.chips, { flexDirection: isRTL ? 'row-reverse' : 'row', marginTop: 8 }]}>
        {(['file', 'link'] as const).map(m => (
          <Pressable
            key={m}
            onPress={() => setMode(m)}
            style={[styles.chip, { backgroundColor: m === mode ? ACCENT : colors.muted }]}
          >
            <Text style={{ color: m === mode ? palette.primaryForeground : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>
              {t(m === 'file' ? 'libraryAdminFile' : 'libraryAdminLink')}
            </Text>
          </Pressable>
        ))}
      </View>

      {mode === 'file' ? (
        <View style={{ gap: 6 }}>
          <Pressable onPress={pickFile} style={[styles.pickBtn, { borderColor: ACCENT, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="cloud-upload-outline" size={20} color={ACCENT} />
            <Text numberOfLines={1} style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', flexShrink: 1 }}>
              {picked ? `${picked.name} · ${(picked.size / 1024 / 1024).toFixed(1)} MB` : t('libraryAdminPickFile')}
            </Text>
          </Pressable>
          <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>{t('libraryAdminFileHint')}</Text>
        </View>
      ) : (
        <>
          <Text style={label}>{t('libraryAdminUrl')}</Text>
          <TextInput value={url} onChangeText={setUrl} style={input} autoCapitalize="none" keyboardType="url" placeholder="https://" />
        </>
      )}
      </>
      )}

      {message ? (
        <Text style={[styles.hint, { color: message.ok ? colors.primary : '#B42318', textAlign: align, marginTop: 10 }]}>{message.text}</Text>
      ) : null}

      {editingId ? (
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10, marginTop: 16, marginBottom: 28 }}>
          <Pressable
            onPress={save}
            disabled={busy}
            style={[styles.saveBtn, { flex: 1, margin: 0, backgroundColor: palette.hero, borderRadius: colors.radius, opacity: busy ? 0.7 : 1 }]}
          >
            {busy ? <ActivityIndicator color="#fff" /> : null}
            <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body }}>
              {busy ? t('libraryAdminSaving') : t('libraryAdminEditSave')}
            </Text>
          </Pressable>
          <Pressable
            onPress={cancelEdit}
            style={[styles.saveBtn, { margin: 0, paddingHorizontal: 20, backgroundColor: colors.muted, borderRadius: colors.radius }]}
          >
            <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body }}>{t('cancel')}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={save}
          disabled={busy}
          style={[styles.saveBtn, { backgroundColor: palette.hero, borderRadius: colors.radius, opacity: busy ? 0.7 : 1 }]}
        >
          {busy ? <ActivityIndicator color="#fff" /> : null}
          <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body }}>
            {busy ? t('libraryAdminSaving') : t('libraryAdminSave')}
          </Text>
        </Pressable>
      )}

      <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign: align }]}>
        {t('libraryAdminExisting')} · {existing.length}
      </Text>
      {existing.map(item => (
        <View
          key={item.id}
          style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }}>{item.titleAr}</Text>
            <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>
              {t(CATEGORY_LABEL[item.category] ?? 'libraryCatDocument')} · {placeName(item, lang)}
            </Text>
          </View>
          <Pressable onPress={() => startEdit(item)} hitSlop={8} accessibilityLabel={t('libraryAdminEditSave')}>
            <Ionicons name="pencil-outline" size={20} color={ACCENT} />
          </Pressable>
          <Pressable onPress={() => remove(item)} hitSlop={8} accessibilityLabel={t('libraryAdminDelete')}>
            <Ionicons name="trash-outline" size={20} color="#B42318" />
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  header: { alignItems: 'center', gap: 12, marginBottom: 18 },
  title: { flex: 1, fontSize: 20, fontFamily: 'ReadexPro_700Bold' },
  label: { fontSize: 14, fontFamily: 'ReadexPro_500Medium', marginBottom: 6, marginTop: 6 },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: TYPE.body, fontFamily: 'Almarai_400Regular', marginBottom: 8 },
  thumbPreview: { width: 120, height: 90, borderWidth: 1, marginBottom: 8 },
  chips: { flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20 },
  pickBtn: { alignItems: 'center', gap: 10, borderWidth: 1.5, borderStyle: 'dashed', padding: 16 },
  hint: { fontSize: 12, lineHeight: 18, fontFamily: 'Almarai_400Regular' },
  saveBtn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, marginTop: 16, marginBottom: 28 },
  sectionTitle: { fontSize: TYPE.body, fontFamily: 'ReadexPro_700Bold', marginBottom: 10 },
  row: { alignItems: 'center', gap: 10, borderWidth: 1, padding: 12, marginBottom: 8 },
  coverage: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, gap: SPACE.sm, marginTop: SPACE.sm, marginBottom: SPACE.sm },
  coverageTitle: { fontSize: TYPE.label, fontFamily: 'ReadexPro_600SemiBold' },
  gradeRow: { alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, minHeight: 44 },
  coverageChips: { flexWrap: 'wrap', gap: SPACE.sm },
  coverageChip: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, minHeight: 44, justifyContent: 'center' },
  coverageChipText: { fontSize: TYPE.label, fontFamily: 'Almarai_400Regular' },
});
