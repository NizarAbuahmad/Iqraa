/**
 * Classes list — the entry point to the roster.
 *
 * A class exists so an evaluation can be assigned and a level can be attached
 * to a named student. Nothing here is invented locally: without the API the
 * screen says so rather than showing a roster that the server has never seen.
 */
import { SPACE, TYPE } from '@/constants/theme';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { RosterError, archiveClass, createClass, listClasses, type ClassGroup } from '@/services/roster';
import { confirm } from '@/services/confirm';
import { countStudents, type TranslationKey } from '@/services/i18n';
import { getPickerGrades, getPickerSubjects } from '@/services/curriculumData';
import { narrowSubjectsForGrade } from '@/services/teacherCatalogFilter';
import { classSubjectIds, classSubjectsLabel, inOptionOrder, resolveSelectedIds, toggleId } from '@/services/classSubjects';
import { RosterConsentGate } from '@/components/RosterConsentGate';
import { useViewportWidth } from '@/hooks/useViewportWidth';
import { CONTENT_MAX_WIDTH, DESKTOP_BREAKPOINT } from '@/constants/layout';
import { palette } from '@/constants/colors';
import { LoadError } from '@/components/ui/LoadError';
import { CLASSES_QUERY_KEY } from '@/services/rosterQueryKeys';
import { Button } from '@/components/ui/Button';
import { BackButton } from '@/components/ui/BackButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconTile } from '@/components/ui/IconTile';
import { useSurface } from '@/components/ui/Surface';
import { subjectChipColor } from '@/services/subjectTheme';

const ACCENT = palette.primary;
/** Solid fills carry white text: `hero` stays deep enough for that in dark mode. */
const ACCENT_FILL = palette.hero;

/**
 * This screen is stack-pushed (Profile → Classes, Teaching Plans → Classes),
 * so every visit used to be a fresh mount that re-earned the roster over the
 * network before painting anything. A minute of cache means a quick back-and
 * -forth (the common case — check a class, go back, open another) paints
 * instantly from the last fetch instead of blanking to a spinner again.
 */
const CLASSES_STALE_MS = 60_000;

/**
 * One row of pills in the new-class sheet — grade (pick one), then subjects
 * (pick any: a class teacher teaches one section several subjects).
 *
 * Renders nothing for a list of one: the teacher has no decision to make, and
 * the single value is submitted either way.
 */
