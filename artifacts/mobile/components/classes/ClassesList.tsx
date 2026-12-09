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
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { isTeacherRole, useAuth } from '@/context/AuthContext';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import {
  RosterError,
  archiveClass,
  createClass,
  getLinkRequestSummary,
  listClasses,
  type ClassGroup,
} from '@/services/roster';
import { confirm } from '@/services/confirm';
import { countStudents, type TranslationKey } from '@/services/i18n';
import { getPickerGrades, getPickerSubjects } from '@/services/curriculumData';
import { narrowSubjectsForGrade } from '@/services/teacherCatalogFilter';
import {
  classSubjectIds,
  classSubjectsLabel,
  inOptionOrder,
  resolveSelectedIds,
  subjectLabel,
  toggleId,
} from '@/services/classSubjects';
import { RosterConsentGate } from '@/components/RosterConsentGate';
import { useViewportWidth } from '@/hooks/useViewportWidth';
import { CONTENT_MAX_WIDTH, DESKTOP_BREAKPOINT } from '@/constants/layout';
import { ICON } from '@/constants/icons';
import { LoadError } from '@/components/ui/LoadError';
import { CLASSES_QUERY_KEY, linkRequestSummaryQueryKey } from '@/services/rosterQueryKeys';
import { BackButton } from '@/components/ui/BackButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { useStudentAccountsEnabled } from '@/services/features';
import {
  CARD_TEXT,
  CLASS_CARDS,
  classCardLooks,
  type ClassCardLook,
  classNameLine,
  classNameSize,
  classesCountLine,
  displayDigits,
  filterBySubject,
  joinRequestsChip,
  subjectFilterIds,
} from '@/services/classCards';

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
                borderColor: active ? colors.primary : colors.controlBorder,
                backgroundColor: active ? colors.selected : colors.card,
              }}
            >
              <Text
                style={{
                  color: active ? colors.primary : colors.mutedForeground,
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

  /*
   * Waiting join requests per class: the one status the app already holds for a
   * class (the bell reads the same query, so this is usually a cache hit). A failed
   * read counts nothing — the chip must not invent requests, and the class's own
   * banner is still there. Gated like the bell: a disabled query keeps its last data.
   */
  const studentAccounts = useStudentAccountsEnabled();
  const countsRequests = studentAccounts && isTeacherRole(user?.role);
  const joinRequests = useQuery({
    queryKey: linkRequestSummaryQueryKey,
    queryFn: getLinkRequestSummary,
    enabled: countsRequests,
  });
  const waitingByClass = new Map<string, number>(
    countsRequests && joinRequests.data && !joinRequests.isError
      ? joinRequests.data.classes.map(c => [c.classId, c.count] as [string, number])
      : [],
  );

  /** The subject chip the teacher chose; null = all. A subject no class has any more reads as all. */
  const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
  const filterIds = subjectFilterIds(classes, lang);
  const activeFilter = subjectFilter && filterIds.includes(subjectFilter) ? subjectFilter : null;
  const visibleClasses = filterBySubject(classes, activeFilter);
  /** Counted over the whole roster, so a filter or a new class never recolours another. */
  const looks = classCardLooks(classes);

  const onDelete = async (group: ClassGroup) => {
    // The same digits as the card, so one class reads one way.
    const name = displayDigits(lang === 'ar' && group.nameAr ? group.nameAr : group.name, lang);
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
  const rowDir = isRTL ? ('row-reverse' as const) : ('row' as const);

  /** The oversized title, the count line, and the subject chips. The ground is the page's: only the cards are colour. */
  const titleBlock = (
    <View style={styles.titleBlock}>
      <View style={[styles.titleRow, { flexDirection: rowDir }]}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground, textAlign: align }]}>
            {t('myClasses')}
          </Text>
          {!loading && classes.length > 0 ? (
            <Text style={[styles.count, { color: colors.mutedForeground, textAlign: align }]}>
              {classesCountLine(classes, lang)}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={() => setShowNew(true)}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={t('newClass')}
          style={[styles.addBtn, { backgroundColor: colors.foreground }]}
        >
          <Ionicons name="add" size={ICON.xl} color={colors.background} />
        </Pressable>
      </View>
      {!loading && filterIds.length > 0 ? (
        // One choice at a time: a tablist, which web screen readers announce as «selected» (they ignore aria-selected on a button).
        <View accessibilityRole="tablist" style={[styles.filters, { flexDirection: rowDir }]}>
          {[null, ...filterIds].map(id => {
            const active = id === activeFilter;
            const label = id === null ? t('allFilter') : subjectLabel(id, lang);
            return (
              <Pressable
                key={id ?? 'all'}
                onPress={() => setSubjectFilter(id)}
                accessibilityRole="tab"
                accessibilityLabel={label}
                aria-selected={active}
                style={[
                  styles.filterChip,
                  active
                    ? { backgroundColor: colors.foreground, borderColor: colors.foreground }
                    : { borderColor: colors.controlBorder },
                ]}
              >
                <Text
                  style={{
                    color: active ? colors.background : colors.foreground,
                    fontFamily: active ? 'ReadexPro_700Bold' : 'ReadexPro_500Medium',
                    fontSize: TYPE.label,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* A stack screen keeps its back arrow fixed above the list; the tab has none (the bar is the way out). */}
      {embedded ? null : (
        <View style={[styles.navRow, { paddingTop: insets.top + 12, flexDirection: isRTL ? 'row-reverse' : 'row' }, centered]}>
          <BackButton color={colors.foreground} />
        </View>
      )}

      {loading ? (
        <View style={[{ paddingTop: embedded ? 12 : 0, paddingHorizontal: 20 }, centered]}>
          {titleBlock}
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        </View>
      ) : (
        <FlatList
          key={numColumns}
          data={visibleClasses}
          keyExtractor={c => c.id}
          numColumns={numColumns}
          columnWrapperStyle={numColumns > 1 ? { gap: 12 } : undefined}
          ItemSeparatorComponent={RowGap}
          contentContainerStyle={[
            { paddingHorizontal: 20, paddingTop: embedded ? 12 : 0, paddingBottom: (embedded ? bottomInset : insets.bottom) + 24 },
            centered,
          ]}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <>
              {titleBlock}
              {embedded ? <EvaluationsShortcut /> : null}
              {displayError ? (
                <LoadError message={displayError} onRetry={() => { setError(''); void refetch(); }} />
              ) : null}
            </>
          }
          ListFooterComponent={
            // The «+» in the title row stays; this is the same action where the list ends. The empty state carries its own button, so two do not stack.
            classes.length > 0 ? (
              <PressableScale
                onPress={() => setShowNew(true)}
                accessibilityLabel={t('newClass')}
                style={[styles.addRow, { borderColor: colors.controlBorder, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
              >
                <Ionicons name="add" size={ICON.xl} color={colors.foreground} />
                <Text style={[styles.addRowText, { color: colors.foreground }]}>{t('newClass')}</Text>
              </PressableScale>
            ) : null
          }
          ListEmptyComponent={
            displayError ? null : (
              <EmptyState icon="people-outline" title={t('noClassesYet')} body={t('noClassesDesc')} action={{ label: t('newClass'), onPress: () => setShowNew(true) }} />
            )
          }
          renderItem={({ item }) => (
            <ClassCard
              group={item}
              look={looks.get(item.id) ?? CLASS_CARDS[0]!}
              waiting={waitingByClass.get(item.id) ?? 0}
              deleting={deletingId === item.id}
              onOpen={() => router.push({ pathname: '/classes/[id]', params: { id: item.id } })}
              onDelete={() => { void onDelete(item); }}
              style={numColumns > 1 ? { flex: 1 } : undefined}
            />
          )}
        />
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
                  // `hero` is the solid band colour that carries white text in both schemes.
                  { backgroundColor: colors.hero, opacity: !newName.trim() || creating ? 0.5 : 1 },
                ]}
              >
                {creating ? (
                  <ActivityIndicator color={CARD_TEXT} size="small" />
                ) : (
                  <Text style={{ color: CARD_TEXT, fontFamily: 'ReadexPro_600SemiBold' }}>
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

/** The space between two rows of cards (a FlatList's `gap` would separate its header and footer, not its cells). */
function RowGap() {
  return <View style={{ height: 12 }} />;
}

/**
 * One class as a deep colour-block (bold direction, slice B): the section name at 52, the
 * «subject · students» line, and a chip for each thing the app already knows is waiting
 * on it (join requests today). The fill is the same in light and dark mode; white on it
 * is measured in `classCards.test.ts`. No shadow and no `overflow: hidden`, so a press
 * scale never clips. No progress bar: the roster holds no per-class progress figure.
 */
function ClassCard({ group, look, waiting, deleting, onOpen, onDelete, style }: {
  group: ClassGroup;
  look: ClassCardLook;
  waiting: number;
  deleting: boolean;
  onOpen: () => void;
  onDelete: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { t, isRTL, lang } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  // Display only: the name is stored as typed, so «10 أ» reads «١٠ أ» in Arabic.
  const name = displayDigits(lang === 'ar' && group.nameAr ? group.nameAr : group.name, lang);
  // The card's own width (a desktop cell is far narrower than a phone), less its padding and the trash button.
  const [cardWidth, setCardWidth] = useState(0);
  const size = classNameSize(name, cardWidth > 0 ? cardWidth - 40 - 44 : undefined);
  // Storing the subject is only worth anything if it shows: two classes of the same
  // grade differ by this line. Classes made before the picker existed have no subject
  // and keep the bare student count.
  const meta = displayDigits(
    [classSubjectsLabel(classSubjectIds(group), lang, n => t('subjects_count', n)), countStudents(group.studentCount, lang)]
      .filter(Boolean)
      .join(' · '),
    lang,
  );
  const chip = joinRequestsChip(waiting, lang);
  return (
    <PressableScale
      onPress={onOpen}
      onLayout={e => setCardWidth(Math.round(e.nativeEvent.layout.width))}
      // A link, not a button: the card holds the delete button, and web does not allow a button inside a button.
      accessibilityRole="link"
      accessibilityLabel={[name, meta, chip].filter(Boolean).join('. ')}
      // VoiceOver cannot reach the trash button inside this accessible card, so delete is also a custom action (the rotor's Actions).
      accessibilityActions={[{ name: 'delete', label: t('deleteClass') }]}
      onAccessibilityAction={e => { if (e.nativeEvent.actionName === 'delete' && !deleting) onDelete(); }}
      // LanguageContext pins I18nManager to LTR, so a plain 'row' never mirrors (web or native): rows are flipped by hand.
      style={[styles.card, { backgroundColor: look.fill }, style]}
    >
      <View style={[styles.cardTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Text
          numberOfLines={2}
          style={[styles.cardName, { fontSize: size, lineHeight: classNameLine(size), textAlign: align }]}
        >
          {name}
        </Text>
        {/* Deleting a class was reachable from nowhere: archiveClass existed in
            services/roster.ts since the roster shipped and no screen called it, so a
            class made by mistake stayed on this list forever. Here rather than inside the
            class screen — this is where you look at a class you no longer want. */}
        <Pressable
          onPress={onDelete}
          disabled={deleting}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={t('deleteClass')}
          style={styles.cardTrash}
        >
          {deleting ? (
            <ActivityIndicator size="small" color={CARD_TEXT} />
          ) : (
            <Ionicons name="trash-outline" size={ICON.lg} color={CARD_TEXT} />
          )}
        </Pressable>
      </View>
      {meta ? <Text style={[styles.cardMeta, { color: look.sub, textAlign: align }]}>{meta}</Text> : null}
      {chip ? (
        <View style={[styles.chips, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={[styles.chip, { backgroundColor: look.chip, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="person-add-outline" size={ICON.md} color={look.chipText} />
            <Text style={[styles.chipText, { color: look.chipText }]}>{chip}</Text>
          </View>
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  navRow: { paddingHorizontal: 20, paddingBottom: 4, alignItems: 'center' },
  titleBlock: { paddingTop: 8, paddingBottom: 16, paddingHorizontal: 4, gap: 16 },
  titleRow: { alignItems: 'center', gap: 12 },
  // 44 (TYPE.screenTitle) as the spec says; the spec's 1.1 line height is not used: typeFloor.test.ts wants 1.25 and the marks over «شُعَبي» need the room.
  title: { fontSize: TYPE.screenTitle, lineHeight: 55, fontFamily: 'ReadexPro_700Bold' },
  count: { fontSize: TYPE.body, marginTop: 6, fontFamily: 'Almarai_400Regular' },
  addBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  filters: { gap: 8, flexWrap: 'wrap' },
  filterChip: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { paddingVertical: 64, alignItems: 'center', justifyContent: 'center' },
  shortcut: { alignItems: 'center', gap: SPACE.md, padding: SPACE.lg, marginBottom: 12 },
  card: { padding: 20, borderRadius: 28, minHeight: 44 },
  cardTop: { alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  cardName: { flex: 1, color: CARD_TEXT, fontFamily: 'ReadexPro_700Bold' },
  cardTrash: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: -6, marginHorizontal: -8 },
  cardMeta: { fontSize: TYPE.body, lineHeight: 24, marginTop: 8, fontFamily: 'Almarai_400Regular' },
  chips: { gap: 8, flexWrap: 'wrap', marginTop: 16 },
  chip: { alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  chipText: { fontSize: TYPE.caption, fontFamily: 'ReadexPro_500Medium' },
  addRow: {
    minHeight: 64,
    marginTop: 12,
    borderRadius: 28,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  addRowText: { fontSize: TYPE.bodyLg, fontFamily: 'ReadexPro_600SemiBold' },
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
