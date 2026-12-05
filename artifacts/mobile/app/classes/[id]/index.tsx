/**
 * Class detail — who is in this class, and what was made for it.
 *
 * Five tabs over one class. The roster (الطلبة) is the register; materials
 * (الموارد) is what the teacher attached from their workspace; exams
 * (الامتحانات) is what they set and are marking; homework (الواجبات) is what
 * they asked the class to do at home, and who has ticked it; the skills grid
 * (التقويم الشامل, `SkillsTab`) is where they rate the five skills per
 * semester. Together they turn
 * a class from an address book into "what did I give صف أ, and how did they do".
 *
 * The exams tab exists because marking was only reachable through the tools
 * catalog — a teacher standing on their own class, looking at their own
 * students, had no path to "mark their paper" at all.
 *
 * Attaching happens here rather than at generation time on purpose: a material
 * is usually written before there is a class to hang it on, and putting a class
 * picker into every generator would mean editing seven tool screens to answer a
 * question that belongs to the class.
 *
 * The add-students flow takes a pasted block rather than one input per name.
 * A teacher's register already exists in a WhatsApp message or a spreadsheet
 * column, and thirty separate inputs is the difference between using this and
 * abandoning it halfway.
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import {
  RosterError,
  addClassResource,
  addStudents,
  generateJoinCode,
  getClass,
  getClassMastery,
  getSupportGroups,
  listClassParentContacts,
  listClassResources,
  parseStudentNames,
  removeClassResource,
  removeStudentFromClass,
  updateClass,
  updateStudent,
  type ClassGroup,
  type ClassMastery,
  type ClassParentContact,
  type RosterStudent,
  type StudentChanges,
} from '@/services/roster';
import { startThread } from '@/services/messaging';
import { chatTarget } from '@/services/rosterLinks';
import { SUBJECTS, getPickerGrades, getPickerSubjects } from '@/services/curriculumData';
import { narrowSubjectsForGrade } from '@/services/teacherCatalogFilter';
import { classSubjectIds, filterBySubject, inOptionOrder, subjectIdFromName, subjectLabel, toggleId } from '@/services/classSubjects';
import { useAuth } from '@/context/AuthContext';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { copyToClipboard, shareAsText } from '@/services/share';
import { Toast } from '@/components/ui/Toast';
import { getItems, updateItem, type SavedMaterial } from '@/services/workspace';
import { EvaluationError, listEvaluations, setEvaluationClass, type Evaluation } from '@/services/evaluations';
import {
  MATERIAL_COLOR,
  MATERIAL_ICON,
  MATERIAL_LABEL_KEY,
} from '@/constants/materialKind';
import { countMaterials, countStudents } from '@/services/i18n';
import { confirm } from '@/services/confirm';
import { useStudentAccountsEnabled } from '@/services/features';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { ICON } from '@/constants/icons';
import { ClassResourceRow } from '@/components/classes/ClassResourceRow';
import { LibraryPickerSheet } from '@/components/classes/LibraryPickerSheet';
import { LabPickerSheet } from '@/components/classes/LabPickerSheet';
import { SupportGroupsSection } from '@/components/classes/SupportGroupsSection';
import { HomeworkTab } from '@/components/classes/HomeworkTab';
import { SkillsTab } from '@/components/classes/SkillsTab';
import { MathPracticeSheet } from '@/components/classes/MathPracticeSheet';
import { EditStudentSheet } from '@/components/classes/EditStudentSheet';
import { ClaimedByLine } from '@/components/classes/ClaimedByLine';
import { LinkRequestsBanner } from '@/components/classes/LinkRequestsBanner';
import { SPACE } from '@/constants/theme';
import type { SupportGroup } from '@/services/supportGroups';
import {
  addBodyFor,
  addLabBodyFor,
  addedKeys,
  labItemsForClass,
  mergeClassShelf,
  withAddedResource,
  type ClassResource,
} from '@/services/classResources';
import { openResource } from '@/services/openResource';
import { trackEvent } from '@/services/analytics';
import type { ResourceItem } from '@/services/resourceCatalog';
import { classToolParams } from '@/services/classToolParams';
import { summarizeClassContacts, type ClassContactSummary } from '@/services/parentMessage';
import { palette } from '@/constants/colors';
import { CLASSES_QUERY_KEY, classQueryKey as CLASS_QUERY_KEY } from '@/services/rosterQueryKeys';
import { AR_LATIN } from '@/services/dateLabels';
import { Button } from '@/components/ui/Button';
import { BackButton } from '@/components/ui/BackButton';
import { EmptyState } from '@/components/ui/EmptyState';

const ACCENT = palette.primary;
/** Solid fills carry white text: `hero` stays deep enough for that in dark mode. */
const ACCENT_FILL = palette.hero;
/** Centred column on desktop web; full-bleed on phones. */
const CENTERED = { width: '100%' as const, maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' as const };

type Tab = 'students' | 'materials' | 'exams' | 'homework' | 'skills';

type ClassQueryData = { group: ClassGroup; students: RosterStudent[] };

/**
 * This screen is stack-pushed per class, so every visit used to be a fresh
 * mount that re-earned the roster over the network before painting anything
 * — see classes/index.tsx, which this mirrors. A minute of cache means
 * flipping between two classes' rosters repaints instantly from the last
 * fetch instead of blanking to a spinner again.
 */
const CLASS_STALE_MS = 60_000;

export default function ClassDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  // v1 is teacher-only: minting a link code answers 403
  // `student_accounts_disabled` server-side, so the key icon below would be
  // a door onto an error. Asked of the server, not a build-time constant —
  // see services/features.ts.
  const studentAccounts = useStudentAccountsEnabled();
  const { id, tab: tabParam } = useLocalSearchParams<{ id: string; tab?: string }>();
  const queryClient = useQueryClient();

  // `?tab=homework` is how the class chat's homework line opens the right tab;
  // `?tab=skills` opens «التقويم الشامل». Anything else opens the students tab.
  const [tab, setTab] = useState<Tab>(tabParam === 'homework' || tabParam === 'skills' ? tabParam : 'students');
  const [materials, setMaterials] = useState<SavedMaterial[]>([]);
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [namesText, setNamesText] = useState('');
  const [saving, setSaving] = useState(false);
  const [exams, setExams] = useState<Evaluation[]>([]);
  const [showAttachExam, setShowAttachExam] = useState(false);
  const [attachableExams, setAttachableExams] = useState<Evaluation[]>([]);
  const [examCount, setExamCount] = useState(0);
  const [attachingExamId, setAttachingExamId] = useState<string | null>(null);
  const [showAttach, setShowAttach] = useState(false);
  const [attachable, setAttachable] = useState<SavedMaterial[]>([]);
  const [attachingId, setAttachingId] = useState<string | null>(null);
  const [resources, setResources] = useState<ClassResource[]>([]);
  const [showLibrary, setShowLibrary] = useState(false);
  const [showLab, setShowLab] = useState(false);
  const [addingLabId, setAddingLabId] = useState<string | null>(null);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [pickerError, setPickerError] = useState('');
  const [savedCount, setSavedCount] = useState(0);
  const [mastery, setMastery] = useState<ClassMastery | null>(null);
  const [supportGroups, setSupportGroups] = useState<SupportGroup[] | null>(null);
  /** Null until loaded, or when the log can't be read — the card then hides. */
  const [parentContacts, setParentContacts] = useState<ClassParentContact[] | null>(null);
  const [editStudent, setEditStudent] = useState<RosterStudent | null>(null);
  const [savingStudent, setSavingStudent] = useState(false);
  const [showJoinCode, setShowJoinCode] = useState(false);
  const [showPractice, setShowPractice] = useState(false);
  const [mintingCode, setMintingCode] = useState(false);
  const [toast, setToast] = useState('');
  const [showEdit, setShowEdit] = useState(false);
  const [editName, setEditName] = useState('');
  const [editGradeId, setEditGradeId] = useState('grade-10');
  const [editSubjectIds, setEditSubjectIds] = useState<string[]>([]);
  /**
   * Which of the class's subjects the materials and exams tabs show, '' for
   * all. One roster can take several subjects (a class teacher's section), and
   * its arabic worksheets and maths quizzes in one undifferentiated list was
   * the cost of not duplicating the roster.
   */
  const [subjectFocus, setSubjectFocus] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const {
    data,
    isLoading: loading,
    isError: loadFailed,
    error: loadErrorRaw,
    refetch,
  } = useQuery({
    queryKey: CLASS_QUERY_KEY(id),
    queryFn: () => getClass(id),
    enabled: !!id,
    staleTime: CLASS_STALE_MS,
  });
  const group = data?.group ?? null;
  const students = data?.students ?? [];
  const subjectIds = classSubjectIds(group);
  // A focus left over from before an edit removed that subject would filter
  // to nothing, with no pill on screen to say why.
  const focus = subjectIds.includes(subjectFocus) ? subjectFocus : '';
  const labGroup = { gradeId: group?.gradeId ?? '', subjectIds: focus ? [focus] : subjectIds };
  const hasLabItems = labItemsForClass(labGroup.gradeId, labGroup.subjectIds).length > 0;
  const shownMaterials = filterBySubject(materials, focus, m => subjectIdFromName(m.subject));
  const shownExams = filterBySubject(exams, focus, e => e.subjectId);

  // The teacher's own grades (/setup-subjects), plus whatever grade this
  // class already has so editing never hides its current value.
  const teacherScope = useTeacherScope();
  const pickerGrades = getPickerGrades().filter(g => teacherScope.isGradeShown(g.id) || g.id === group?.gradeId);

  /**
   * Subject choices for the edit sheet: what this teacher teaches to the
   * chosen grade (same narrowing as class creation), plus the class's current
   * subjects so editing never hides one. A class made before subjects were
   * stored has none — this is how it gets one, which the teaching-plan
   * schedule needs to list any lessons.
   */
  const { user } = useAuth();
  const pickerSubjects = (() => {
    const narrowed = narrowSubjectsForGrade(
      getPickerSubjects(editGradeId), editGradeId, user?.teachingAssignments, user?.subjectIds,
    );
    const extra = SUBJECTS.filter(x => subjectIds.includes(x.id) && !narrowed.some(n => n.id === x.id));
    return [...narrowed, ...extra];
  })();

  /** Server errors arrive in English; this screen is Arabic-first. */
  const describe = useCallback(
    (err: unknown): string => {
      if (err instanceof RosterError) {
        if (err.isStorageUnavailable) return t('rosterStorageUnavailable');
        if (err.code === 'student_name_taken') return t('studentNameTaken');
        if (err.code === 'student_name_ar_invalid') return t('studentNameArInvalid');
        if (err.code === 'student_name_ar_too_long') return t('studentNameArTooLong');
        if (err.status === 0 || err.status >= 500) return t('rosterLoadFailed');
        return err.message;
      }
      return t('rosterNeedsConnection');
    },
    [t],
  );
  const loadError = loadFailed ? describe(loadErrorRaw) : '';

  /**
   * Everything on this screen that is not the roster itself. Never throws:
   * it runs from `useFocusEffect` as a fire-and-forget, where a rejection is
   * an unhandled promise and nothing on screen, and from `onAdd` inside the
   * try block, where a failed *exams* fetch used to be reported as a failed
   * *add* — after the students had in fact been saved — and swallowed the
   * skipped-names message in the process.
   */
  const load = useCallback(async () => {
    if (!id) return;
    setError('');
    // Materials are a separate store with its own offline fallback, so a
    // roster failure must not blank the materials tab and vice versa.
    setMaterials(await getItems({ classId: id }));
    // The shelf's second source. Library items are an extra on this screen, not
    // a reason to fail it: the server's own list already reads a missing table
    // as an empty shelf, so a failure here is not worth a banner (which would
    // also sit on the Students tab, in the server's English). Keep whatever was
    // showing — an empty shelf on first load — and never blank the materials.
    try {
      setResources(await listClassResources(id));
    } catch {
      // Deliberately silent; see above.
    }
    // The exams list has no fallback and throws on any non-2xx. Say so in the
    // banner and keep whatever was shown before rather than blanking the tab.
    try {
      setExams(await listEvaluations({ classId: id }));
    } catch (err) {
      setError(describe(err));
    }
    // Term mastery is a nice-to-have on this screen, not a reason to fail it.
    // A class with no marked attempts yet answers with empty objectives, which
    // the section renders as "nothing yet" rather than as an error.
    setMastery(await getClassMastery(id).catch(() => null));
    setSupportGroups(await getSupportGroups(id).catch(() => null));
    // Same rule: the contact card is advice, never a reason to fail the roster.
    setParentContacts(await listClassParentContacts(id).catch(() => null));
  }, [id, describe]);

  const contactSummary = useMemo(
    () => (parentContacts ? summarizeClassContacts(students, parentContacts, new Date()) : null),
    [students, parentContacts],
  );

  const shelf = useMemo(() => mergeClassShelf(shownMaterials, resources), [shownMaterials, resources]);
  const shelfKeys = useMemo(() => addedKeys(resources), [resources]);

  // Who has actually claimed their roster row, split out once here rather than
  // filtered inline in JSX twice (the count line and the chip row both need it).
  const unjoinedStudents = useMemo(() => students.filter(s => !s.linked), [students]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Parsed live so the teacher sees the count before committing — pasting a
  // messy list and getting a surprising number is how duplicate rows happen.
  const parsedNames = useMemo(() => parseStudentNames(namesText), [namesText]);

  const onAdd = async () => {
    if (parsedNames.length === 0 || saving || !id) return;
    setSaving(true);
    setError('');
    try {
      const result = await addStudents(
        id,
        parsedNames.map(displayName => ({ displayName })),
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowAdd(false);
      setNamesText('');
      // addStudents only returns counts, not the created rows, so there is no
      // local shape to write into the cache — refetch the roster instead.
      await Promise.all([load(), refetch()]);
      // The class list shows a student count and caches for a minute; without
      // this, going back showed the old number until the cache aged out.
      void queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
      // Say so when names were skipped. A teacher who pastes 30 and gets 27
      // needs to know the 3 were already on the roster, not lost.
      // Information, not a failure, so not the red banner.
      if (result.skipped.length > 0) {
        setToast(t('skippedExisting', result.skipped.join('، ')));
      } else if (result.added === 0) {
        setToast(t('noNewStudents'));
      }
    } catch (err) {
      setError(describe(err));
    } finally {
      setSaving(false);
    }
  };

  /**
   * Minting overwrites any live code, so a teacher who already handed one out
   * is asked first — the people still holding the old one are exactly the ones
   * who have not joined yet, which is the group this code exists for.
   */
  const onMintJoinCode = async () => {
    if (!id || mintingCode) return;
    if (group?.joinCode) {
      const ok = await confirm({
        title: t('joinCodeRegenerate'),
        message: t('joinCodeRegenerateConfirm'),
        confirmLabel: t('joinCodeRegenerate'),
        cancelLabel: t('cancel'),
        destructive: true,
      });
      if (!ok) return;
    }
    setMintingCode(true);
    setError('');
    try {
      const minted = await generateJoinCode(id);
      queryClient.setQueryData<ClassQueryData>(CLASS_QUERY_KEY(id), prev =>
        prev
          ? { ...prev, group: { ...prev.group, joinCode: minted.joinCode, joinCodeExpiresAt: minted.joinCodeExpiresAt } }
          : prev,
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setError(describe(err));
      setShowJoinCode(false);
    } finally {
      setMintingCode(false);
    }
  };

  const onOpenEdit = () => {
    if (!group) return;
    setEditName(group.name);
    setEditGradeId(group.gradeId || 'grade-10');
    setEditSubjectIds(classSubjectIds(group));
    setError('');
    setShowEdit(true);
  };

  const onSaveEdit = async () => {
    const name = editName.trim();
    if (!id || !name || savingEdit) return;
    setSavingEdit(true);
    setError('');
    try {
      const updated = await updateClass(id, {
        name,
        gradeId: editGradeId,
        // Only what is still offered for the (possibly changed) grade; the
        // first, in picker order, becomes the primary subject. A single
        // option has no visible row, so it is submitted as class creation
        // submits it — otherwise a grade change could clear the subject with
        // nothing on screen to say so.
        subjectIds: pickerSubjects.length === 1
          ? [pickerSubjects[0]!.id]
          : inOptionOrder(pickerSubjects, editSubjectIds.filter(x => pickerSubjects.some(o => o.id === x))),
      });
      queryClient.setQueryData<ClassQueryData>(CLASS_QUERY_KEY(id), prev =>
        prev ? { ...prev, group: { ...prev.group, ...updated } } : prev,
      );
      setShowEdit(false);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setError(describe(err));
    } finally {
      setSavingEdit(false);
    }
  };

  // Select several and remove them in one go: clearing last year's names
  // used to be one × and one confirm per student.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggleSelected = (studentId: string) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  const stopSelecting = () => { setSelecting(false); setSelected(new Set()); };
  const [removingMany, setRemovingMany] = useState(false);
  const onRemoveSelected = async () => {
    if (!id || selected.size === 0 || removingMany) return;
    const ok = await confirm({
      title: t('rosterRemoveSelectedConfirmTitle'),
      message: t('rosterRemoveSelectedConfirmBody'),
      confirmLabel: `${t('remove')} (${selected.size})`,
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok) return;
    setRemovingMany(true);
    setError('');
    // One at a time, through the same call as the single ×: a half-finished
    // batch leaves exactly the students that failed, still selected.
    const removed = new Set<string>();
    for (const studentId of selected) {
      try {
        await removeStudentFromClass(id, studentId);
        removed.add(studentId);
      } catch {
        /* reported once below */
      }
    }
    queryClient.setQueryData<ClassQueryData>(CLASS_QUERY_KEY(id), prev =>
      prev ? { ...prev, students: prev.students.filter(s => !removed.has(s.id)) } : prev,
    );
    void queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
    setRemovingMany(false);
    if (removed.size < selected.size) {
      setSelected(new Set([...selected].filter(x => !removed.has(x))));
      setError(t('rosterRemovePartial'));
    } else {
      stopSelecting();
    }
  };

  const onRemove = async (student: RosterStudent) => {
    if (!id) return;
    const ok = await confirm({
      title: t('removeStudent'),
      message: t('removeStudentConfirm', student.displayName),
      confirmLabel: t('remove'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await removeStudentFromClass(id, student.id);
      queryClient.setQueryData<ClassQueryData>(CLASS_QUERY_KEY(id), prev =>
        prev ? { ...prev, students: prev.students.filter(s => s.id !== student.id) } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: CLASSES_QUERY_KEY });
    } catch (err) {
      setError(describe(err));
    }
  };

  /**
   * «رسالة» on a joined student's row: straight into a chat with their family.
   * Several linked accounts go to the inbox's own picker instead, because a
   * message to the wrong family cannot be unsent (see `chatTarget`).
   */
  const [chatBusyId, setChatBusyId] = useState<string | null>(null);
  const openChat = async (student: RosterStudent) => {
    const target = chatTarget(student.links);
    if (!target || chatBusyId) return;
    if (target.kind === 'choose') {
      router.push('/(tabs)/notifications');
      return;
    }
    setChatBusyId(student.id);
    try {
      const thread = await startThread(target.userId);
      router.push(`/messaging/${thread.id}`);
    } catch (err) {
      setError(describe(err));
    } finally {
      setChatBusyId(null);
    }
  };

  const openEdit = (student: RosterStudent) => {
    setError('');
    setEditStudent(student);
  };

  const closeEdit = () => {
    setEditStudent(null);
    setError('');
  };

  const onSaveStudent = async (changes: StudentChanges) => {
    if (!editStudent || savingStudent) return;
    if (Object.keys(changes).length === 0) {
      closeEdit();
      return;
    }
    setSavingStudent(true);
    setError('');
    try {
      const updated = await updateStudent(editStudent.id, changes);
      // Take the server's row rather than the draft: it trimmed the values, and
      // showing something the database does not hold is how an edit that looks
      // saved turns out not to be. The server's PATCH row carries no `links`,
      // so keep the ones the list already has.
      queryClient.setQueryData<ClassQueryData>(CLASS_QUERY_KEY(id), prev =>
        prev
          ? {
              ...prev,
              students: prev.students.map(s =>
                s.id === updated.id ? { ...s, ...updated, links: s.links, linked: s.linked } : s,
              ),
            }
          : prev,
      );
      // A rename also renames linked code-only accounts on the server and can
      // move the row in the alphabetical list, so refetch the links too.
      if (changes.displayName !== undefined) {
        void queryClient.invalidateQueries({ queryKey: CLASS_QUERY_KEY(id) });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setEditStudent(null);
    } catch (err) {
      setError(describe(err));
    } finally {
      setSavingStudent(false);
    }
  };

  /**
   * Only materials that are in no class are offered. A material belongs to one
   * class, so showing an attached one would present a silent move as an add.
   */
  const openAttach = async () => {
    setShowAttach(true);
    const all = await getItems({});
    // Kept so the empty state can tell the two cases apart. They read
    // identically as a blank list and mean opposite things: "you have not made
    // anything yet" needs a way to go make something, "they are all in other
    // classes" does not.
    setSavedCount(all.length);
    setAttachable(all.filter(m => !m.classGroupId));
  };

  const onAttach = async (material: SavedMaterial) => {
    if (!id || attachingId) return;
    setAttachingId(material.id);
    try {
      // Say so when it did not stick, rather than closing the sheet on a
      // success buzz and letting the reload quietly show the same list.
      if (!(await updateItem(material.id, { classGroupId: id }))) {
        setError(t('saveToClassFailed'));
        return;
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowAttach(false);
      await load();
    } finally {
      setAttachingId(null);
    }
  };

  /**
   * Only exams in no class are offered, asked of the server rather than
   * filtered here — same reason as materials: an exam belongs to one class, so
   * offering an attached one would present a silent move as an add.
   */
  const openAttachExam = async () => {
    setShowAttachExam(true);
    const [all, free] = await Promise.all([
      listEvaluations({}),
      listEvaluations({ classId: 'none' }),
    ]);
    // Kept apart so the empty state can tell "you have not made an exam yet"
    // from "they are all in other classes" — identical blank lists, opposite
    // meanings, and only one of them needs a way out.
    setExamCount(all.length);
    setAttachableExams(free);
  };

  const onAttachExam = async (exam: Evaluation) => {
    if (!id || attachingExamId) return;
    setAttachingExamId(exam.id);
    try {
      await setEvaluationClass(exam.id, id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowAttachExam(false);
      await load();
    } catch (err) {
      setError(t(err instanceof EvaluationError && err.code === 'audience_class_locked' ? 'supportGroupClassLocked' : 'saveToClassFailed'));
    } finally {
      setAttachingExamId(null);
    }
  };

  const onDetachExam = async (exam: Evaluation) => {
    const title = (lang === 'ar' ? exam.titleAr : exam.title) || t('newEvaluation');
    const ok = await confirm({
      title: t('detachExam'),
      message: t('detachMaterialConfirm', title),
      confirmLabel: t('remove'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await setEvaluationClass(exam.id, null);
      await load();
    } catch (err) {
      setError(t(err instanceof EvaluationError && err.code === 'audience_class_locked' ? 'supportGroupClassLocked' : 'saveToClassFailed'));
    }
  };

  const onDetach = async (material: SavedMaterial) => {
    const ok = await confirm({
      title: t('detachMaterial'),
      message: t('detachMaterialConfirm', material.title),
      confirmLabel: t('remove'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok) return;
    // Only drop it from the list once the detach actually persisted. Removing
    // it optimistically made a failed detach look done until the next load put
    // the material straight back.
    if (!(await updateItem(material.id, { classGroupId: null }))) {
      setError(t('saveToClassFailed'));
      return;
    }
    setMaterials(prev => prev.filter(m => m.id !== material.id));
  };

  const onAddResource = async (item: ResourceItem) => {
    if (!id || addingKey) return;
    setAddingKey(item.key);
    setPickerError('');
    let added: ClassResource | null;
    try {
      added = await addClassResource(id, addBodyFor(item, lang));
    } catch {
      // Shown inside the picker: a toast on this screen would sit behind its Modal.
      setPickerError(t('classResourceFailed'));
      setAddingKey(null);
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // `null` is the 409 "already there": nothing was created, so nothing to count.
    if (added) trackEvent('class_resource_added', { source: item.source, mediaKind: item.kind });
    // Re-read rather than splice: the server owns the snapshot.
    try {
      setResources(await listClassResources(id));
    } catch {
      // The add landed, so this is not an error. If the re-read failed, put the
      // row the server handed back on the shelf rather than leave the teacher
      // looking at a shelf that seems to have ignored the tap.
      if (added) setResources(prev => withAddedResource(prev, added));
    }
    setAddingKey(null);
  };

  const onAddLabItem = async (itemId: string) => {
    if (!id || addingLabId) return;
    setAddingLabId(itemId);
    setPickerError('');
    let added: ClassResource | null;
    try {
      added = await addClassResource(id, addLabBodyFor(itemId));
    } catch {
      // Shown inside the sheet: a toast on this screen would sit behind its Modal.
      setPickerError(t('classResourceFailed'));
      setAddingLabId(null);
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // `null` is the 409 "already there": nothing was created, so nothing to count.
    if (added) trackEvent('class_resource_added', { source: 'lab', mediaKind: 'lab' });
    try {
      setResources(await listClassResources(id));
    } catch {
      if (added) setResources(prev => withAddedResource(prev, added));
    }
    setAddingLabId(null);
  };

  const onRemoveResource = async (resource: ClassResource) => {
    if (!id) return;
    try {
      await removeClassResource(id, resource.id);
      // Only drop it once the delete persisted, as onDetach does.
      setResources(prev => prev.filter(r => r.id !== resource.id));
    } catch {
      setToast(t('classResourceFailed'));
    }
  };

  const onOpenResource = (resource: ClassResource) => openResource(resource, { teacher: true, isAr: lang === 'ar' });

  const align = isRTL ? 'right' : 'left';
  const title = group ? (lang === 'ar' && group.nameAr ? group.nameAr : group.name) : '';

  // An action error (add/remove/edit) takes priority over a stale load error —
  // it's the more recent thing the teacher is looking at.
  const displayError = error || loadError;

  const errorBanner = displayError ? (
    <View style={[styles.errorBox, { borderColor: colors.destructive }]}>
      <Ionicons name="alert-circle" size={20} color={colors.destructive} />
      <Text
        style={{
          color: colors.destructive,
          fontFamily: 'Almarai_400Regular',
          flex: 1,
          textAlign: align,
        }}
      >
        {displayError}
      </Text>
    </View>
  ) : null;

  // The same error inside a modal: the banner sits behind the backdrop, so a
  // failed add or note save used to look like a button that did nothing.
  const modalError = error ? (
    <Text style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', fontSize: 15, lineHeight: 23, textAlign: align }}>
      {error}
    </Text>
  ) : null;

  const empty = (
    icon: keyof typeof Ionicons.glyphMap,
    titleKey: 'noStudentsYet' | 'noMaterialsYet' | 'noExamsYet',
    descKey: 'noStudentsDesc' | 'noMaterialsDesc' | 'noExamsDesc',
    action?: { label: string; onPress: () => void },
  ) => (
    <EmptyState icon={icon} title={t(titleKey)} body={t(descKey)} action={action} />
  );

  /**
   * «الكل» plus one pill per subject, over the materials and exams lists.
   * Absent for a one-subject class — there is nothing to narrow.
   */
  const subjectFilter = subjectIds.length > 1 ? (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
      {['', ...subjectIds].map(sid => {
        const active = focus === sid;
        return (
          <Pressable
            key={sid || 'all'}
            onPress={() => setSubjectFocus(sid)}
            accessibilityRole="button"
            aria-selected={active}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 16,
              borderWidth: 1.5,
              borderColor: active ? ACCENT : colors.border,
              backgroundColor: active ? ACCENT + '16' : colors.card,
            }}
          >
            <Text style={{ color: active ? ACCENT : colors.mutedForeground, fontFamily: active ? 'ReadexPro_600SemiBold' : 'Almarai_400Regular', fontSize: 13 }}>
              {sid ? subjectLabel(sid, lang) || sid : t('allSubjects')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  ) : null;

  /** The tab has items, just none in the focused subject — «لا موارد بعد» would be a lie. */
  const emptyForSubject = (
    <View style={styles.empty}>
      <Ionicons name="filter-outline" size={40} color={colors.mutedForeground} />
      <Text style={[styles.emptyText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: 'center' }]}>
        {t('nothingForSubject', subjectLabel(focus, lang))}
      </Text>
    </View>
  );

  const renderTab = (key: Tab, label: string, count: string) => {
    const active = tab === key;
    return (
      <Pressable
        key={key}
        onPress={() => setTab(key)}
        style={[
          styles.tab,
          {
            borderBottomColor: active ? '#fff' : 'transparent',
          },
        ]}
      >
        <Text
          style={[
            styles.tabLabel,
            {
              fontFamily: active ? 'ReadexPro_700Bold' : 'ReadexPro_500Medium',
              color: active ? '#fff' : 'rgba(255,255,255,0.7)',
            },
          ]}
        >
          {label}
        </Text>
        <Text style={[styles.tabCount, { fontFamily: 'Almarai_400Regular' }]}>{count}</Text>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.hero, { backgroundColor: ACCENT_FILL, paddingTop: insets.top + 12 }]}>
        <View
          style={{
            flexDirection: isRTL ? 'row-reverse' : 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <BackButton color="#fff" />
          {/* The name and grade set at creation and never editable again —
              a typo or a class that moved up a grade had no way back. Icon-
              only opposite the back arrow: unlike the chat pill below, its
              target needs no label — it edits the screen it sits on. */}
          <Pressable onPress={onOpenEdit} hitSlop={12} accessibilityLabel={t('editClass')}>
            <Ionicons name="create-outline" size={20} color="#fff" />
          </Pressable>
        </View>
        {/*
          The chat button sits on the title row, not opposite the back arrow.
          Alone in a space-between header it was stranded in the far corner
          with the class name on the line below, so nothing said which class it
          would open — and a bare speech bubble does not say who you would be
          talking to. Labelled, beside the name, it reads as one phrase.
          Deliberately not a tab: the tabs swap what this screen shows,
          this leaves the screen.
        */}
        <Text style={[styles.heroTitle, { fontFamily: 'ReadexPro_700Bold', textAlign: align }]} numberOfLines={1}>
          {title}
        </Text>
        {/*
          Two pills on their own row rather than trailing the class name. The
          chat pill used to sit beside the title; a second one next to it
          overflows a 375pt phone, and the pair reads better as a row of
          actions than as a title that happens to have buttons stuck to it.

          The join code is here, labelled, because it was the thing nobody
          could find: it lived behind an unlabelled icon on a single student's
          row, four navigations deep, and had to be repeated per child.
        */}
        <View style={[styles.heroActions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Pressable
            onPress={() => router.push(`/messaging/class/${id}`)}
            hitSlop={8}
            style={[styles.classChatPill, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons name="chatbubbles-outline" size={16} color="#fff" />
            <Text style={[styles.classChatPillText, { fontFamily: 'ReadexPro_500Medium' }]}>
              {t('messagingClassChat')}
            </Text>
          </Pressable>
          {/* Minting a class join code answers 403 `student_accounts_disabled`
              while v1 is teacher-only, and the modal behind this pill has no
              other purpose — so the pill goes rather than opening onto an
              error. Comes back on its own when STUDENT_ACCOUNTS is enabled. */}
          {studentAccounts ? (
            <Pressable
              onPress={() => setShowJoinCode(true)}
              hitSlop={8}
              style={[styles.classChatPill, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <Ionicons name="key-outline" size={16} color="#fff" />
              <Text style={[styles.classChatPillText, { fontFamily: 'ReadexPro_500Medium' }]}>
                {t('joinCodeTitle')}
              </Text>
            </Pressable>
          ) : null}
        </View>
        {/* The tabs no longer fit a phone at large font scales, so the row
            scrolls (same recipe as the chip rows: the RTL minWidth keeps the
            row hugging the right edge when it is shorter than the screen). */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabs}
          contentContainerStyle={[{ flexDirection: isRTL ? 'row-reverse' : 'row' }, isRTL && { minWidth: '100%' }]}
        >
          {renderTab('students', t('classTabStudents'), countStudents(students.length, lang))}
          {renderTab('materials', t('classTabMaterials'), countMaterials(materials.length + resources.length, lang))}
          {renderTab('exams', t('classTabExams'), t('countExams', exams.length))}
          {renderTab('homework', t('hwTeacherTab'), '')}
          {renderTab('skills', t('reportTabTitle'), '')}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={ACCENT} />
        </View>
      ) : tab === 'students' ? (
        <FlatList
          data={students}
          keyExtractor={s => s.id}
          contentContainerStyle={[{ padding: 20, paddingBottom: 100, gap: 10 }, CENTERED]}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={{ gap: 10 }}>
              {studentAccounts && id ? <LinkRequestsBanner key={id} classId={id} /> : null}
              {errorBanner}
              {studentAccounts && students.length > 0 && (
                <JoinStatusSection
                  total={students.length}
                  unjoined={unjoinedStudents}
                  onShareCode={() => setShowJoinCode(true)}
                  colors={colors}
                  isRTL={isRTL}
                  align={align}
                  t={t}
                />
              )}
              {students.length > 0 && (
                <ParentContactSection summary={contactSummary} subjectIds={subjectIds} colors={colors} isRTL={isRTL} align={align} lang={lang} t={t} />
              )}
              {studentAccounts && students.length > 0 && subjectIds.includes('mathematics') && (
                <Pressable
                  onPress={() => setShowPractice(true)}
                  accessibilityRole="button"
                  style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border, gap: 10, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center' }]}
                >
                  <Ionicons name="calculator-outline" size={20} color={ACCENT} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, textAlign: align }}>{t('mathPracticeTitle')}</Text>
                    <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 12, textAlign: align }}>{t('mathPracticeHint')}</Text>
                  </View>
                  <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.mutedForeground} />
                </Pressable>
              )}
              {students.length > 1 && (
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <Pressable
                    onPress={() => (selecting ? stopSelecting() : setSelecting(true))}
                    hitSlop={8}
                    accessibilityRole="button"
                    style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}
                  >
                    <Ionicons name={selecting ? 'close-circle-outline' : 'checkbox-outline'} size={20} color={ACCENT} />
                    <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }}>
                      {t(selecting ? 'rosterSelectDone' : 'rosterSelect')}
                    </Text>
                  </Pressable>
                  {selecting && selected.size > 0 ? (
                    <Pressable
                      onPress={() => { void onRemoveSelected(); }}
                      disabled={removingMany}
                      accessibilityRole="button"
                      style={({ pressed }) => ({ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.destructive, opacity: removingMany ? 0.6 : pressed ? 0.85 : 1 })}
                    >
                      {removingMany ? <ActivityIndicator size="small" color={colors.destructiveForeground} /> : <Ionicons name="trash-outline" size={16} color={colors.destructiveForeground} />}
                      <Text style={{ color: colors.destructiveForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }}>
                        {`${t('remove')} (${selected.size})`}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              )}
            </View>
          }
          ListEmptyComponent={
            displayError ? null : empty('person-add-outline', 'noStudentsYet', 'noStudentsDesc', { label: t('addStudents'), onPress: () => setShowAdd(true) })
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                selecting
                  ? toggleSelected(item.id)
                  : router.push({ pathname: '/classes/[id]/student/[studentId]', params: { id, studentId: item.id } })
              }
              aria-checked={selecting ? selected.has(item.id) : undefined}
              style={[
                styles.row,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              {selecting ? (
                <Ionicons name={selected.has(item.id) ? 'checkbox' : 'square-outline'} size={24} color={selected.has(item.id) ? ACCENT : colors.mutedForeground} />
              ) : null}
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.rowName,
                    { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align },
                  ]}
                >
                  {item.displayName}
                </Text>
                {/* The note, when there is one, replaces the register number in
                    the second line. Both at once makes a thirty-row list
                    unreadable, and the note is the thing a teacher scans for. */}
                {item.teacherNote ? (
                  <Text
                    style={[
                      styles.rowRef,
                      {
                        color: colors.mutedForeground,
                        fontFamily: 'Almarai_400Regular',
                        textAlign: align,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {item.teacherNote}
                  </Text>
                ) : item.externalRef ? (
                  <Text
                    style={[
                      styles.rowRef,
                      {
                        color: colors.mutedForeground,
                        fontFamily: 'Almarai_400Regular',
                        textAlign: align,
                      },
                    ]}
                  >
                    {item.externalRef}
                  </Text>
                ) : null}
                <ClaimedByLine links={item.links} />
              </View>
              <Pressable
                onPress={() => openEdit(item)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('editStudent')}
              >
                <Ionicons
                  name={item.teacherNote ? 'create' : 'create-outline'}
                  size={20}
                  color={item.teacherNote ? ACCENT : colors.mutedForeground}
                />
              </Pressable>
              {/* Who has actually signed up — the question a shared join code
                  immediately creates, and the one nothing on this screen used
                  to answer. Only shown once somebody has joined: thirty grey
                  "not joined yet" pills on day one is noise, not information.
                  Needs no flag guard of its own — nobody can be linked while
                  student accounts are off, so it never renders in v1. */}
              {item.linked ? (
                <View style={[styles.linkedPill, { backgroundColor: ACCENT + '18' }]}>
                  <Text style={[styles.linkedPillText, { color: ACCENT, fontFamily: 'ReadexPro_500Medium' }]}>
                    {t('rosterLinked')}
                  </Text>
                </View>
              ) : null}
              {chatTarget(item.links) ? (
                <Pressable
                  onPress={() => { void openChat(item); }}
                  disabled={chatBusyId !== null}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('rosterMessageA11y', item.displayName)}
                  style={[styles.linkedPill, { backgroundColor: ACCENT + '18', flexDirection: 'row', alignItems: 'center', gap: 4, opacity: chatBusyId === item.id ? 0.5 : 1 }]}
                >
                  <Ionicons name="chatbubble-ellipses-outline" size={ICON.sm} color={ACCENT} />
                  <Text style={[styles.linkedPillText, { color: ACCENT, fontFamily: 'ReadexPro_500Medium' }]}>
                    {t('rosterMessage')}
                  </Text>
                </Pressable>
              ) : null}
              {/* Hidden, not disabled, when nothing can redeem a code: a greyed
                  key on every one of thirty rows is more confusion, not less.
                  The server refuses regardless — see routes/roster.ts. */}
              {studentAccounts ? (
                <Pressable
                  onPress={() => router.push(`/messaging/claim/${item.id}?studentName=${encodeURIComponent(item.displayName)}`)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('messagingStudentCodes')}
                >
                  {/* A key, not a speech bubble: this opens the student's link
                      code. The bubble read as "chat with them" and hid the one
                      thing teachers were hunting for. */}
                  <Ionicons name="key-outline" size={20} color={colors.mutedForeground} />
                </Pressable>
              ) : null}
              {selecting ? null : (
              <Pressable onPress={() => { void onRemove(item); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${t('removeStudentA11y')}: ${item.displayName}`}>
                <Ionicons name="close" size={20} color={colors.mutedForeground} />
              </Pressable>
              )}
            </Pressable>
          )}
        />
      ) : tab === 'materials' ? (
        <FlatList
          data={shelf}
          keyExtractor={e => e.key}
          contentContainerStyle={[{ padding: 20, paddingBottom: 100, gap: 10 }, CENTERED]}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={{ gap: 10 }}>
              {errorBanner}
              {subjectFilter}
            </View>
          }
          ListEmptyComponent={materials.length > 0 ? emptyForSubject : empty('folder-open-outline', 'noMaterialsYet', 'noMaterialsDesc', { label: t('attachMaterial'), onPress: () => { void openAttach(); } })}
          renderItem={({ item: entry }) => {
            if (entry.type === 'resource') {
              return (
                <ClassResourceRow
                  resource={entry.resource}
                  onOpen={() => onOpenResource(entry.resource)}
                  onRemove={() => { void onRemoveResource(entry.resource); }}
                />
              );
            }
            const item = entry.material;
            return (
            <Pressable
              onPress={() => router.push({ pathname: '/workspace/view', params: { id: item.id } })}
              style={[
                styles.row,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <View
                style={[styles.matIcon, { backgroundColor: MATERIAL_COLOR[item.type] + '18' }]}
              >
                <Ionicons name={MATERIAL_ICON[item.type]} size={20} color={MATERIAL_COLOR[item.type]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.rowName,
                    { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align },
                  ]}
                  numberOfLines={2}
                >
                  {item.title}
                </Text>
                <Text
                  style={[
                    styles.rowRef,
                    {
                      color: MATERIAL_COLOR[item.type],
                      fontFamily: 'Almarai_400Regular',
                      textAlign: align,
                    },
                  ]}
                >
                  {t(MATERIAL_LABEL_KEY[item.type])}
                </Text>
              </View>
              <Pressable onPress={() => { void onDetach(item); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('remove')}>
                <Ionicons name="close" size={20} color={colors.mutedForeground} />
              </Pressable>
            </Pressable>
            );
          }}
        />
      ) : tab === 'skills' ? (
        <SkillsTab classId={id} />
      ) : tab === 'homework' ? (
        <HomeworkTab
          classId={id}
          libraryGroup={{ gradeId: group?.gradeId ?? '', subjectIds: focus ? [focus] : subjectIds }}
          exams={exams}
          colors={colors}
          isRTL={isRTL}
          lang={lang === 'ar' ? 'ar' : 'en'}
          t={t}
        />
      ) : (
        <FlatList
          data={shownExams}
          keyExtractor={e => e.id}
          contentContainerStyle={[{ padding: 20, paddingBottom: 100, gap: 10 }, CENTERED]}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 10 }}>
              {errorBanner}
              {subjectFilter}
              <Pressable
                onPress={() => router.push({ pathname: '/evaluations/mini', params: { classId: id } })}
                style={[
                  styles.row,
                  {
                    backgroundColor: ACCENT + '12',
                    borderColor: ACCENT,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    alignItems: 'center',
                    gap: 8,
                  },
                ]}
              >
                <Ionicons name="flash-outline" size={20} color={ACCENT} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, textAlign: align }}>
                    {t('miniEvalBtn')}
                  </Text>
                  <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18, textAlign: align }}>
                    {t('miniEvalSubtitle')}
                  </Text>
                </View>
              </Pressable>
              <MasterySection mastery={mastery} colors={colors} isRTL={isRTL} align={align} lang={lang} t={t} />
              <SupportGroupsSection classId={id} groups={supportGroups} isRTL={isRTL} align={align} lang={lang === 'ar' ? 'ar' : 'en'} t={t} />
            </View>
          }
          ListEmptyComponent={exams.length > 0 ? emptyForSubject : empty('clipboard-outline', 'noExamsYet', 'noExamsDesc', { label: t('attachExam'), onPress: () => { void openAttachExam(); } })}
          renderItem={({ item }) => {
            const title = (lang === 'ar' ? item.titleAr : item.title) || t('newEvaluation');
            const draft = item.status !== 'published';
            return (
              <Pressable
                // Always the exam page: it holds the student link, its expiry,
                // answers and results. Opening a published exam straight on the
                // per-student entry list hid the link and read as "not sent".
                onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: item.id } })}
                style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowName, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]} numberOfLines={1}>
                    {title}
                  </Text>
                  <Text style={[styles.rowRef, { color: draft ? palette.warning : colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                    {draft
                      ? t('examNotPublished')
                      : t('examMarkedCount', String(item.markedCount ?? 0), String(item.audienceSize || students.length))}
                  </Text>
                </View>
                <Pressable onPress={() => { void onDetachExam(item); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('remove')}>
                  <Ionicons name="close" size={20} color={colors.mutedForeground} />
                </Pressable>
              </Pressable>
            );
          }}
        />
      )}

      {/* No floating + on the homework tab (HomeworkTab has its own add row)
          or the skills grid (nothing to add: a tap on a cell rates it). */}
      {tab === 'homework' || tab === 'skills' ? null : (
      <Pressable
        onPress={() => {
          if (tab === 'students') setShowAdd(true);
          else if (tab === 'exams') void openAttachExam();
          else void openAttach();
        }}
        accessibilityRole="button"
        accessibilityLabel={t(tab === 'students' ? 'addStudents' : tab === 'exams' ? 'attachExam' : 'attachMaterial')}
        style={[styles.fab, { backgroundColor: ACCENT_FILL, bottom: insets.bottom + 24 }]}
      >
        <Ionicons name={tab === 'students' ? 'person-add' : 'add'} size={24} color="#fff" />
      </Pressable>
      )}

      <Modal
        visible={showJoinCode}
        transparent
        animationType="fade"
        onRequestClose={() => setShowJoinCode(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}>
              {t('joinCodeTitle')}
            </Text>
            <Text style={[styles.modalHint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
              {t('joinCodeDesc')}
            </Text>

            {group?.joinCode ? (
              <>
                <Text style={[styles.codeText, { color: ACCENT, fontFamily: 'ReadexPro_700Bold' }]} selectable>
                  {group.joinCode}
                </Text>
                {group.joinCodeExpiresAt ? (
                  <Text style={[styles.modalHint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: 'center' }]}>
                    {t('messagingCodeExpires')}: {new Date(group.joinCodeExpiresAt).toLocaleDateString(lang === 'ar' ? AR_LATIN : undefined)}
                  </Text>
                ) : null}
                <View style={[styles.codeActions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Pressable
                    onPress={async () => {
                      await copyToClipboard(group.joinCode!);
                      setToast(t('messagingCodeCopied'));
                    }}
                    style={[styles.pickRow, { borderColor: colors.border, flex: 1, justifyContent: 'center', flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                  >
                    <Ionicons name="copy-outline" size={20} color={colors.mutedForeground} />
                    <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium' }}>{t('messagingCopyCode')}</Text>
                  </Pressable>
                  <Pressable
                    // shareAsText falls back to the clipboard where the OS share
                    // sheet does not exist (react-native-web), so this is never
                    // a dead button — it just tells the truth about what it did.
                    onPress={async () => {
                      const how = await shareAsText(`${t('joinCodeTitle')}: ${group.joinCode}`, title);
                      if (how === 'copied') setToast(t('messagingCodeCopied'));
                      else if (how === 'both') setToast(t('sharedAlsoCopied'));
                    }}
                    style={[styles.pickRow, { borderColor: colors.border, flex: 1, justifyContent: 'center', flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                  >
                    <Ionicons name="share-outline" size={20} color={colors.mutedForeground} />
                    <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium' }}>{t('joinCodeShare')}</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <Text style={[styles.modalHint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: 'center', paddingVertical: 12 }]}>
                {t('joinCodeNone')}
              </Text>
            )}

            <Pressable
              onPress={() => { void onMintJoinCode(); }}
              disabled={mintingCode}
              style={[styles.createRow, { borderColor: ACCENT, justifyContent: 'center', opacity: mintingCode ? 0.5 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              {mintingCode ? (
                <ActivityIndicator size="small" color={ACCENT} />
              ) : (
                <>
                  <Ionicons name="refresh-outline" size={20} color={ACCENT} />
                  <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold' }}>
                    {group?.joinCode ? t('joinCodeRegenerate') : t('joinCodeGenerate')}
                  </Text>
                </>
              )}
            </Pressable>

            <Pressable onPress={() => setShowJoinCode(false)} style={{ paddingVertical: 12 }}>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', textAlign: 'center' }}>
                {t('cancel')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={showEdit} transparent animationType="fade" onRequestClose={() => setShowEdit(false)}>
        <KeyboardSafeView>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}>
              {t('editClass')}
            </Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder={t('classNamePlaceholder')}
              placeholderTextColor={colors.mutedForeground}
              autoFocus
              style={[
                styles.input,
                { color: colors.foreground, borderColor: colors.border, fontFamily: 'Almarai_400Regular', textAlign: align },
              ]}
            />
            {/* Same grade and subject pills as class creation
                (classes/index.tsx) — only worth showing once there is a real
                choice. Grade is pick-one; subjects are pick-any. */}
            {([
              [pickerGrades, [editGradeId], setEditGradeId],
              [pickerSubjects, editSubjectIds, (sid: string) => setEditSubjectIds(prev => toggleId(prev, sid))],
            ] as const).map(([options, selected, onSelect], row) =>
              options.length > 1 ? (
                <View key={row} style={{ gap: 6 }}>
                {row === 1 ? (
                  <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: 12, textAlign: align }}>
                    {t('classSubjects')}
                  </Text>
                ) : null}
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, flexWrap: 'wrap' }}>
                  {options.map(o => {
                    const active = selected.includes(o.id);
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
                          borderColor: active ? ACCENT : colors.border,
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
              ) : null,
            )}
            {error ? (
              <Text style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', fontSize: 15, lineHeight: 23, textAlign: align }}>
                {error}
              </Text>
            ) : null}
            <View style={styles.modalActions}>
              <Pressable onPress={() => setShowEdit(false)} style={styles.modalBtn}>
                <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold' }}>
                  {t('cancel')}
                </Text>
              </Pressable>
              <Pressable
                onPress={onSaveEdit}
                disabled={!editName.trim() || savingEdit}
                style={[
                  styles.modalBtn,
                  styles.modalPrimary,
                  { backgroundColor: ACCENT_FILL, opacity: !editName.trim() || savingEdit ? 0.5 : 1 },
                ]}
              >
                {savingEdit ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold' }}>{t('save')}</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
        </KeyboardSafeView>
      </Modal>

      <Modal visible={showAdd} transparent animationType="fade" onRequestClose={() => setShowAdd(false)}>
        <KeyboardSafeView>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text
              style={[
                styles.modalTitle,
                { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align },
              ]}
            >
              {t('addStudents')}
            </Text>
            <Text
              style={[
                styles.modalHint,
                { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align },
              ]}
            >
              {t('studentNamesHint')}
            </Text>
            <TextInput
              value={namesText}
              onChangeText={setNamesText}
              placeholder={t('studentNamesPlaceholder')}
              placeholderTextColor={colors.mutedForeground}
              multiline
              autoFocus
              style={[
                styles.textarea,
                {
                  color: colors.foreground,
                  borderColor: colors.border,
                  fontFamily: 'Almarai_400Regular',
                  textAlign: align,
                },
              ]}
            />
            {/* Only once there is something to count — "will add no students"
                is not a sentence anyone wants to read in either language. */}
            {parsedNames.length > 0 ? (
              <Text
                style={[
                  styles.count,
                  { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align },
                ]}
              >
                {t('willAddCount', parsedNames.length)}
              </Text>
            ) : null}
            {/* The code is minted per student and only after the name exists,
                so this dialog cannot show one — it can say where to find it,
                which is the whole complaint. Suppressed with the icon it names:
                pointing at a key that is not rendered is worse than silence. */}
            {studentAccounts ? (
              <Text
                style={[
                  styles.modalHint,
                  { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align, marginTop: 10 },
                ]}
              >
                {t('addStudentsCodeHint')}
              </Text>
            ) : null}
            {modalError}
            <View style={styles.modalActions}>
              <Pressable onPress={() => setShowAdd(false)} style={styles.modalBtn}>
                <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold' }}>
                  {t('cancel')}
                </Text>
              </Pressable>
              <Pressable
                onPress={onAdd}
                disabled={parsedNames.length === 0 || saving}
                style={[
                  styles.modalBtn,
                  styles.modalPrimary,
                  {
                    backgroundColor: ACCENT_FILL,
                    opacity: parsedNames.length === 0 || saving ? 0.5 : 1,
                  },
                ]}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold' }}>
                    {t('addToClass')}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
        </KeyboardSafeView>
      </Modal>

      {editStudent ? (
        <EditStudentSheet
          key={editStudent.id}
          student={editStudent}
          saving={savingStudent}
          error={error}
          onSave={changes => { void onSaveStudent(changes); }}
          onClose={closeEdit}
        />
      ) : null}

      <Modal
        visible={showAttach}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAttach(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text
              style={[
                styles.modalTitle,
                { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align },
              ]}
            >
              {t('attachMaterial')}
            </Text>
            <Text
              style={[
                styles.modalHint,
                { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align },
              ]}
            >
              {t('attachMaterialHint')}
            </Text>
            <FlatList
              data={attachable}
              keyExtractor={m => m.id}
              style={{ maxHeight: 320 }}
              contentContainerStyle={{ gap: 8 }}
              ListEmptyComponent={
                <Text
                  style={[
                    styles.modalHint,
                    {
                      color: colors.mutedForeground,
                      fontFamily: 'Almarai_400Regular',
                      textAlign: 'center',
                      paddingVertical: 24,
                    },
                  ]}
                >
                  {savedCount === 0 ? t('noSavedMaterials') : t('noMaterialsToAttach')}
                </Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => { void onAttach(item); }}
                  disabled={attachingId !== null}
                  style={[
                    styles.pickRow,
                    {
                      borderColor: colors.border,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                      opacity: attachingId && attachingId !== item.id ? 0.5 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name={MATERIAL_ICON[item.type]}
                    size={20}
                    color={MATERIAL_COLOR[item.type]}
                  />
                  <Text
                    style={{
                      color: colors.foreground,
                      fontFamily: 'Almarai_400Regular',
                      flex: 1,
                      textAlign: align,
                    }}
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  {attachingId === item.id ? <ActivityIndicator size="small" color={ACCENT} /> : null}
                </Pressable>
              )}
            />
            <Pressable
              onPress={() => {
                setShowAttach(false);
                setPickerError('');
                setShowLibrary(true);
              }}
              accessibilityRole="button"
              style={[
                styles.createRow,
                { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              <Ionicons name="library-outline" size={20} color={ACCENT} />
              <Text
                style={{
                  color: ACCENT,
                  fontFamily: 'ReadexPro_600SemiBold',
                  flex: 1,
                  textAlign: align,
                }}
              >
                {t('fromLibrary')}
              </Text>
            </Pressable>
            {hasLabItems ? (
              <Pressable
                onPress={() => {
                  setShowAttach(false);
                  setPickerError('');
                  setShowLab(true);
                }}
                accessibilityRole="button"
                style={[
                  styles.createRow,
                  { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' },
                ]}
              >
                <Ionicons name="flask-outline" size={20} color={ACCENT} />
                <Text
                  style={{
                    color: ACCENT,
                    fontFamily: 'ReadexPro_600SemiBold',
                    flex: 1,
                    textAlign: align,
                  }}
                >
                  {t('fromLab')}
                </Text>
              </Pressable>
            ) : null}

            {/* The sheet offered one way out — pick something that exists.
                A teacher with nothing saved, or nothing left to attach, was
                shown a dead end and a Cancel button. */}
            <Pressable
              onPress={() => {
                setShowAttach(false);
                // The class travels with the teacher: the tool opens on this
                // class's grade and subject, and what they save is filed here.
                router.push({
                  pathname: '/(tabs)/ai-tools',
                  // The subject the teacher has filtered to, on a class taking several;
                  // otherwise the class's primary subject.
                  params: group ? classToolParams({ ...group, subjectId: focus || group.subjectId }) : {},
                });
              }}
              style={[
                styles.createRow,
                { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              <Ionicons name="add-circle-outline" size={20} color={ACCENT} />
              <Text
                style={{
                  color: ACCENT,
                  fontFamily: 'ReadexPro_600SemiBold',
                  flex: 1,
                  textAlign: align,
                }}
              >
                {t('createNewMaterial')}
              </Text>
            </Pressable>

            <View style={styles.modalActions}>
              <Pressable onPress={() => setShowAttach(false)} style={styles.modalBtn}>
                <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold' }}>
                  {t('cancel')}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <LibraryPickerSheet
        visible={showLibrary}
        group={{ gradeId: group?.gradeId ?? '', subjectIds: focus ? [focus] : subjectIds }}
        added={shelfKeys}
        busyKey={addingKey}
        error={pickerError}
        onAdd={item => { void onAddResource(item); }}
        onClose={() => {
          setPickerError('');
          setShowLibrary(false);
        }}
      />

      <MathPracticeSheet classId={showPractice && id ? String(id) : null} gradeId={group?.gradeId} onClose={() => setShowPractice(false)} />

      <LabPickerSheet
        visible={showLab}
        group={labGroup}
        added={shelfKeys}
        busyId={addingLabId}
        error={pickerError}
        onAdd={itemId => { void onAddLabItem(itemId); }}
        onClose={() => {
          setPickerError('');
          setShowLab(false);
        }}
      />

      <Modal
        visible={showAttachExam}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAttachExam(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text
              style={[
                styles.modalTitle,
                { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align },
              ]}
            >
              {t('attachExam')}
            </Text>
            <Text
              style={[
                styles.modalHint,
                { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align },
              ]}
            >
              {t('attachExamHint')}
            </Text>
            <FlatList
              data={attachableExams}
              keyExtractor={e => e.id}
              style={{ maxHeight: 320 }}
              contentContainerStyle={{ gap: 8 }}
              ListEmptyComponent={
                <Text
                  style={[
                    styles.modalHint,
                    {
                      color: colors.mutedForeground,
                      fontFamily: 'Almarai_400Regular',
                      textAlign: 'center',
                      paddingVertical: 24,
                    },
                  ]}
                >
                  {examCount === 0 ? t('noExamsAtAll') : t('noExamsToAttach')}
                </Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => { void onAttachExam(item); }}
                  disabled={attachingExamId !== null}
                  style={[
                    styles.pickRow,
                    {
                      borderColor: colors.border,
                      opacity: attachingExamId && attachingExamId !== item.id ? 0.5 : 1,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: colors.foreground,
                      fontFamily: 'Almarai_400Regular',
                      fontSize: 15, lineHeight: 24,
                      flex: 1,
                      textAlign: align,
                    }}
                    numberOfLines={1}
                  >
                    {(lang === 'ar' ? item.titleAr : item.title) || t('newEvaluation')}
                  </Text>
                  {attachingExamId === item.id ? (
                    <ActivityIndicator size="small" color={ACCENT} />
                  ) : (
                    <Ionicons name="add-circle-outline" size={20} color={ACCENT} />
                  )}
                </Pressable>
              )}
            />
            {/* Same dead end the materials sheet above already grew out of: a
                teacher with no exams was told to "create one first" and given
                only Cancel — with the create screen three navigations away,
                in a tools menu they had no reason to be looking at. */}
            <Pressable
              onPress={() => {
                setShowAttachExam(false);
                router.push({ pathname: '/evaluations/new', params: { classId: id } });
              }}
              style={[
                styles.createRow,
                { borderColor: ACCENT, flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              <Ionicons name="add-circle-outline" size={20} color={ACCENT} />
              <Text
                style={{
                  color: ACCENT,
                  fontFamily: 'ReadexPro_600SemiBold',
                  flex: 1,
                  textAlign: align,
                }}
              >
                {t('createNewExam')}
              </Text>
            </Pressable>
            <Pressable onPress={() => setShowAttachExam(false)} style={{ paddingVertical: 12 }}>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', textAlign: 'center' }}>
                {t('cancel')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Toast visible={!!toast} message={toast} onHide={() => setToast('')} />
    </View>
  );
}

/**
 * What the class has been weak on all term.
 *
 * Ordered by marks lost, not by percentage — the same rule the server
 * aggregates by, and for the same reason: an objective at 62% that half the
 * room is under water on is a different lesson than one at 62% that three
 * students missed. `studentsBelowGap` is shown next to the percentage so the
 * two cannot be confused.
 *
 * Capped at five. A teacher deciding what to go back over tomorrow can act on
 * a handful; a ranked list of every objective they have ever examined is a
 * spreadsheet, and they already have one of those.
 */
function MasterySection({
  mastery, colors, isRTL, align, lang, t,
}: {
  mastery: ClassMastery | null;
  colors: ReturnType<typeof useColors>;
  isRTL: boolean;
  align: 'left' | 'right';
  lang: string;
  t: (key: any, ...args: any[]) => string;
}) {
  if (!mastery) return null;
  const gaps = [...mastery.mastery.objectiveScores]
    .sort((a, b) => b.marksLost - a.marksLost)
    .slice(0, 5);

  return (
    <View style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border, gap: 10, flexDirection: 'column', alignItems: 'stretch' }]}>
      <View style={{ gap: 2 }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, textAlign: align }}>
          {t('masteryTitle')}
        </Text>
        {gaps.length > 0 && (
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18, textAlign: align }}>
            {t('masteryBasis', t('countExams', mastery.evaluationCount))}
          </Text>
        )}
      </View>

      {gaps.length === 0 ? (
        <View style={{ gap: 2 }}>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, textAlign: align }}>
            {t('masteryEmpty')}
          </Text>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18, textAlign: align }}>
            {t('masteryEmptyDesc')}
          </Text>
        </View>
      ) : (
        gaps.map(o => (
          <View key={o.objectiveId} style={{ gap: 3 }}>
            <Text
              style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, textAlign: align }}
              numberOfLines={2}
            >
              {(lang === 'ar' ? o.titleAr : o.title) || o.objectiveId}
            </Text>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' }}>
                <View
                  style={{
                    width: `${Math.max(0, Math.min(100, o.percent))}%`,
                    height: '100%',
                    backgroundColor: o.percent < 60 ? '#DC2626' : o.percent < 80 ? palette.warning : palette.success,
                  }}
                />
              </View>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18 }}>
                {`${Math.round(o.percent)}%`}
              </Text>
            </View>
            {typeof o.studentsBelowGap === 'number' && typeof o.studentCount === 'number' && (
              <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 10, lineHeight: 16, textAlign: align }}>
                {t('masteryBelowGap', String(o.studentsBelowGap), String(o.studentCount))}
              </Text>
            )}
          </View>
        ))
      )}
    </View>
  );
}

/**
 * Who has actually redeemed a join code, since a roster pasted in from a
 * register otherwise gives no sign of that until a teacher scans every row
 * for the small `rosterLinked` pill. Each unjoined name opens that student's
 * own claim-code screen — the same route the per-row key icon opens — so
 * re-sharing one straggler's code is one tap instead of a scroll-and-search.
 */
function JoinStatusSection({
  total, unjoined, onShareCode, colors, isRTL, align, t,
}: {
  total: number;
  unjoined: RosterStudent[];
  onShareCode: () => void;
  colors: ReturnType<typeof useColors>;
  isRTL: boolean;
  align: 'left' | 'right';
  t: (key: any, ...args: any[]) => string;
}) {
  const linked = total - unjoined.length;

  return (
    <View style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border, gap: 10, flexDirection: 'column', alignItems: 'stretch' }]}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, textAlign: align, flex: 1 }}>
          {t('joinedCount', linked, total)}
        </Text>
        <Pressable onPress={onShareCode} hitSlop={8}>
          <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 12 }}>{t('joinStatusOpenCode')}</Text>
        </Pressable>
      </View>

      {unjoined.length === 0 ? (
        <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, textAlign: align }}>
          {t('joinStatusAllJoined')}
        </Text>
      ) : (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, textAlign: align }}>
            {t('joinStatusNotJoinedLabel')}
          </Text>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 6 }}>
            {unjoined.map(s => (
              <Pressable
                key={s.id}
                onPress={() => router.push(`/messaging/claim/${s.id}?studentName=${encodeURIComponent(s.displayName)}`)}
                style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: colors.border }}
              >
                <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 12 }}>{s.displayName}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

/**
 * Who in this class hasn't heard from school lately, and whose family has
 * only ever heard bad news — read off the parent-message log. Each name opens
 * the letter screen with that student already picked; for a concern-only
 * family it starts on «إشادة وتقدير», because that is the letter that's missing.
 */
function ParentContactSection({
  summary, subjectIds, colors, isRTL, align, lang, t,
}: {
  summary: ClassContactSummary | null;
  /**
   * The class's subjects, so the letter opens naming one. With one subject it
   * is simply passed; with several the teacher is asked which — the letter is
   * about one subject, and guessing the first would mislabel it.
   */
  subjectIds: string[];
  colors: ReturnType<typeof useColors>;
  isRTL: boolean;
  align: 'left' | 'right';
  lang: string;
  t: (key: any, ...args: any[]) => string;
}) {
  const [pending, setPending] = useState<{ id: string; displayName: string; kind?: string } | null>(null);
  if (!summary) return null;
  const MAX_NAMES = 8;

  const openLetter = (s: { id: string; displayName: string }, kind: string | undefined, subjectId: string | undefined) => {
    router.push({
      pathname: '/ai-tools/parent-message',
      params: { studentId: s.id, studentName: s.displayName, ...(subjectId ? { subjectId } : {}), ...(kind ? { kind } : {}) },
    });
  };
  const onName = (s: { id: string; displayName: string }, kind?: string) => {
    if (subjectIds.length > 1) setPending({ ...s, kind });
    else openLetter(s, kind, subjectIds[0]);
  };

  const names = (list: { id: string; displayName: string }[], kind?: string) => (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 6 }}>
      {list.slice(0, MAX_NAMES).map(s => (
        <Pressable
          key={s.id}
          onPress={() => onName(s, kind)}
          style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: colors.border }}
        >
          <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 12 }}>{s.displayName}</Text>
        </Pressable>
      ))}
      {list.length > MAX_NAMES && (
        <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, alignSelf: 'center' }}>
          {`+${list.length - MAX_NAMES}`}
        </Text>
      )}
    </View>
  );

  const label = (text: string) => (
    <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, textAlign: align }}>
      {text}
    </Text>
  );
  const allGood = summary.never.length === 0 && summary.quiet.length === 0 && summary.concernOnly.length === 0 && summary.unread.length === 0;

  return (
    <View style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border, gap: 10, flexDirection: 'column', alignItems: 'stretch' }]}>
      <View style={{ gap: 2 }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, textAlign: align }}>
          {t('parentContactsTitle')}
        </Text>
        <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, lineHeight: 18, textAlign: align }}>
          {t('parentContactsBalance', String(summary.positive), String(summary.concern))}
        </Text>
      </View>

      {allGood ? label(t('parentContactsAllGood')) : (
        <>
          {summary.unread.length > 0 && (
            <View style={{ gap: 6 }}>
              {label(t('parentContactsUnread', String(summary.unread.length)))}
              {names(summary.unread)}
            </View>
          )}
          {summary.concernOnly.length > 0 && (
            <View style={{ gap: 6 }}>
              {label(t('parentContactsConcernOnly', String(summary.concernOnly.length)))}
              {names(summary.concernOnly, 'praise')}
            </View>
          )}
          {summary.never.length > 0 && (
            <View style={{ gap: 6 }}>
              {label(t('parentContactsNever', String(summary.never.length)))}
              {names(summary.never)}
            </View>
          )}
          {summary.quiet.length > 0 && (
            <View style={{ gap: 6 }}>
              {label(t('parentContactsQuiet', String(summary.quiet.length)))}
              {names(summary.quiet)}
            </View>
          )}
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 10, lineHeight: 16, textAlign: align }}>
            {t('parentContactsTapHint')}
          </Text>
        </>
      )}

      <Modal visible={pending !== null} transparent animationType="fade" onRequestClose={() => setPending(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}>
              {t('whichSubject')}
            </Text>
            {[...subjectIds, ''].map(sid => (
              <Pressable
                key={sid || 'none'}
                onPress={() => {
                  const p = pending;
                  setPending(null);
                  if (p) openLetter(p, p.kind, sid || undefined);
                }}
                accessibilityRole="button"
                style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border }}
              >
                <Text style={{ color: sid ? colors.foreground : colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: 14, textAlign: align }}>
                  {sid ? subjectLabel(sid, lang) || sid : t('noSubject')}
                </Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setPending(null)} style={{ paddingVertical: 10 }}>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', textAlign: 'center' }}>
                {t('cancel')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 0, gap: 8 },
  heroTitle: { fontSize: 24, color: '#fff' },
  heroActions: { alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  // Translucent white rather than a solid fill: it has to read as a control on
  // the teal hero without competing with the class name beside it.
  classChatPill: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  classChatPillText: { fontSize: 12, color: '#fff' },
  tabs: { marginTop: 6, flexGrow: 0 },
  tab: { paddingVertical: 10, paddingHorizontal: SPACE.sm, borderBottomWidth: 2, alignItems: 'center', gap: 2 },
  tabLabel: { fontSize: 15 },
  tabCount: { fontSize: 11, lineHeight: 18, color: 'rgba(255,255,255,0.95)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  matIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowName: { fontSize: 15 },
  rowRef: { fontSize: 13, lineHeight: 21, marginTop: 2 },
  empty: { alignItems: 'center', gap: 10, paddingTop: 80 },
  emptyTitle: { fontSize: 17 },
  emptyText: { fontSize: 15, maxWidth: 280, lineHeight: 21 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  fab: {
    position: 'absolute',
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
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
  modalCard: { width: '100%', maxWidth: 460, borderRadius: 16, padding: 20, gap: 12 },
  modalTitle: { fontSize: 18 },
  modalHint: { fontSize: 15, lineHeight: 24 },
  pickRow: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  createRow: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  textarea: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    minHeight: 140,
    textAlignVertical: 'top',
  },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  count: { fontSize: 15, lineHeight: 24 },
  codeText: { fontSize: 28, letterSpacing: 4, textAlign: 'center', marginTop: 4 },
  codeActions: { gap: 8 },
  linkedPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  linkedPillText: { fontSize: 11 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  modalBtn: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10 },
  modalPrimary: { minWidth: 120, alignItems: 'center' },
});