function ChipRow({ label, options, selectedIds, onSelect, isRTL, lang, colors }: {
  label: string;
  options: readonly { id: string; name: string; nameAr: string }[];
  selectedIds: readonly string[];
  onSelect: (id: string) => void;
  isRTL: boolean;
  lang: string;
  colors: ReturnType<typeof useColors>;
}) {
  if (options.length < 2) return null;
  return (
    <View style={{ marginTop: 12, gap: 6 }}>
      <Text
        style={{
          color: colors.mutedForeground,
          fontFamily: 'ReadexPro_500Medium',
          fontSize: 12,
          textAlign: isRTL ? 'right' : 'left',
        }}
      >
        {label}
      </Text>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, flexWrap: 'wrap' }}>
        {options.map(o => {
          const active = selectedIds.includes(o.id);
          return (
            <Pressable
              key={o.id}
              onPress={() => onSelect(o.id)}
              accessibilityRole="button"
              aria-selected={active}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 18,
                borderWidth: 1.5,
                borderColor: active ? ACCENT : colors.controlBorder,
                backgroundColor: active ? palette.selected : colors.card,
              }}
            >
              <Text
                style={{
                  color: active ? ACCENT : colors.mutedForeground,
                  fontFamily: active ? 'ReadexPro_600SemiBold' : 'Almarai_400Regular',
                  fontSize: 13,
                }}
              >
                {lang === 'ar' ? o.nameAr : o.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * The roster's front door, and so where the consent gate sits. A teacher with
 * no attestation also has no classes — creating one is a write, and the server
 * refuses roster writes without it — so there is nothing behind this screen to
 * reach around it to. The server is the enforcement either way
 * (`lib/rosterConsent.ts`); this is what stops a teacher meeting that refusal
 * as a raw 403 after typing a name.
 */
export function ClassesList({ embedded = false, bottomInset = 0 }: { embedded?: boolean; bottomInset?: number }) {
  return (
    <RosterConsentGate>
      <ClassesListBody embedded={embedded} bottomInset={bottomInset} />
    </RosterConsentGate>
  );
}

/** The one global list a teacher has next to their classes: exams live in /evaluations, not under a class. */
function EvaluationsShortcut() {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const surface = useSurface();
  return (
    <Pressable
      onPress={() => router.push('/evaluations')}
      accessibilityRole="button"
      accessibilityLabel={t('evaluations')}
      style={[styles.shortcut, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <Ionicons name="document-text-outline" size={20} color={colors.primary} />
      <Text style={{ flex: 1, color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }}>
        {t('evaluations')}
      </Text>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
    </Pressable>
  );
}

function ClassesListBody({ embedded, bottomInset }: { embedded: boolean; bottomInset: number }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const queryClient = useQueryClient();

  const [error, setError] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('');
  // Only the grades/subjects this teacher picked on /setup-subjects are offered.
  const teacherScope = useTeacherScope();
  const [newGradeId, setNewGradeId] = useState(teacherScope.defaultIds.gradeId);
  /** null until the teacher touches the subject chips — every offered subject is ticked until then. */
  const [newSubjectIds, setNewSubjectIds] = useState<string[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const pickerGrades = getPickerGrades().filter(g => teacherScope.isGradeShown(g.id));

  /**
   * `classes.subject_id` has always existed and the API has always accepted
   * it, but this form never sent one — so every class created in the app
   * carries an empty subject, and a teacher who teaches two subjects to the
   * same grade has two indistinguishable classes.
   *
   * The choices are the subjects this teacher already said they teach *to
   * this grade* (`/setup-subjects`), which is the same narrowing the
   * curriculum browser does — nobody should have to state that twice.
   *
   * Multi-select, all ticked by default: a class teacher's section takes
   * several subjects from one roster, and a subject teacher offered one
   * subject sees no change. The first ticked, in picker order, is the primary
   * `subjectId` that teaching plans read.
   */
  const { user } = useAuth();
  const pickerSubjects = narrowSubjectsForGrade(
    getPickerSubjects(newGradeId),
    newGradeId,
    user?.teachingAssignments,
    user?.subjectIds,
  );
  const selectedSubjectIds = resolveSelectedIds(pickerSubjects, newSubjectIds);

  /**
   * The API answers in English; this screen is Arabic-first. Translate the
   * condition rather than echoing the server's sentence into the dialog.
   */
  const describe = useCallback(
    (err: unknown, fallback: TranslationKey): string => {
      if (err instanceof RosterError) {
        if (err.isStorageUnavailable) return t('rosterStorageUnavailable');
        if (err.status === 0 || err.status >= 500) return t(fallback);
        return err.message;
      }
      return t('rosterNeedsConnection');
    },
    [t],
  );

  const {
    data: classes = [],
    isLoading: loading,
    isError: loadFailed,
    error: loadErrorRaw,
    refetch,
  } = useQuery({
    queryKey: CLASSES_QUERY_KEY,
    queryFn: listClasses,
    staleTime: CLASSES_STALE_MS,
  });
  const loadError = loadFailed ? describe(loadErrorRaw, 'rosterLoadFailed') : '';

  const onDelete = async (group: ClassGroup) => {
    const name = lang === 'ar' && group.nameAr ? group.nameAr : group.name;
    const ok = await confirm({
      title: t('deleteClass'),
      message: t('deleteClassConfirm', name),
      confirmLabel: t('archive'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok || deletingId) return;
    setDeletingId(group.id);
    setError('');
    try {
      await archiveClass(group.id);
      // Drop it only once the archive actually persisted. Removing it
      // optimistically made a failed delete look done until the next focus
      // put the class straight back — the same trap the materials list hit.
      queryClient.setQueryData<ClassGroup[]>(CLASSES_QUERY_KEY, prev =>
        (prev ?? []).filter(c => c.id !== group.id),
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setError(describe(err, 'rosterLoadFailed'));
    } finally {
      setDeletingId(null);
    }
  };

  const onCreate = async () => {
    const name = newName.trim();
    if (!name || creating) return;
    setCreating(true);
    setError('');
    try {
      const created = await createClass({
        name,
        gradeId: newGradeId,
        subjectIds: inOptionOrder(pickerSubjects, selectedSubjectIds),
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowNew(false);
      setNewName('');
      setNewGradeId(teacherScope.defaultIds.gradeId);
      setNewSubjectIds(null);
      queryClient.setQueryData<ClassGroup[]>(CLASSES_QUERY_KEY, prev => [...(prev ?? []), created]);
      router.push({ pathname: '/classes/[id]', params: { id: created.id } });
    } catch (err) {
      setError(describe(err, 'rosterCreateFailed'));
    } finally {
      setCreating(false);
    }
  };

  // An action error (create/delete) takes priority over a stale load error —
  // it's the more recent thing the teacher is looking at.
  const displayError = error || loadError;
  const align = isRTL ? 'right' : 'left';
  const viewportW = useViewportWidth();
  const isDesktop = Platform.OS === 'web' && viewportW >= DESKTOP_BREAKPOINT;
  const numColumns = isDesktop ? 3 : 1;
  const centered = { width: '100%' as const, maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' as const };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.hero, { backgroundColor: ACCENT_FILL, paddingTop: embedded ? 12 : insets.top + 12 }]}>
        <View style={styles.heroNav}>
          <Pressable
            onPress={() => setShowNew(true)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('newClass')}
            style={styles.heroAddBtn}
          >
            <Ionicons name="add" size={20} color="#fff" />
          </Pressable>
          {embedded ? null : <BackButton color="#fff" />}
        </View>
        <View style={{ alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
          <Text style={[styles.heroTitle, { fontFamily: 'ReadexPro_700Bold' }]}>
            {t('myClasses')}
          </Text>
          {!loading && classes.length > 0 && (
            <Text style={styles.heroSub}>
              {lang === 'ar' ? `${classes.length} شعبة` : `${classes.length} classes`}
            </Text>
          )}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={ACCENT} />
        </View>
      ) : (
        <FlatList
          key={numColumns}
          data={classes}
          keyExtractor={c => c.id}
          numColumns={numColumns}
          columnWrapperStyle={numColumns > 1 ? { gap: 12 } : undefined}
          contentContainerStyle={[{ padding: 20, paddingBottom: 100 + (embedded ? bottomInset : 0), gap: 12 }, centered]}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <>
              {embedded ? <EvaluationsShortcut /> : null}
              {displayError ? (
                <LoadError message={displayError} onRetry={() => { setError(''); void refetch(); }} />
              ) : null}
            </>
          }
          ListEmptyComponent={
            displayError ? null : (
              <EmptyState icon="people-outline" title={t('noClassesYet')} body={t('noClassesDesc')} action={{ label: t('newClass'), onPress: () => setShowNew(true) }} />
            )
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push({ pathname: '/classes/[id]', params: { id: item.id } })}
              // LanguageContext pins I18nManager to LTR, so a plain 'row' never mirrors (web or native): without this the Arabic card read tile, name, bin, chevron from the left.
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, flexDirection: isRTL ? 'row-reverse' : 'row' }, numColumns > 1 && { flex: 1 }]}
            >
              {/* The tile wears the class's first subject, so a list of classes sorts by colour before it is read. */}
              <IconTile icon="people-outline" glyph="classes" color={subjectChipColor(classSubjectIds(item)[0], colors.card)} size={44} />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.cardTitle,
                    { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align },
                  ]}
                >
                  {lang === 'ar' && item.nameAr ? item.nameAr : item.name}
                </Text>
                <Text
                  style={[
                    styles.cardMeta,
                    { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align },
                  ]}
                >
                  {/* Storing the subject is only worth anything if it shows:
                      two classes of the same grade differ by this line.
                      Classes created before the picker existed have no
                      subject — they keep the bare student count. */}
                  {[classSubjectsLabel(classSubjectIds(item), lang, n => t('subjects_count', n)), countStudents(item.studentCount, lang)]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              {/* Deleting a class was reachable from nowhere: archiveClass has
                  existed in services/roster.ts since the roster shipped and no
                  screen ever called it, so a class created by mistake stayed on
                  this list forever. Put here rather than inside the class
                  screen — this is where you look at a class you no longer want,
                  and it saves opening the thing you are trying to get rid of. */}
              <Pressable
                onPress={() => { void onDelete(item); }}
                disabled={deletingId === item.id}
                hitSlop={15}
                accessibilityRole="button"
                accessibilityLabel={t('deleteClass')}
              >
                {deletingId === item.id ? (
                  <ActivityIndicator size="small" color={colors.mutedForeground} />
                ) : (
                  <Ionicons name="trash-outline" size={20} color={colors.mutedForeground} />
                )}
              </Pressable>
              <Ionicons
                name={isRTL ? 'chevron-back' : 'chevron-forward'}
                size={20}
                color={colors.mutedForeground}
              />
            </Pressable>
          )}
        />
      )}

      {/* Hidden while the list is empty: the empty state carries the same
          button where the eye already is, and two read as two actions. */}
      {classes.length > 0 && (
      <Pressable
        onPress={() => setShowNew(true)}
        accessibilityRole="button"
        style={[styles.fab, { backgroundColor: ACCENT_FILL, bottom: (embedded ? bottomInset : insets.bottom) + 24, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
      >
        <Ionicons name="add" size={24} color="#fff" />
        <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: 14 }}>{t('newClass')}</Text>
      </Pressable>
      )}

      <Modal visible={showNew} transparent animationType="fade" onRequestClose={() => setShowNew(false)}>
        <KeyboardSafeView>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text
              style={[
                styles.modalTitle,
                { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align },
              ]}
            >
              {t('newClass')}
            </Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder={t('classNamePlaceholder')}
              placeholderTextColor={colors.mutedForeground}
              autoFocus
              style={[
                styles.input,
                {
                  color: colors.foreground,
                  borderColor: colors.border,
                  fontFamily: 'Almarai_400Regular',
                  textAlign: align,
                },
              ]}
            />
            {/* Two pill rows now, so each needs saying which it is. Either one
                hides itself when it holds a single option — that is not a
                choice, and the value is sent regardless. */}
            <ChipRow
              label={t('grade')}
              options={pickerGrades}
              selectedIds={[newGradeId]}
              onSelect={id => { setNewGradeId(id); setNewSubjectIds(null); }}
              isRTL={isRTL}
              lang={lang}
              colors={colors}
            />
            <ChipRow
              label={t('classSubjects')}
              options={pickerSubjects}
              selectedIds={selectedSubjectIds}
              onSelect={id => setNewSubjectIds(toggleId(selectedSubjectIds, id))}
              isRTL={isRTL}
              lang={lang}
              colors={colors}
            />
            {/* The list's error banner sits behind this sheet, so a failed
                create looked like nothing happened. Say it here too. */}
            {error ? (
              <View style={[styles.modalError, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Ionicons name="alert-circle" size={16} color={colors.destructive} />
                <Text
                  style={{
                    color: colors.destructive,
                    fontFamily: 'Almarai_400Regular',
                    fontSize: TYPE.body,
                    lineHeight: 22,
                    flex: 1,
                    textAlign: align,
                  }}
                >
                  {error}
                </Text>
              </View>
            ) : null}
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => {
                  setShowNew(false);
                  setNewGradeId(teacherScope.defaultIds.gradeId);
                  setNewSubjectIds(null);
                }}
                style={styles.modalBtn}
              >
                <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold' }}>
                  {t('cancel')}
                </Text>
              </Pressable>
              <Pressable
                onPress={onCreate}
                disabled={!newName.trim() || creating}
                style={[
                  styles.modalBtn,
                  styles.modalPrimary,
                  { backgroundColor: ACCENT_FILL, opacity: !newName.trim() || creating ? 0.5 : 1 },
                ]}
              >
                {creating ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold' }}>
                    {t('createClass')}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
        </KeyboardSafeView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 14, gap: 8 },
  heroNav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroAddBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontSize: 26, color: '#fff' },
  heroSub: { fontSize: TYPE.body, color: 'rgba(255,255,255,0.70)', marginTop: 3, fontFamily: 'Almarai_400Regular' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  shortcut: { alignItems: 'center', gap: SPACE.md, padding: SPACE.lg },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  cardTitle: { fontSize: 16 },
  cardMeta: { fontSize: TYPE.body, lineHeight: 24, marginTop: 4 },
  fab: {
    position: 'absolute',
    alignSelf: 'center',
    height: 52,
    paddingHorizontal: 20,
    gap: 6,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: { width: '100%', maxWidth: 420, borderRadius: 16, padding: 20, gap: 14 },
  modalTitle: { fontSize: 18 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: TYPE.body },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  modalError: { alignItems: 'flex-start', gap: 8 },
  modalBtn: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10 },
  modalPrimary: { minWidth: 110, alignItems: 'center' },
});
