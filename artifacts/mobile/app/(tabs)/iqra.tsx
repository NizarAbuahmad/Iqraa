import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { isTabActive } from '@/services/tabRoute';
import { TopicSelector } from '@/components/ui/TopicSelector';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';

/** Safe when NativeTabs (or non-tab hosts) omit BottomTabBarHeight context. */
function useSafeTabBarHeight(): number {
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return useBottomTabBarHeight();
  } catch {
    return 0;
  }
}
import { Ionicons } from '@expo/vector-icons';
import { CONCEPTS, ICON, type Concept, type IconName } from '@/constants/icons';
import { CORNERS } from '@/constants/corners';
import { ConceptIcon } from '@/components/ui/Glyph';
import { readableOn } from '@/services/readableColor';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { isTeacherRole, useAuth } from '@/context/AuthContext';
import {
  KBLesson,
  getBookForLesson,
  getLessonById,
  getLessonsInScope,
  getTopicSuggestions,
  KB_CONFIDENT_SCORE,
  searchKBRanked,
  searchKBSemantic,
} from '@/services/knowledgeBase';
import { getPickerGrades, getPickerSubjects, hasCurriculumForSubjectGrade } from '@/services/curriculumData';
import { AR_LATIN } from '@/services/dateLabels';
import { useTeacherScope } from '@/hooks/useTeacherScope';
import { loadLessonPick, loadPrepBoardOpen, loadPrepSkips, publishScheduledLesson, saveLessonPick, savePrepBoardOpen, setPrepSkip, timetableWins, type HomeLessonPick } from '@/services/lessonContext';
import {
  buildResponse,
  deduplicateByUnit,
  detectSubjectAmbiguity,
  filterResultsByGrade,
  filterResultsBySubject,
  isConfidentSingleSubjectHit,
  searchPointsElsewhere,
  searchSupportsLesson,
  artifactGuessRanked,
  lessonsTheTeacherTeaches,
  liveChatGrounding,
} from '@/services/kbContext';
import {
  KB_SUGGEST_SCORE,
  chooseArtifactLesson,
  freeTopicArtifactGoesLive,
  inAskScope,
  lessonsInAskScope,
  namedLessonBeatsGrade,
  shouldAskWhichLesson,
  topHitHoldsTopic,
  type AskScope,
} from '@/services/kbSuggestion';
import {
  AS_TYPED_CHOICE,
  asTypedChoiceLabel,
  freeArtifactTopic,
  isFreeTopicArtifactAsk,
  pickedSubjectInGrade,
  refinementFreeTopic,
} from '@/services/ai/chatArtifactRoute';
import { Toast } from '@/components/ui/Toast';
import { remoteAIService } from '@/services/ai/RemoteAIService';
import { DEMO_MODE } from '@/services/ai/demoMode';
import { aiErrorText, isCapError, startClassFailure } from '@/services/ai/aiProvenance';
import { shouldSendOnEnter } from '@/services/composerKeys';
import type { ArtifactScope } from '@/services/ai/artifactScope';
import {
  generateChatArtifact,
  generateChatInfographic,
  resolveArtifactTopic,
  type ChatArtifactData,
} from '@/services/ai/chatArtifacts';
import {
  buildPrepProgressView,
  buildTeachingAssistantReply,
  emptyChatSessionMemory,
  reviewFollowUp,
  isReferentialQuery,
  artifactFromQuery,
  recordGeneratedResource,
  type ChatSessionMemory,
  type ClarificationOption,
  type PrepProgressView,
  type SessionArtifact,
  type TeachingAction,
  resolveCurriculumContext,
} from '@/services/ai/teachingAssistant';
import { classifyChatIntent, leavesClarificationStanding } from '@/services/ai/intentRouter';
import { unansweredEventProps, type UnansweredKind } from '@/services/chatUnanswered';
import { IqraaMark } from '@/components/ui/IqraaMark';
import { CHAT_MAX_WIDTH, DESKTOP_BREAKPOINT } from '@/constants/layout';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { useViewportWidth } from '@/hooks/useViewportWidth';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { usePrintStyle } from '@/hooks/usePrintStyle';
import { useNewTools } from '@/hooks/useWhatsNew';
import { toolBadgeKey } from '@/services/whatsNew';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { LessonPlanView } from '@/components/ui/LessonPlanView';
import { MaterialCanvas } from '@/components/ui/MaterialCanvas';
import { LessonPrepBoard } from '@/components/ui/LessonPrepBoard';
import { buildPrepBoard, prepLessonKey, savedDeckFor, savedPrepArtifacts, type PrepRow } from '@/services/lessonBoard';
import { getAllItems, type SavedMaterial } from '@/services/workspace';
import { MathParagraph } from '@/components/ui/MathParagraph';
import { hasRenderableMath, isLatinProseLine, isolateForeignRuns } from '@/services/mathRender';
import { AiSourceBadge } from '@/components/ui/AiSourceBadge';
import { CurrentLessonCard } from '@/components/ui/CurrentLessonCard';
import { subjectChipColor } from '@/services/subjectTheme';
import { NotificationBell } from '@/components/ui/NotificationBell';
import { DocumentAttachmentBar } from '@/components/ui/DocumentAttachmentBar';
import { DOCUMENT_UPLOAD_ENABLED, IQRA_CHAT_ENABLED } from '@/services/features';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { ComposerToolsMenu, type MenuAction, type MenuSection } from '@/components/ui/ComposerToolsMenu';
import {
  CHAT_MENU_TOOLS,
  CHAT_NATIVE_TOOLS,
  type ToolDef,
} from '@/services/toolCatalog';
import { trackEvent } from '@/services/analytics';
import { hasLabSheetMessage, virtualLabChatMessage, virtualLabFor } from '@/services/virtualLab';
import {
  addAndProcessFiles,
  clearSessionDocuments,
  getDocumentContextBundle,
  getSessionDocuments,
  pickTeachingDocuments,
  pickTeachingImages,
  primaryTopicFromDocuments,
  subscribeSessionDocuments,
  type SessionDocument,
} from '@/services/documents';
import { lessonPickerParams, resolveLessonPrepContext, subjectPickerLabels, topicPickerParams } from '@/services/lessonPrep';
import { loadNextPeriod, loadTimetable } from '@/services/schedule';
import { formatNextPeriod } from '@/services/scheduleCalendar';
import { todayISO } from '@/services/planEntries';
import { listClasses, type ClassGroup } from '@/services/roster';
import { classNameFor } from '@/services/materialClass';
import { periodClassLabel } from '@/services/classSubjects';
import { answerAppHelp, loadAppHelp } from '@/services/appHelp';
import { TOOL_ASK_TARGETS, toolAskFromQuery, toolAskReply } from '@/services/chatToolAsk';
import { isInfographicAsk } from '@/services/ai/infographic';
import { topicFromQuery } from '@/services/ai/artifactTopic';
import { InfographicView } from '@/components/ui/InfographicView';
import type { TranslationKey } from '@/services/i18n';
import { resolveDeepLinkSend, type DeepLinkSend } from '@/services/chatDeepLink';
import { pinnedResourceNote } from '@/services/mathSupportResources';
import {
  buildCurrentLessonView,
  buildLessonSuggestions,
  nextStepActions,
  withActiveLesson,
  extractQueryGradeId,
  extractQuerySubjectId,
  stripSubjectNames,
  mergeScopeReply,
  ordinalChoice,
  isBareArtifactShortcut,
  pinLesson,
  resolvePickedLesson,
  resourceRoute,
  defaultLessonIdFor,
  seedDefaultLessonMemory,
  softPinIfUnpinned,
  activeLessonReuse,
  topicSwitchTarget,
  type LessonSuggestion,
} from '@/services/lessonCopilot';
import { commitConversation, conversationView, leaveLesson, leavesLesson } from '@/services/chatLessonFocus';
import {
  DEFAULT_SECONDS,
  DRILL_TITLE_KEYS,
  defaultMaxForGrade,
  defaultTablesForGrade,
  drillAskOp,
  drillPath,
  tablesLabel,
  type DrillConfig,
} from '@/services/publicGames/mathDrill';
import {
  copyToClipboard,
  exportAsPDF,
  exportAsWord,
  exportBuiltWord,
  shareAsText,
} from '@/services/share';
import { shareToastKey } from '@/services/shareText';
import { quizExports, type QuizCopy } from '@/services/quizExport';
import { worksheetExports } from '@/services/worksheetExport';
import { buildClassDeck } from '@/services/startClass';
import { fitTextareaHeight } from '@/services/webTextarea';
import { materialPrompt } from '@/services/materialPrompts';
import { bookFigureUri } from '@/services/bookFigureUri';
import { setPendingClassroomActivity } from '@/services/classroomStore';
import { ClassPickerSheet, type ClassPick } from '@/components/ui/ClassPickerSheet';
import { describeAttachResult } from '@/services/classAttach';
import { getT, type Lang } from '@/services/i18n';
import { attachToClasses, getItem, saveItem, updateItem } from '@/services/workspace';
import {
  canPresentArtifact,
  canSaveArtifact,
  chatDocumentText,
  deckForArtifact,
  materialContentFor,
  materialFormStateFor,
  materialTypeFor,
} from '@/services/chatMaterialActions';

function promptForTeachingAction(
  type: TeachingAction['type'],
  topic: string,
  lang: 'ar' | 'en',
): string {
  return materialPrompt(type, topic, lang);
}

function ephemeralFromTeachingActions(
  actions: TeachingAction[],
  topic: string,
  lang: 'ar' | 'en',
): EphemeralSuggestion[] {
  return actions.map(action => ({
    id: `ta-${action.type}`,
    // No emoji: the chip draws the tool's CONCEPTS drawing from `toolType`
    // (the quiz's tick emoji read as "done").
    label: lang === 'ar' ? action.labelAr : action.labelEn,
    prompt: promptForTeachingAction(action.type, topic, lang),
    toolType: action.type,
  }));
}

// ─── Types ──────────────────────────────────────────────────────────────────
type Role = 'user' | 'assistant';
/**
 * Iqrra is a teacher tool. The student half of this screen was a mode toggle
 * promising a student experience that was never built and is not planned —
 * students never get accounts (see lib/db/src/schema/students.ts). Keeping the
 * type as a single member so the compiler flags anything that still branches.
 */
type Mode = 'teacher';

type ChatAttachment = {
  id: string;
  name: string;
  kind: string;
};

interface Message {
  id: string;
  role: Role;
  text: string;
  /**
   * The structured material behind this reply, when the turn produced one.
   * Chat generates the same objects the tool screens do, so a lesson plan can
   * be shown as a plan and edited here rather than read as a paragraph.
   * `text` stays for export, sharing and anything without a renderer yet.
   */
  artifactData?: ChatArtifactData;
  /** Conversation around a rendered document — shown instead of the full text. */
  artifactProse?: string;
  /** Heading + context, so an edited document exports as edited. */
  artifactMeta?: { title: string; subject: string; grade: string; duration?: number; lang?: 'ar' | 'en' };
  /**
   * Workspace id, once this material has been saved from chat. Held on the
   * message so a second tap updates the same material instead of filing a
   * duplicate, and so "add to class" knows there is already something to
   * attach.
   */
  savedMaterialId?: string;
  sources?: KBLesson[];
  /** Topic used for generator navigation — not rendered as chips in the timeline. */
  lessonTopic?: string;
  quickTopic?: string;
  /** Kept for prep logic; action chips are ephemeral (composer), not in-bubble. */
  teachingActions?: TeachingAction[];
  curriculumLessonId?: string;
  subjectColor?: string;
  /** Out-of-scope topic suggestions (ephemeral — only last assistant uses them via composer). */
  suggestions?: { text: string; lessonId: string }[];
  clarificationSubjects?: string[];
  /**
   * Lesson candidates offered when retrieval was plausible but not certain.
   * Picking one re-sends the original query hard-pinned to that lesson, so the
   * teacher confirms a guess instead of supplying the topic from scratch.
   */
  clarificationLessons?: { id: string; title: string }[];
  /** Places in the app this reply points at — solid buttons inside the bubble. */
  placeLinks?: EphemeralSuggestion[];
  /**
   * Set on a reply that answered a question about the app itself. The starter
   * chips above the composer are for teaching, so they stay away from it — the
   * answer already carries the one button that matters.
   */
  appHelp?: boolean;
  /**
   * Set on the reply to «أريد ورقة عمل» that points at the generator instead of
   * making one. Like `appHelp`, it carries its own button, so the starter chips,
   * the copy / export footer and the long-press export all stay away from it.
   */
  toolAsk?: boolean;
  pedagogicalClarification?: ClarificationOption[];
  clarificationQuery?: string;
  showLessonPrep?: boolean;
  /** File / image attachments shown inside a user bubble. */
  attachments?: ChatAttachment[];
  timestamp: Date;
}

/** A reply that asks the teacher to pick (a subject, a lesson, a kind of help) and shows the choices itself. */
const asksTheTeacher = (m: Message | undefined): boolean =>
  !!(m?.clarificationSubjects?.length || m?.clarificationLessons?.length || m?.pedagogicalClarification?.length);

/** One-shot shortcuts under the composer — never stored inside message bubbles. */
type EphemeralSuggestion = {
  id: string;
  label: string;
  prompt: string;
  lessonId?: string;
  subjectColor?: string;
  toolType?: 'worksheet' | 'quiz' | 'lesson-plan' | 'activity' | 'homework';
  /** Navigate here instead of sending a chat turn. */
  route?: string;
  routeParams?: Record<string, string>;
  /** A generator screen: open it on the current lesson's grade and subject. */
  isTool?: boolean;
};

// ─── Teaching-context subject options ────────────────────────────────────────
// All MVP subjects with KB content — kept in lockstep with the home picker
// (was hardcoded to mathematics only, which is why the chat's change-lesson
// sheet showed a single subject while home showed three). Grade is a
// separate, independent pick (below) — it used to be baked in here as
// 'grade-10', which is why Grade 9 was unreachable from this sheet even
// after the picker itself learned about it.
const CONTEXT_SUBJECTS = getPickerSubjects().map(s => ({
  subjectId: s.id,
  labelAr: s.nameAr,
  labelEn: s.name,
}));

// All MVP grades with KB content — same picker `home.tsx`'s change-lesson
// sheet uses, so this sheet offers the same choice. Sorted by level for
// display only: MVP_GRADE_IDS' own order is persisted as bare indices
// elsewhere (see catalog.ts), so it can't be reordered just to fix this
// row's visual order.
const CONTEXT_GRADES = [...getPickerGrades()].sort((a, b) => a.level - b.level);

// ─── Suggested questions per mode/language ───────────────────────────────────
interface Suggestion {
  text: string;
  /** When set, tapping this chip bypasses search and fetches the lesson directly. */
  lessonId?: string;
}

const SUGGESTIONS: Record<Mode, Record<'ar' | 'en', Suggestion[]>> = {
  teacher: {
    ar: [
      { text: 'ما هو الاقتران العكسي؟',               lessonId: 'kbl-math-s2-nccd-u5_l4' },
      { text: 'اشرح قواعد الاشتقاق',                  lessonId: 'kbl-math-s2-nccd-u6_l2' },
      { text: 'قاعدة الاحتمال للحوادث المتنافية',     lessonId: 'kbl-math-s2-nccd-u8_l4' },
      { text: 'ما هو تركيب الاقترانات؟',              lessonId: 'kbl-math-s2-nccd-u5_l3' },
      { text: 'كيف أقدّر ميل المنحنى؟',               lessonId: 'kbl-math-s2-nccd-u6_l1' },
      { text: 'ما هي المتجهات في المستوى الإحداثي؟',  lessonId: 'kbl-math-s2-nccd-u7_l1' },
    ],
    en: [
      { text: 'What is an inverse function?',           lessonId: 'kbl-math-s2-nccd-u5_l4' },
      { text: 'Explain differentiation rules',          lessonId: 'kbl-math-s2-nccd-u6_l2' },
      { text: 'Probability of mutually exclusive events', lessonId: 'kbl-math-s2-nccd-u8_l4' },
      { text: 'What is function composition?',          lessonId: 'kbl-math-s2-nccd-u5_l3' },
      { text: 'How do I estimate the slope of a curve?', lessonId: 'kbl-math-s2-nccd-u6_l1' },
      { text: 'What are vectors in the coordinate plane?', lessonId: 'kbl-math-s2-nccd-u7_l1' },
    ],
  },
};

// ─── Context Banner ───────────────────────────────────────────────────────────
/**
 * What the change-lesson sheet knows about the lesson the teacher tapped.
 * `lessonId` is null for entire-unit / entire-book picks and for free text.
 */
type ChatLessonPick = { topic: string; subjectId: string; gradeId: string; lessonId: string | null };

function ContextBanner({
  colors, isRTL, lang, t, currentTopic, onContextChange, onAsk, hidePill, externalOpen, onExternalOpenChange, onGlobalPick,
}: {
  colors: any; isRTL: boolean; lang: 'ar' | 'en';
  t: (k: any) => string;
  /**
   * The lesson the screen is on, which the sheet opens on. This used to be
   * the sheet's own copy of its last confirmed pick, so the card's clear
   * button — which resets the screen, not the sheet — left the next open
   * pre-filled with the lesson just cleared, and «ابدأ التحضير: …» named it.
   */
  currentTopic: string;
  onContextChange: (ctx: string, pick?: ChatLessonPick) => void;
  onAsk: (topic: string, pick?: ChatLessonPick) => void;
  /** When true, only the change-lesson modal is rendered (card owns the chrome). */
  hidePill?: boolean;
  externalOpen?: boolean;
  onExternalOpenChange?: (open: boolean) => void;
  /** Confirmed picks propagate to the app-wide current-lesson context. */
  onGlobalPick?: (pick: ChatLessonPick) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  // Only the grades/subjects this teacher picked on /setup-subjects are offered.
  const teacherScope = useTeacherScope();
  const { user } = useAuth();
  const [subjIdx, setSubjIdx] = useState(teacherScope.defaultScope.subjectIdx);
  const [gradeId, setGradeId] = useState(teacherScope.defaultIds.gradeId);
  const topic = currentTopic;
  // Draft topic while modal is open; only committed on confirm
  const [draftTopic, setDraftTopic] = useState('');
  const [draftSubjIdx, setDraftSubjIdx] = useState(subjIdx);
  const [draftGradeId, setDraftGradeId] = useState(gradeId);
  // The KB id of the lesson the teacher tapped, straight from the picker.
  // Kept because the title alone does not identify it again — see
  // `TopicSelectionDetail.lessonId`.
  const [draftLessonId, setDraftLessonId] = useState<string | null>(null);

  /**
   * Which of CONTEXT_SUBJECTS to actually show, for the grade drafted in this
   * sheet. The eight `/ai-tools` screens have always done this — they pass
   * `subjectsWithoutCurriculum(grade)` into PickerField, which drops the
   * masked options — but this sheet does not use PickerField and so offered
   * all eighteen against every grade. On Grade 8 that meant pills for
   * chemistry, physics, biology, earth science, geography, history and civic
   * education, none of which NCCD teaches as Grade 8 subjects; they are folded
   * into the combined Science and Social Studies books.
   *
   * These are indices INTO the canonical array, not a re-indexed list. The
   * array stays whole so `draftSubjIdx` keeps meaning what it meant — see
   * CLAUDE.md on picker positions being meaning-bearing. Only what renders is
   * filtered.
   */
  const visibleSubjIdxs = useMemo(
    () => CONTEXT_SUBJECTS
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => hasCurriculumForSubjectGrade(s.subjectId, draftGradeId) && teacherScope.isSubjectShown(s.subjectId, draftGradeId))
      .map(({ i }) => i),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- teacherScope is rebuilt every render
    [draftGradeId, teacherScope.subjectHiddenFor(draftGradeId).join()],
  );

  /**
   * Labels, resolved here rather than in CONTEXT_SUBJECTS: that array is built
   * once at module scope and so cannot know the grade, but a subject's name can
   * depend on it — Grade 6's creative-arts book has no music in it and must not
   * be offered under the combined name. Index-aligned with CONTEXT_SUBJECTS,
   * the same contract as visibleSubjIdxs above.
   */
  const subjectNames = useMemo(
    () => subjectPickerLabels(draftGradeId, lang as 'ar' | 'en'),
    [draftGradeId, lang],
  );

  // Changing grade can strand the current pick on a subject that grade does
  // not teach. Move to the first subject it does, rather than leaving a
  // selection the teacher can no longer see.
  useEffect(() => {
    if (visibleSubjIdxs.length > 0 && !visibleSubjIdxs.includes(draftSubjIdx)) {
      setDraftSubjIdx(visibleSubjIdxs[0]);
    }
  }, [visibleSubjIdxs, draftSubjIdx]);

  const subj = CONTEXT_SUBJECTS[draftSubjIdx];
  const isOpen = externalOpen ?? modalOpen;
  const setOpen = (v: boolean) => {
    if (onExternalOpenChange) onExternalOpenChange(v);
    else setModalOpen(v);
  };

  const openModal = () => {
    setDraftTopic(topic);
    setDraftSubjIdx(subjIdx);
    setDraftGradeId(gradeId);
    setDraftLessonId(null);
    setOpen(true);
  };

  useEffect(() => {
    if (externalOpen) {
      setDraftTopic(topic);
      setDraftSubjIdx(subjIdx);
      setDraftGradeId(gradeId);
      setDraftLessonId(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- drafts are seeded on open only
  }, [externalOpen]);

  const handleConfirm = () => {
    setSubjIdx(draftSubjIdx);
    setGradeId(draftGradeId);
    const pick: ChatLessonPick = {
      topic: draftTopic.trim(),
      subjectId: subj.subjectId,
      gradeId: draftGradeId,
      lessonId: draftLessonId,
    };
    onContextChange(draftTopic, pick);
    setOpen(false);
    if (pick.topic) {
      onGlobalPick?.(pick);
      onAsk(pick.topic, pick);
    }
  };

  const handleCancel = () => {
    setOpen(false);
  };

  const handleClear = () => {
    setSubjIdx(teacherScope.defaultScope.subjectIdx);
    setGradeId(teacherScope.defaultIds.gradeId);
    setDraftLessonId(null);
    onContextChange('');
  };

  return (
    <>
      {/* ── Compact pill shown in header (optional — CurrentLessonCard replaces it) ── */}
      {!hidePill ? (
      <View style={[ctxStyles.container, { borderTopColor: colors.border, backgroundColor: colors.card }]}>
        <View style={[ctxStyles.pillRow, { flexDirection: isRTL ? 'row-reverse' : 'row', paddingHorizontal: 16, paddingVertical: 8 }]}>
          <Pressable
            onPress={openModal}
            style={[ctxStyles.pill, {
              backgroundColor: topic ? colors.primary + '18' : colors.muted,
              borderColor: topic ? colors.primary + '50' : colors.border,
              flexDirection: isRTL ? 'row-reverse' : 'row',
              flex: 1,
            }]}
          >
            <Ionicons name="location-outline" size={14} color={topic ? colors.primary : colors.mutedForeground} />
            <Text
              numberOfLines={1}
              style={[ctxStyles.pillText, {
                color: topic ? colors.primary : colors.mutedForeground,
                fontFamily: topic ? 'ReadexPro_500Medium' : 'Almarai_400Regular',
                textAlign: isRTL ? 'right' : 'left',
                flex: 1,
              }]}
            >
              {topic ? `${t('currentlyTeaching')}: ${topic}` : t('setTeachingContext')}
            </Text>
            <Ionicons name="chevron-down" size={14} color={colors.mutedForeground} style={{ marginStart: 4 }} />
          </Pressable>
          {topic ? (
            <Pressable onPress={handleClear} hitSlop={8} style={ctxStyles.clearBtn}>
              <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
      </View>
      ) : null}

      {/* ── Full-screen Modal with scrollable picker + CTA ── */}
      <Modal
        visible={isOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={handleCancel}
      >
        <KeyboardSafeView>
        <View style={[ctxStyles.modal, { backgroundColor: colors.background }]}>
          {/* Modal header */}
          <View style={[ctxStyles.modalHeader, { borderBottomColor: colors.border, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Pressable onPress={handleCancel} hitSlop={10} style={ctxStyles.modalCancel}>
              <Text style={[ctxStyles.modalCancelText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
                {t('cancel')}
              </Text>
            </Pressable>
            <Text style={[ctxStyles.modalTitle, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold' }]}>
              {t('setTeachingContext')}
            </Text>
            <View style={{ width: 60 }} />
          </View>

          {/* Scrollable body */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={ctxStyles.modalBody}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Grade pills — only worth showing once there is a real choice. */}
            {CONTEXT_GRADES.filter(g => teacherScope.isGradeShown(g.id)).length > 1 ? (
              <>
                <Text style={[ctxStyles.modalSectionLabel, { color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', textAlign: isRTL ? 'right' : 'left' }]}>
                  {t('grade')}
                </Text>
                <View style={[ctxStyles.subjRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {CONTEXT_GRADES.filter(g => teacherScope.isGradeShown(g.id)).map(g => (
                    <Pressable
                      key={g.id}
                      onPress={() => {
                        // Changing grade invalidates the unit/lesson draft,
                        // same as changing subject does below.
                        setDraftGradeId(g.id);
                        setDraftTopic('');
                        setDraftLessonId(null);
                      }}
                      style={[ctxStyles.subjPill, {
                        backgroundColor: draftGradeId === g.id ? colors.primary : colors.muted,
                        borderRadius: 16,
                        borderWidth: 1.5,
                        borderColor: draftGradeId === g.id ? colors.primary : colors.controlBorder,
                      }]}
                    >
                      <Text style={[ctxStyles.subjText, {
                        color: draftGradeId === g.id ? colors.primaryForeground : colors.mutedForeground,
                        fontFamily: draftGradeId === g.id ? 'ReadexPro_600SemiBold' : 'Almarai_400Regular',
                      }]}>
                        {lang === 'ar' ? g.nameAr : g.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            {/* Subject pills */}
            <Text style={[ctxStyles.modalSectionLabel, { color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', textAlign: isRTL ? 'right' : 'left', marginTop: CONTEXT_GRADES.filter(g => teacherScope.isGradeShown(g.id)).length > 1 ? 18 : 0 }]}>
              {t('subject')}
            </Text>
            <View style={[ctxStyles.subjRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {visibleSubjIdxs.map(i => CONTEXT_SUBJECTS[i]).map((s, vi) => {
                const i = visibleSubjIdxs[vi];
                return (
                <Pressable
                  key={s.subjectId}
                  onPress={() => { setDraftSubjIdx(i); setDraftTopic(''); setDraftLessonId(null); }}
                  style={[ctxStyles.subjPill, {
                    backgroundColor: draftSubjIdx === i ? colors.primary : colors.muted,
                    borderRadius: 16,
                    borderWidth: 1.5,
                    borderColor: draftSubjIdx === i ? colors.primary : colors.controlBorder,
                  }]}
                >
                  <Text style={[ctxStyles.subjText, {
                    color: draftSubjIdx === i ? colors.primaryForeground : colors.mutedForeground,
                    fontFamily: draftSubjIdx === i ? 'ReadexPro_600SemiBold' : 'Almarai_400Regular',
                  }]}>
                    {subjectNames[i]}
                  </Text>
                </Pressable>
                );
              })}
            </View>

            {/* Where to go to widen the pills above: they are masked to the
                teacher's /setup-subjects choice, so a missing grade or subject
                otherwise looks like a bug. Teacher-only — nobody else has a scope. */}
            {isTeacherRole(user?.role) ? (
              <Text style={{
                marginTop: 14, fontSize: 12, lineHeight: 18, color: colors.mutedForeground,
                fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left',
              }}>
                {t('pickerScopeNote')}{' '}
                <Text
                  onPress={() => {
                    setOpen(false);
                    router.push({ pathname: '/setup-subjects', params: { mode: 'edit' } } as any);
                  }}
                  style={{ color: colors.primary, fontFamily: 'ReadexPro_600SemiBold', textDecorationLine: 'underline' }}
                >
                  {t('editTeachingTitle')}
                </Text>
              </Text>
            ) : null}

            {/* Topic selector — no section header here: TopicSelector renders its
                own «موضوع الدرس» label, so one field carried two labels. The
                wrapper keeps the 18px gap the removed header used to provide. */}
            <View style={{ marginTop: 18 }}>
              <TopicSelector
                subjectId={subj.subjectId}
                gradeId={draftGradeId}
                value={draftTopic}
                onChange={setDraftTopic}
                onSelectionDetail={d => setDraftLessonId(d.lessonId)}
                lang={lang}
                isRTL={isRTL}
                colors={colors}
                accent={colors.primary}
                t={t}
              />
            </View>
          </ScrollView>

          {/* CTA at bottom */}
          <View style={[ctxStyles.modalFooter, { borderTopColor: colors.border, backgroundColor: colors.card }]}>
            <Pressable
              onPress={handleConfirm}
              disabled={!draftTopic.trim()}
              style={({ pressed }) => [
                ctxStyles.askBtn,
                {
                  backgroundColor: draftTopic.trim() ? colors.primary : colors.muted,
                  borderRadius: colors.radius,
                  opacity: pressed ? 0.85 : 1,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              {/* With the chat off the pick goes nowhere near it, so neither the icon nor the English says chat. */}
              <Ionicons name={IQRA_CHAT_ENABLED ? 'chatbubble-ellipses-outline' : 'checkmark-outline'} size={20} color={draftTopic.trim() ? colors.primaryForeground : colors.mutedForeground} />
              <Text style={[ctxStyles.askBtnText, {
                color: draftTopic.trim() ? colors.primaryForeground : colors.mutedForeground,
                fontFamily: 'ReadexPro_700Bold',
              }]}>
                {draftTopic.trim()
                  ? (lang === 'ar'
                    ? `ابدأ التحضير: ${draftTopic}`
                    : IQRA_CHAT_ENABLED ? `Ask Iqrra about: ${draftTopic}` : `Start preparing: ${draftTopic}`)
                  : (lang === 'ar' ? 'اختر الدرس أولاً' : 'Select a lesson first')}
              </Text>
            </Pressable>
          </View>
        </View>
        </KeyboardSafeView>
      </Modal>
    </>
  );
}

// ─── Message Bubble ───────────────────────────────────────────────────────────
// Subject label map for clarification chips
const SUBJECT_ICONS: Record<string, string> = { mathematics: '📐', chemistry: '🧪' };
const SUBJECT_LABELS: Record<string, { ar: string; en: string; icon: string }> = Object.fromEntries(
  getPickerSubjects().map(s => [s.id, { ar: s.nameAr, en: s.name, icon: SUBJECT_ICONS[s.id] ?? '📘' }]),
);

/** Compact guided preparation checklist — Demo Mode, session-only. */
function LessonPrepProgressCard({
  progress,
  colors,
  isRTL,
}: {
  progress: PrepProgressView;
  colors: any;
  isRTL: boolean;
}) {
  if (progress.allReady) {
    return (
      <View
        style={[
          prepStyles.card,
          { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
        ]}
      >
        <Text
          style={[
            prepStyles.readyText,
            { textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' },
          ]}
        >
          {isRTL ? '🎉 الدرس جاهز للتدريس.' : '🎉 The lesson is ready to teach.'}
        </Text>
        {progress.recommendation ? (
          <Text
            style={[
              prepStyles.recommend,
              { color: colors.mutedForeground, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' },
            ]}
          >
            {progress.recommendation}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View
      style={[
        prepStyles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <Text
        style={[
          prepStyles.heading,
          { color: colors.foreground, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' },
        ]}
      >
        {isRTL ? 'ما أنجزناه:' : 'Completed:'}
      </Text>
      {progress.done.map(item => (
        <View key={item.id} style={[prepStyles.lineRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="checkmark-circle" size={ICON.md} color={colors.success} />
          <Text
            style={[
              prepStyles.line,
              { flex: 1, color: colors.foreground, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' },
            ]}
          >
            {item.label}
          </Text>
        </View>
      ))}
      {progress.remaining.length > 0 ? (
        <>
          <Text
            style={[
              prepStyles.heading,
              {
                color: colors.foreground,
                marginTop: 8,
                textAlign: isRTL ? 'right' : 'left',
                writingDirection: isRTL ? 'rtl' : 'ltr',
              },
            ]}
          >
            {isRTL ? 'ما تبقّى للدرس:' : 'Still needed for the lesson:'}
          </Text>
          {progress.remaining.map(item => (
            <View key={item.id} style={[prepStyles.lineRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Ionicons name="ellipse-outline" size={ICON.md} color={colors.mutedForeground} />
              <Text
                style={[
                  prepStyles.line,
                  { flex: 1, color: colors.mutedForeground, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' },
                ]}
              >
                {item.label}
              </Text>
            </View>
          ))}
        </>
      ) : null}
      {progress.recommendation ? (
        <Text
          style={[
            prepStyles.recommend,
            { color: colors.primary, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' },
          ]}
        >
          {progress.recommendation}
        </Text>
      ) : null}
    </View>
  );
}

const prepStyles = StyleSheet.create({
  card: {
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  heading: {
    fontFamily: 'ReadexPro_600SemiBold',
    fontSize: 12,
    marginBottom: 2,
  },
  lineRow: { alignItems: 'center', gap: 6 },
  line: {
    fontFamily: 'Almarai_400Regular',
    fontSize: 13,
    lineHeight: 20,
  },
  recommend: {
    fontFamily: 'ReadexPro_500Medium',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  readyText: {
    fontFamily: 'ReadexPro_700Bold',
    fontSize: 13,
    color: '#047857',
    lineHeight: 20,
  },
});

function MessageBubble({
  message, colors, isRTL, onLongPress, onClarifySubject, onClarifyLesson, onPedagogicalClarify, onPlacePress, prepProgress,
  introName, introColor, introPitch, introActions, introBoard, onEditArtifact, onCopy, onExport,
  onSaveMaterial, onAddToClass, onPresentMaterial, onOpenCanvas, onCanvas, busyMaterial,
  copyLabel, exportLabel, t,
}: {
  message: Message; colors: any; isRTL: boolean;
  onLongPress?: (text: string) => void;
  onClarifySubject?: (originalQuery: string, subjectId: string) => void;
  onClarifyLesson?: (originalQuery: string, lessonId: string) => void;
  onPedagogicalClarify?: (originalQuery: string, option: ClarificationOption) => void;
  onPlacePress?: (place: EphemeralSuggestion) => void;
  /** Live session prep progress — shown under the latest meaningful reply. */
  prepProgress?: PrepProgressView | null;
  /** Assistant identity, shown on the opening turn only. */
  introName?: string;
  /** The heading's colour: the lesson's subject, already readable on the page. Brand teal when absent. */
  introColor?: string;
  introPitch?: string;
  /** Starting actions, rendered under the pitch on the opening turn only. */
  introActions?: React.ReactNode;
  /**
   * The lesson's readiness board, on the opening turn only.
   *
   * A phone's empty chat was a logo, a pitch line and two chips over ~400px of
   * nothing — the same dead space the desktop landing had, just narrower. The
   * board puts the question a teacher actually arrives with ("what is still
   * missing for third period?") in that space, without a sixth tab: five rows
   * at 375px is the one thing a phone shows better than a laptop.
   */
  introBoard?: React.ReactNode;
  /** Commits a change to this message's structured material. */
  onEditArtifact?: (messageId: string, next: ChatArtifactData) => void;
  /** Both take the whole message: what is copied is not always what is shown. */
  onCopy?: (message: Message) => void;
  onExport?: (message: Message) => void;
  /**
   * The three things the tool screens offer once a material exists. Passed
   * only for messages that carry one — a plain answer has nothing to save,
   * file or project.
   */
  onSaveMaterial?: (message: Message) => void;
  onAddToClass?: (message: Message) => void;
  onPresentMaterial?: (message: Message) => void;
  /**
   * Desktop only: put this material back on the canvas. The canvas opens by
   * itself when a material is generated, so this is for the one scrolled
   * three answers back — without it, re-reading an earlier worksheet full-size
   * meant regenerating it.
   */
  onOpenCanvas?: (message: Message) => void;
  /**
   * This message's material is already on the canvas, so the bubble drops the
   * document and keeps only what was actually said about it. Without this the
   * plan is on screen twice — once full-size, once in a 430px column.
   */
  onCanvas?: boolean;
  /** Save / present in flight for this message — both are round trips. */
  busyMaterial?: boolean;
  copyLabel?: string;
  exportLabel?: string;
  t: (k: any, ...a: any[]) => string;
}) {
  const isUser = message.role === 'user';
  const timeLabel = message.timestamp.toLocaleTimeString(isRTL ? AR_LATIN : undefined, { hour: '2-digit', minute: '2-digit' });
  // Only the intro reads this: at 64px with 14px copy it sat in a desktop
  // window like a phone screenshot dropped into the middle of the page.
  const isWide = useViewportWidth() >= DESKTOP_BREAKPOINT;

  if (isUser) {
    // User bubbles always sit on the trailing edge (right) — ChatGPT/WhatsApp style.
    // Do NOT flip justifyContent for RTL (that was pinning bubbles to the far left).
    return (
      <View style={styles.rowUser}>
        <View style={[styles.bubbleUser, { backgroundColor: colors.primary, borderRadius: 18 }]}>
          {message.attachments && message.attachments.length > 0 ? (
            <View style={[styles.attachList, isRTL && { alignItems: 'flex-end' }]}>
              {message.attachments.map(a => (
                <View
                  key={a.id}
                  style={[styles.attachChip, { backgroundColor: 'rgba(255,255,255,0.18)' }]}
                >
                  <Ionicons
                    name={a.kind === 'image' ? 'image-outline' : 'document-outline'}
                    size={14}
                    color={colors.primaryForeground}
                  />
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_500Medium', fontSize: 12, maxWidth: 180 }}
                  >
                    {a.name}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {message.text ? (
            <Text style={[styles.bubbleText, { color: colors.primaryForeground, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }]}>
              {message.text}
            </Text>
          ) : null}
          <Text style={[styles.timestamp, { color: 'rgba(255,255,255,0.95)', textAlign: isRTL ? 'left' : 'right' }]}>
            {timeLabel}
          </Text>
        </View>
      </View>
    );
  }

  /**
   * The opening turn is an introduction, not a remark.
   *
   * It used to arrive as an ordinary assistant bubble, which put the first
   * thing a teacher ever reads inside the same container as every later reply,
   * and gave the assistant no face, no name and no stated purpose. As a centred
   * intro it does the job an empty state is for: say who this is, say what it
   * can do, then get out of the way. It sits at the top of the thread, so it
   * scrolls off on its own once a real conversation starts.
   */
  if (message.id === 'welcome' && !isWide) {
    /*
      Phone: the header right above already carries the mark and «إقرأ», so
      a 64px tile and «مساعد إقرأ» under it said the name twice before the
      teacher reached anything they could do. One line of purpose, then the
      readiness board — which is the thing to do.
    */
    return (
      <View style={styles.introCompact}>
        <Text
          style={[
            styles.introCompactText,
            {
              color: colors.foreground,
              fontFamily: 'ReadexPro_600SemiBold',
              textAlign: isRTL ? 'right' : 'left',
              writingDirection: isRTL ? 'rtl' : 'ltr',
            },
          ]}
        >
          {introPitch}
        </Text>
        {introBoard}
        {introActions}
      </View>
    );
  }

  if (message.id === 'welcome') {
    return (
      <View style={[styles.intro, isWide && styles.introWide]}>
        <IqraaMark size={isWide ? 84 : 64} tone="soft" />
        <Text numberOfLines={2} style={[styles.introName, isWide && styles.introNameWide, { color: introColor ?? colors.primary, fontFamily: 'ReadexPro_700Bold' }]}>
          {introName}
        </Text>
        <Text
          style={[
            styles.introPitch,
            isWide && styles.introPitchWide,
            {
              color: colors.mutedForeground,
              fontFamily: 'Almarai_400Regular',
              writingDirection: isRTL ? 'rtl' : 'ltr',
            },
          ]}
        >
          {introPitch}
        </Text>
        {introBoard}
        {introActions}
      </View>
    );
  }

  // Assistant — avatar + bubble only. Tool shortcuts live in the composer (ephemeral).
  // A lesson plan is a document, so show it as one. The prose around it — the
  // lead-in and the next-step line — still reads as conversation.
  const planData =
    message.artifactData?.kind === 'lesson-plan' ? message.artifactData : null;
  /** The document renders in the thread only while the canvas is not showing it. */
  const inlinePlan = onCanvas ? null : planData;
  const infographic =
    message.artifactData?.kind === 'infographic' ? message.artifactData.infographic : null;
  // The document reads in its own language — an English lesson's plan is
  // English inside an Arabic chat.
  const docLang = message.artifactMeta?.lang;
  const docRTL = docLang ? docLang === 'ar' : isRTL;
  const docT = docLang ? getT(docLang) : t;

  // A rendered document replaces the formatted text it was built from. Showing
  // both put the whole lesson plan on screen twice — once editable, once as the
  // wall of separators the exporter produces.
  const lines = (planData || infographic || onCanvas ? (message.artifactProse ?? message.text) : message.text).split('\n');

  /**
   * The row under the bubble.
   *
   * Copy and export are for any answer long enough to be worth keeping. The
   * other three exist only when the turn produced an actual material, and they
   * are the same three the tool screens end with — save it, file it under a
   * class, put it on the screen. They lead the row and carry the accent colour
   * because they are the next step; copy and export stay muted behind them.
   */
  const artifact = message.artifactData;
  // An infographic has copy and export only — see `canSaveArtifact`.
  const canAct = Boolean(artifact && message.artifactMeta && canSaveArtifact(artifact));
  const messageActions: {
    key: string;
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    color: string;
    disabled?: boolean;
    onPress: () => void;
  }[] = [];

  if (canAct && onOpenCanvas && !onCanvas) {
    messageActions.push({
      key: 'canvas',
      icon: 'expand-outline',
      label: t('canvasOpen'),
      color: colors.primary,
      onPress: () => onOpenCanvas(message),
    });
  }
  if (canAct && onSaveMaterial) {
    const saved = Boolean(message.savedMaterialId);
    messageActions.push({
      key: 'save',
      icon: saved ? 'checkmark-circle' : 'bookmark-outline',
      label: saved ? t('iqraSavedMaterial') : t('iqraSaveMaterial'),
      color: colors.primary,
      disabled: busyMaterial,
      onPress: () => onSaveMaterial(message),
    });
  }
  if (canAct && onAddToClass) {
    messageActions.push({
      key: 'class',
      icon: 'people-outline',
      label: t('iqraAddToClass'),
      color: colors.primary,
      disabled: busyMaterial,
      onPress: () => onAddToClass(message),
    });
  }
  if (canAct && onPresentMaterial && artifact && canPresentArtifact(artifact)) {
    messageActions.push({
      key: 'present',
      icon: 'tv-outline',
      label: t('iqraPresentMaterial'),
      color: '#0369A1',
      disabled: busyMaterial,
      onPress: () => onPresentMaterial(message),
    });
  }
  // Not under an answer about the app: a how-to is not a document to file, and
  // «تصدير» under «where is Settings» offers to export a sentence.
  if (onCopy && onExport && !message.appHelp && !message.toolAsk
    && (canAct || infographic || message.text.trim().length > 60)) {
    messageActions.push(
      {
        key: 'copy',
        icon: 'copy-outline',
        label: copyLabel ?? '',
        color: colors.mutedForeground,
        onPress: () => onCopy(message),
      },
      {
        key: 'export',
        icon: 'share-outline',
        label: exportLabel ?? '',
        color: colors.mutedForeground,
        onPress: () => onExport(message),
      },
    );
  }

  return (
    <View style={[styles.rowAssistant, isRTL && styles.rowAssistantRTL]}>
      <IqraaMark size={34} tone="soft" style={styles.avatar} />
      <View style={{ flex: 1, maxWidth: '82%' }}>
        <Pressable
          onLongPress={() => onLongPress?.(message.text)}
          delayLongPress={500}
          style={[styles.bubbleAssistant, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: 18 }]}
        >
          {inlinePlan ? (
            <View style={{ marginBottom: 8 }}>
              <LessonPlanView
                plan={inlinePlan.plan}
                colors={colors}
                isRTL={docRTL}
                t={docT}
                accent={colors.primary}
                onEdit={
                  onEditArtifact
                    ? (field, value) =>
                        onEditArtifact(message.id, {
                          kind: 'lesson-plan',
                          plan: { ...inlinePlan.plan, [field]: value },
                        })
                    : undefined
                }
              />
            </View>
          ) : null}
          {infographic ? (
            <View style={{ marginBottom: 8 }}>
              <InfographicView data={infographic} colors={colors} isRTL={docRTL} />
            </View>
          ) : null}
          {lines.map((line, i) => {
            if (!line.trim()) return <View key={i} style={{ height: 6 }} />;
            const isBold = line.startsWith('**') && line.includes('**');
            if (isBold) {
              const clean = line.replace(/\*\*/g, '');
              return (
                <Text key={i} style={[styles.bubbleBold, { color: colors.foreground, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }]}>
                  {isolateForeignRuns(clean)}
                </Text>
              );
            }
            if (line.startsWith('•')) {
              const text = line.substring(1).trim();
              const parts = text.split('**');
              // A bullet mixing **bold** spans with math is rare enough that
              // falling back to plain inline text (as before) beats trying to
              // nest MathText's Views inside a Text run, which RN doesn't
              // support. Math-only bullets (the common case — a rule or a
              // worked step) get the real layout.
              if (parts.length === 1 && hasRenderableMath(text)) {
                return (
                  <View key={i} style={[styles.bulletRow, isRTL && { flexDirection: 'row-reverse' }]}>
                    <Text style={[{ color: colors.primary, marginTop: 2 }, isRTL ? { marginLeft: 6 } : { marginRight: 6 }]}>•</Text>
                    <View style={{ flex: 1 }}>
                      <MathParagraph
                        text={text}
                        style={{ fontSize: styles.bubbleText.fontSize, lineHeight: styles.bubbleText.lineHeight, color: colors.foreground, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }}
                        isRTL={isRTL}
                      />
                    </View>
                  </View>
                );
              }
              return (
                <View key={i} style={[styles.bulletRow, isRTL && { flexDirection: 'row-reverse' }]}>
                  <Text style={[{ color: colors.primary, marginTop: 2 }, isRTL ? { marginLeft: 6 } : { marginRight: 6 }]}>•</Text>
                  <Text style={[styles.bubbleText, { color: colors.foreground, flex: 1, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }]}>
                    {parts.map((p, pi) =>
                      pi % 2 === 1
                        ? <Text key={pi} style={{ fontFamily: 'ReadexPro_600SemiBold' }}>{isolateForeignRuns(p)}</Text>
                        : isolateForeignRuns(p)
                    )}
                  </Text>
                </View>
              );
            }
            if (line.startsWith('📚') || line.startsWith('📖')) {
              return (
                <Text key={i} style={[styles.sourceText, { color: colors.mutedForeground, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }]}>
                  {isolateForeignRuns(line)}
                </Text>
              );
            }
            if (isLatinProseLine(line)) {
              // A link or an English credit: right-to-left layout reordered it.
              return (
                <Text key={i} style={[styles.bubbleText, { color: colors.foreground, textAlign: isRTL ? 'right' : 'left', writingDirection: 'ltr' }]}>
                  {line}
                </Text>
              );
            }
            return (
              <MathParagraph
                key={i}
                text={line}
                style={{ fontSize: styles.bubbleText.fontSize, lineHeight: styles.bubbleText.lineHeight, color: colors.foreground, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }}
                isRTL={isRTL}
              />
            );
          })}
          <Text style={[styles.timestamp, { color: colors.mutedForeground, textAlign: isRTL ? 'left' : 'right' }]}>
            {timeLabel}
          </Text>
        </Pressable>

        {messageActions.length > 0 ? (
          <View style={[styles.msgActions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {messageActions.map(action => (
              <Pressable
                key={action.key}
                onPress={action.onPress}
                disabled={action.disabled}
                hitSlop={6}
                style={({ pressed }) => [
                  styles.msgActionBtn,
                  {
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    opacity: action.disabled ? 0.45 : pressed ? 0.6 : 1,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={action.label}
              >
                <Ionicons name={action.icon} size={14} color={action.color} />
                <Text style={[styles.msgActionText, { color: action.color }]}>{action.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Clarification choices only — these are part of the dialogue turn, not tool launchers */}
        {message.clarificationSubjects && message.clarificationSubjects.length > 0 && (
          <View style={[styles.suggestionChipsRow, isRTL && { flexDirection: 'row-reverse' }]}>
            {message.clarificationSubjects.map((subjectId) => {
              const labels = SUBJECT_LABELS[subjectId];
              if (!labels) return null;
              const label = `${labels.icon} ${isRTL ? labels.ar : labels.en}`;
              return (
                <Pressable
                  key={subjectId}
                  onPress={() => onClarifySubject?.(message.clarificationQuery!, subjectId)}
                  style={({ pressed }) => [
                    styles.suggestionChip,
                    {
                      backgroundColor: colors.primary + '18',
                      borderColor: colors.primary + '70',
                      opacity: pressed ? 0.7 : 1,
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                    },
                  ]}
                >
                  <Text style={[styles.suggestionChipText, { color: colors.primary, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
        {message.clarificationLessons && message.clarificationLessons.length > 0 && (
          <View style={[styles.suggestionChipsRow, isRTL && { flexDirection: 'row-reverse' }]}>
            {message.clarificationLessons.map(candidate => (
              <Pressable
                key={candidate.id}
                onPress={() => onClarifyLesson?.(message.clarificationQuery ?? '', candidate.id)}
                style={({ pressed }) => [
                  styles.suggestionChip,
                  {
                    backgroundColor: colors.primary + '18',
                    borderColor: colors.primary + '70',
                    opacity: pressed ? 0.7 : 1,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                  },
                ]}
              >
                <Text style={[styles.suggestionChipText, { color: colors.primary, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }]}>
                  {candidate.title}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        {/* Solid, inside the reply: as a pale chip down by the composer the
            button read as decoration and teachers did not see it. */}
        {message.placeLinks && message.placeLinks.length > 0 && (
          <View style={[styles.suggestionChipsRow, isRTL && { flexDirection: 'row-reverse' }]}>
            {message.placeLinks.map(place => (
              <Pressable
                key={place.id}
                onPress={() => onPlacePress?.(place)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.suggestionChip,
                  {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                    opacity: pressed ? 0.85 : 1,
                    paddingHorizontal: 16,
                    paddingVertical: 9,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    alignItems: 'center',
                    gap: 6,
                  },
                ]}
              >
                <Text style={[styles.suggestionChipText, { color: colors.primaryForeground || '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }]}>
                  {place.label}
                </Text>
                <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={14} color={colors.primaryForeground || '#fff'} />
              </Pressable>
            ))}
          </View>
        )}
        {message.pedagogicalClarification && message.pedagogicalClarification.length > 0 && (
          <View style={[styles.suggestionChipsRow, isRTL && { flexDirection: 'row-reverse' }]}>
            {message.pedagogicalClarification.map(option => (
              <Pressable
                key={option.id}
                onPress={() => onPedagogicalClarify?.(message.clarificationQuery ?? '', option)}
                style={({ pressed }) => [
                  styles.suggestionChip,
                  {
                    backgroundColor: colors.primary + '18',
                    borderColor: colors.primary + '70',
                    opacity: pressed ? 0.7 : 1,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                  },
                ]}
              >
                <Text style={[styles.suggestionChipText, { color: colors.primary, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }]}>
                  {isRTL ? option.labelAr : option.labelEn}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {prepProgress && message.showLessonPrep ? (
          <LessonPrepProgressCard progress={prepProgress} colors={colors} isRTL={isRTL} />
        ) : null}
      </View>
    </View>
  );
}

// ─── Main Screen ─────────────────────────────────────────────────────────────
export default function IqraScreen() {
  // A build-time constant, so the same component renders for the life of the app.
  return IQRA_CHAT_ENABLED ? <IqraChatScreen /> : <LessonPickerOnlyScreen />;
}

/**
 * What `/iqra` is while the chat is off (`IQRA_CHAT_ENABLED` in
 * services/features.ts): the change-lesson sheet and nothing else. The lesson
 * bar, Today and ⌘K still open it here with `openLessonPicker`, so switching
 * lessons keeps working; once the sheet closes, picked or dismissed, the
 * teacher goes back where they came from (`returnTo`, else Today). Anything
 * else that lands on this route — an old link, a notification — is sent to
 * Today, so no one reaches the chat.
 */
function LessonPickerOnlyScreen() {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const params = useLocalSearchParams<{ openLessonPicker?: string; returnTo?: string }>();
  const [open, setOpen] = useState(false);
  const returnTo = useRef('/');

  useEffect(() => {
    if (!params.openLessonPicker) {
      router.navigate('/' as never);
      return;
    }
    // Only a same-app path, and never this route itself (that would be a loop).
    const to = params.returnTo;
    returnTo.current =
      to && to.startsWith('/') && !to.startsWith('//') && !to.includes('\\') && !isTabActive(to, 'iqra') ? to : '/';
    setOpen(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the nonce; returnTo rides with it
  }, [params.openLessonPicker]);

  const onOpenChange = useCallback((next: boolean) => {
    setOpen(next);
    if (!next) router.navigate(returnTo.current as never);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ContextBanner
        colors={colors}
        isRTL={isRTL}
        lang={lang as 'ar' | 'en'}
        t={t}
        currentTopic=""
        hidePill
        externalOpen={open}
        onExternalOpenChange={onOpenChange}
        // The app-wide lesson: the lesson bar, Today and the tools follow it.
        onGlobalPick={(pick) => {
          void saveLessonPick({
            topic: pick.topic,
            unitOrder: null,
            subjectId: pick.subjectId,
            gradeId: pick.gradeId,
            lessonId: pick.lessonId,
          });
        }}
        onContextChange={() => {}}
        onAsk={() => {}}
      />
    </View>
  );
}

function IqraChatScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useSafeTabBarHeight();
  const keyboardVisible = useKeyboardVisible();
  const { t, lang, isRTL } = useLanguage();
  const { user } = useAuth();
  const { isSubjectShown } = useTeacherScope();
  const params = useLocalSearchParams<{
    initialMessage?: string;
    lessonId?: string;
    subjectColor?: string;
    resourceId?: string;
    /**
     * Nonce, set per tap by the lesson page. The effect below keys off param
     * *strings*, so pushing this route twice with byte-identical params never
     * re-fired it — tapping the same shelf row a second time was dead, which
     * looked exactly like the icon doing nothing.
     */
    askId?: string;
    /** Nonce from the tab bar's GlobalLessonBar — see askId above for why. */
    openLessonPicker?: string;
    /**
     * Where the opener wants the teacher back once the picker closes (picked
     * or dismissed). Today and the lesson bar set it: the chat is not in the
     * phone tab bar, so without it a teacher who only wanted to change the
     * lesson is left in a chat with no tab highlighted.
     */
    returnTo?: string;
  }>();

  const mode: Mode = 'teacher';
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const composerRef = useRef<TextInput>(null);
  const [isThinking, setIsThinking] = useState(false);
  /**
   * The assistant bubble being filled by a streamed reply, if any. While set
   * the thinking footer is hidden — the bubble is the progress indicator.
   */
  const [streamingId, setStreamingId] = useState<string | null>(null);
  /** Stop is offered only while a remote reply can be stopped. */
  const [canStop, setCanStop] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [teachingCtx, setTeachingCtx] = useState('');
  // The lesson id that came with `teachingCtx`, when the sheet supplied one.
  // Without it the retrieval below re-derived the lesson from the topic
  // string and could seat a neighbouring lesson at the top of the results.
  const [teachingCtxLessonId, setTeachingCtxLessonId] = useState<string | null>(null);
  /**
   * The subject and grade behind `teachingCtx`, when the pick carried them.
   * A free-typed topic and an uploaded document have no KB lesson to name a
   * book, and chat's generator used to fall back to الرياضيات for both; this
   * is what names the request instead. See `resolveArtifactScope`.
   */
  const [teachingCtxScope, setTeachingCtxScope] = useState<ArtifactScope | null>(null);
  /** Latest `teachingCtx`, readable from async callbacks without a re-render. */
  const teachingCtxRef = useRef(teachingCtx);
  /** Session memory for collaborative Demo Mode chat (active lesson + prior asks). */
  const [sessionMemory, setSessionMemory] = useState<ChatSessionMemory>(() =>
    seedDefaultLessonMemory(emptyChatSessionMemory(), defaultLessonIdFor(user?.teachingAssignments)),
  );
  const [sessionDocs, setSessionDocs] = useState<SessionDocument[]>(() => getSessionDocuments());
  /** Composer-only shortcuts — cleared as soon as the teacher taps one or sends a message. */
  const [ephemeralSuggestions, setEphemeralSuggestions] = useState<EphemeralSuggestion[]>([]);
  /** Status line while the assistant is working (lesson plan vs generic). */
  const [thinkingLabel, setThinkingLabel] = useState('');
  /**
   * Collapsed by default. Expanded, the lesson card ran to about a third of a
   * phone screen above a conversation that had not started — the same weight
   * the header just shed. One line states the lesson and its prep count; the
   * breadcrumb, Change Lesson and the resource chips are one tap away.
   */
  const [lessonCardCollapsed, setLessonCardCollapsed] = useState(true);
  const [startingClass, setStartingClass] = useState(false);
  const [startClassError, setStartClassError] = useState('');
  const [startClassNote, setStartClassNote] = useState(false);
  const [changeLessonOpen, setChangeLessonOpen] = useState(false);
  /** Set only while a picker opened by the `openLessonPicker` param is up; an in-chat open leaves it null. */
  const pickerReturnTo = useRef<string | null>(null);
  /** True for the same tick as a returnTo close: the picker's confirm then calls onAsk, whose overview would land in a chat the teacher has just left. */
  const skipNextAsk = useRef(false);
  const onPickerOpenChange = useCallback((open: boolean) => {
    setChangeLessonOpen(open);
    const to = pickerReturnTo.current;
    if (open || !to) return;
    pickerReturnTo.current = null; // consumed: a later in-chat open must not bounce
    skipNextAsk.current = true;
    setTimeout(() => { skipNextAsk.current = false; }, 0); // a dismiss calls no onAsk; never let the flag outlive this tick
    router.navigate(to as never);
  }, []);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const newTools = useNewTools();
  /**
   * The message whose material is on the canvas, or null for a plain thread.
   * A message id rather than a copy of the material: the message is the single
   * copy every other action reads, so an edit made on the canvas is the same
   * edit save, export and "start class" see.
   */
  const [canvasMessageId, setCanvasMessageId] = useState<string | null>(null);
  /**
   * Saved materials, for the readiness board in the empty state. Only loaded
   * where the board is shown (phone / narrow web) — on desktop this screen is
   * the conversation and the workspace home owns the board.
   */
  const [prepMaterials, setPrepMaterials] = useState<SavedMaterial[]>([]);
  /** For the board's «جاهزة · أمس · العاشر أ» — which class a material is filed under. */
  const [prepClasses, setPrepClasses] = useState<ClassGroup[]>([]);
  // What a new teacher still has to set up before the lesson card can follow
  // their week: null until known, so the card never flashes on a slow load.
  const [setupNeed, setSetupNeed] = useState<'class' | 'timetable' | null>(null);
  /** «الحصة القادمة · العاشر ب · 10:15» when the chat's lesson came from the timetable. */
  const [periodLine, setPeriodLine] = useState('');
  const [exportText, setExportText] = useState('');
  const [exportVisible, setExportVisible] = useState(false);
  /**
   * The quiz or worksheet behind an export, when the message holds one. Each
   * exports as a paper (`quizExports` / `worksheetExports`) in the copy picked
   * in the menu, rather than as `exportText` — which always carried the key.
   */
  const [exportDoc, setExportDoc] = useState<(
    | { kind: 'quiz'; quiz: Extract<ChatArtifactData, { kind: 'quiz' }>['quiz'] }
    | { kind: 'worksheet'; worksheet: Extract<ChatArtifactData, { kind: 'worksheet' }>['worksheet'] }
  ) & {
    title: string;
    meta: { subject: string; grade: string };
    isAr: boolean;
  } | null>(null);
  const [exportCopy, setExportCopy] = useState<QuizCopy>('student');
  const [printStyle, setPrintStyle] = usePrintStyle();
  /**
   * Workspace id waiting for a class, or null. Set right after a material's
   * first save — the same "which class is this for?" moment the tool screens
   * have, and the reason the sheet is opened on an id rather than on a message.
   */
  const [classPromptFor, setClassPromptFor] = useState<string | null>(null);
  /**
   * The class that material is already in, so the sheet opens on its current
   * answer rather than asking from scratch. Null means unfiled — which is also
   * what a class deleted since is resolved to, rather than a stale name.
   */
  const [classPromptCurrent, setClassPromptCurrent] = useState<string | null>(null);
  /** Message whose save is in flight — its action row is disabled meanwhile. */
  const [materialBusyId, setMaterialBusyId] = useState<string | null>(null);
  const [loadingPDF, setLoadingPDF] = useState(false);
  const [loadingWord, setLoadingWord] = useState(false);
  // Deep-link state: curriculum lesson to surface as "Open lesson" chip
  const [deepLinkLessonId, setDeepLinkLessonId] = useState<string | null>(params.lessonId ?? null);
  const [deepLinkColor, setDeepLinkColor] = useState<string | null>(params.subjectColor ?? null);
  /**
   * The send a deep link is asking for, or null. Holds the whole resolved
   * `DeepLinkSend` rather than just the text: the lesson and the shelf document
   * have to reach `sendMessage` as arguments, and reading them back off
   * `deepLinkLessonId` would race the clear this same function does for the
   * "Open lesson" chip.
   */
  const [autoSendPending, setAutoSendPending] = useState<DeepLinkSend | null>(
    () => resolveDeepLinkSend(params),
  );
  const listRef = useRef<FlatList>(null);
  /** Guards duplicate sends without relying on a stale useCallback closure. */
  const thinkingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  // True while the last thing IQRA said was the clarify question. Answering it
  // with something the router still cannot classify must not re-ask it.
  const awaitingClarifyRef = useRef(false);
  /** موادي and «غير مطلوب» for the card's lesson, read by `sendMessage` for its follow-ups. */
  const prepForChipsRef = useRef<{ lessonId?: string; saved?: string[]; skipped?: string[] }>({});
  // The ask behind a "which lesson?" / "what topic?" reply, so the teacher's
  // answer («الصف العاشر», a lesson title, a chip) joins it instead of
  // arriving as a message of its own — see `mergeScopeReply`.
  const pendingScopeAskRef = useRef<string | null>(null);
  // The lessons that "which lesson?" offered, so «الثاني» picks the second.
  const pendingScopeLessonIdsRef = useRef<string[]>([]);

  const showToast = (msg: string) => { setToastMsg(msg); setToastVisible(true); };

  /*
    On focus rather than on mount: the board's whole job is to say what is
    missing, and the way a teacher fixes that is to leave for a generator
    screen and come back. Mount-only would show them "missing" for the
    worksheet they just made.
  */
  const loadPrepMaterials = useCallback(() => {
    getAllItems().then(setPrepMaterials).catch(() => {});
    listClasses()
      .then(list => {
        setPrepClasses(list);
        if (list.length === 0) { setSetupNeed('class'); return; }
        // Same rule as the desktop Today nudge: a timetable step only once
        // there is a class to put in it.
        return loadTimetable().then(tt => setSetupNeed(tt?.setup?.step === 'timetable' ? 'timetable' : null));
      })
      .catch(() => {});
  }, []);
  useFocusEffect(useCallback(() => { loadPrepMaterials(); }, [loadPrepMaterials]));

  /** Centred column on desktop web; full-bleed on phones. */
  const centered = { width: '100%' as const, maxWidth: CHAT_MAX_WIDTH, alignSelf: 'center' as const };

  /**
   * Desktop web gets app chrome, not a stretched phone: the brand moves to the
   * nav rail, the surviving bands lose their full-bleed backgrounds, and the
   * composer becomes a card floating on the page ground instead of a strip
   * welded to the window edge.
   */
  const viewportW = useViewportWidth();
  const isDesktop = Platform.OS === 'web' && viewportW >= DESKTOP_BREAKPOINT;

  /*
    The web composer is a <textarea> that react-native-web leaves two rows tall
    and never resizes: the empty field kept its placeholder on the top row with
    the buttons level with the empty one below. One row while empty, and it
    follows what is typed; a native build already grows its own input and the
    ref there has no `style` to write to (`fitTextareaHeight` does nothing).
    Re-fitted when the window width changes too, as a line may wrap differently,
    and once the web fonts are in: the first fit runs before Almarai loads, and a
    placeholder that wraps in the real font left a clipped second line in a field
    measured with the fallback one.
  */
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const fit = () =>
      fitTextareaHeight(composerRef.current as unknown as Parameters<typeof fitTextareaHeight>[0]);
    fit();
    let live = true;
    (globalThis as { document?: { fonts?: { ready: Promise<unknown> } } }).document?.fonts?.ready
      .then(() => { if (live) fit(); })
      .catch(() => {});
    return () => { live = false; };
  }, [input, viewportW]);

  // Web has no notch and no native header, so the 67pt allowance left a band
  // of dead space above the logo in the browser.
  const topPad = insets.top > 0
    ? insets.top
    : (Platform.OS === 'web' ? 14 : 67);

  /**
   * Persist an edit made to a message's structured material.
   *
   * The message keeps its prose as-is: the lead-in and the next-step line are
   * conversation, not part of the document, and rewriting them from an edited
   * plan would put words in the assistant's mouth it never said.
   */
  /**
   * What copy and export actually hand over.
   *
   * Not the text on screen: a rendered document shows only the conversation
   * around it, and an edited one has drifted from the text it was generated
   * with. Re-serialising from the structured data is the only version that is
   * both complete and current — exporting `message.text` after an edit would
   * quietly ship the plan as first written.
   */
  const documentTextFor = useCallback((message: Message, includeAnswers = true): string =>
    chatDocumentText(message.artifactData, message.artifactMeta, message.text, lang, { includeAnswers }),
  [lang]);

  const handleCopyMessage = useCallback(async (message: Message) => {
    // The one-tap copy is the student copy; the export menu offers the teacher's.
    await copyToClipboard(documentTextFor(message, false));
    void Haptics.selectionAsync().catch(() => {});
    showToast(t('copiedToClipboard'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentTextFor, t]);

  const handleExportMessage = useCallback((message: Message) => {
    setExportText(documentTextFor(message));
    const data = message.artifactData;
    const meta = message.artifactMeta;
    const common = meta && {
      title: meta.title, meta: { subject: meta.subject, grade: meta.grade }, isAr: (meta.lang ?? lang) === 'ar',
    };
    setExportDoc(
      common && data?.kind === 'quiz' ? { kind: 'quiz', quiz: data.quiz, ...common }
        : common && data?.kind === 'worksheet' ? { kind: 'worksheet', worksheet: data.worksheet, ...common }
          : null,
    );
    setExportCopy('student');
    setExportVisible(true);
  }, [documentTextFor, lang]);

  /** The quiz's or worksheet's paper for the export menu — built on press, not per render. */
  const exportDocs = () => !exportDoc ? null
    : exportDoc.kind === 'quiz'
      ? quizExports(exportDoc.quiz, exportDoc.title, exportDoc.meta, exportDoc.isAr, exportCopy, [], printStyle)
      : worksheetExports(exportDoc.worksheet, exportDoc.title, exportDoc.meta, exportDoc.isAr, exportCopy, [], printStyle);

  const handleEditArtifact = useCallback((messageId: string, next: ChatArtifactData) => {
    setMessages(prev =>
      prev.map(m => (m.id === messageId ? { ...m, artifactData: next } : m)),
    );
  }, []);

  /**
   * File a chat-generated material in the workspace, or update the one this
   * message already owns.
   *
   * Saves the structured object, not the chat text: the workspace viewer parses
   * `content` back into a lesson plan or a worksheet, and re-generating it from
   * prose would land there as an unreadable blob. It also saves whatever the
   * teacher has edited in the bubble, because `artifactData` is the edited copy.
   *
   * Returns the workspace id so callers that need one — filing it under a class
   * — can chain, and null when nothing was written. Saying "saved" on a failed
   * write is the one outcome worse than the failure.
   */
  const saveMessageMaterial = useCallback(async (message: Message): Promise<string | null> => {
    const data = message.artifactData;
    const meta = message.artifactMeta;
    if (!data || !meta || !canSaveArtifact(data)) return null;
    const topic = message.lessonTopic?.trim() || meta.title;
    const payload = {
      type: materialTypeFor(data.kind),
      title: meta.title,
      subject: meta.subject,
      grade: meta.grade,
      topic,
      language: meta.lang ?? (lang as 'ar' | 'en'),
      content: JSON.stringify(materialContentFor(data)),
      formState: materialFormStateFor(topic, data, message.curriculumLessonId),
    };
    try {
      if (message.savedMaterialId) {
        const ok = await updateItem(message.savedMaterialId, payload);
        if (!ok) {
          showToast(t('iqraSaveFailed'));
          return null;
        }
        showToast(t('updatedSuccess'));
        return message.savedMaterialId;
      }
      const saved = await saveItem(payload);
      setMessages(prev =>
        prev.map(m => (m.id === message.id ? { ...m, savedMaterialId: saved.id } : m)),
      );
      showToast(t('savedSuccess'));
      return saved.id;
    } catch {
      showToast(t('iqraSaveFailed'));
      return null;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, t]);

  const handleSaveMaterial = useCallback(async (message: Message) => {
    if (materialBusyId) return;
    setMaterialBusyId(message.id);
    try {
      const firstSave = !message.savedMaterialId;
      const id = await saveMessageMaterial(message);
      if (!id) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // Only on a first save, exactly as the generator screens do: re-saving an
      // edit must not re-ask a question the teacher already answered.
      if (firstSave) setClassPromptFor(id);
    } finally {
      setMaterialBusyId(null);
    }
  }, [materialBusyId, saveMessageMaterial]);

  /**
   * A class link is a field on a saved material, so an unsaved one is saved
   * first — otherwise this button would have nothing to attach and the teacher
   * would have to know to press Save before it.
   */
  const handleAddToClass = useCallback(async (message: Message) => {
    if (materialBusyId) return;
    setMaterialBusyId(message.id);
    try {
      const id = message.savedMaterialId ?? await saveMessageMaterial(message);
      if (!id) return;
      // Read the class it is in before asking, so a second tap offers to move
      // or remove it instead of re-asking a question already answered.
      let current: string | null = null;
      try {
        current = (await getItem(id))?.classGroupId ?? null;
      } catch {
        // Offline: the sheet opens with nothing ticked, which is honest — it
        // could not confirm a class, so it claims none.
      }
      setClassPromptCurrent(current);
      setClassPromptFor(id);
    } finally {
      setMaterialBusyId(null);
    }
  }, [materialBusyId, saveMessageMaterial]);

  const closeClassPrompt = useCallback(() => {
    setClassPromptFor(null);
    setClassPromptCurrent(null);
  }, []);

  const attachMaterialToClass = useCallback(async (picks: ClassPick[]) => {
    const materialId = classPromptFor;
    closeClassPrompt();
    if (!materialId || picks.length === 0) return;
    // One column, many classes: the first keeps it, the rest get copies.
    const outcome = await attachToClasses(materialId, picks.map(p => p.id));
    showToast(describeAttachResult(outcome, picks, t, lang as Lang));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classPromptFor, closeClassPrompt, t, lang]);

  const detachMaterialFromClass = useCallback(async () => {
    const materialId = classPromptFor;
    closeClassPrompt();
    if (!materialId) return;
    const ok = await updateItem(materialId, { classGroupId: null });
    showToast(ok ? t('removedFromClass') : t('saveToClassFailed'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classPromptFor, closeClassPrompt, t]);

  /**
   * Project the material this turn produced.
   *
   * Deck building is synchronous and local — the plan, worksheet or quiz is
   * already in hand, so unlike «ابدأ الحصة» this needs no round trip and
   * projects exactly what is on screen rather than generating something new.
   */
  const handlePresentMaterial = useCallback((message: Message) => {
    const data = message.artifactData;
    const meta = message.artifactMeta;
    if (!data || !meta) return;
    const topic = message.lessonTopic?.trim() || meta.title;
    try {
      const deck = deckForArtifact(data, {
        topic,
        isAr: (meta.lang ?? lang) === 'ar',
        lesson: message.curriculumLessonId
          ? getLessonById(message.curriculumLessonId) ?? null
          : null,
        subject: meta.subject,
        grade: meta.grade,
        figureUri: bookFigureUri,
      });
      if (!deck) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setPendingClassroomActivity(deck);
      trackEvent('class_started', { source: 'chat_material', material: data.kind });
      router.push('/ai-tools/classroom/presentation' as any);
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showToast(t('iqraPresentFailed'));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, t]);

  // Welcome message on mount / language change — reset session, keep one default active lesson
  useEffect(() => {
    setSessionMemory(seedDefaultLessonMemory(emptyChatSessionMemory(), defaultLessonIdFor(user?.teachingAssignments)));
    clearSessionDocuments();
    setEphemeralSuggestions([]);
    setLessonCardCollapsed(true);
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        text: t(DOCUMENT_UPLOAD_ENABLED ? 'iqraWelcomeDocs' : 'iqraWelcome'),
        timestamp: new Date(),
      },
    ]);
  }, [lang, t]);

  // Adopt the app-wide "current lesson" (picked on home) as the chat's
  // starting context — overriding the demo seed above, so home, tools and
  // chat all agree on one lesson. Runs after the seed effect (declaration
  // order) and again on language change, which re-seeds.
  //
  // The timetable takes part the same way it does on home (`timetableWins`):
  // the pacing-plan lesson of the period now or next replaces a pick that was
  // not made today. It is shaped as a pick so everything below — the lesson
  // id travelling with the topic, the soft pin — applies to it unchanged.
  useEffect(() => {
    void Promise.all([loadLessonPick(), loadNextPeriod()]).then(([saved, next]) => {
      const scheduled = next?.lessonId ? resolveLessonPrepContext(next.lessonId, lang as 'ar' | 'en') : null;
      const fromSchedule = timetableWins(saved, !!scheduled, todayISO());
      // The lesson bar and the sidebar card name this lesson too, when the chat is the first screen opened.
      publishScheduledLesson(
        scheduled ? { topic: scheduled.topic, lessonId: scheduled.lessonId, gradeId: scheduled.gradeId, subjectId: scheduled.subjectId } : null,
      );
      setPeriodLine('');
      if (fromSchedule && next) {
        listClasses()
          .then(classes => periodClassLabel(classNameFor(classes, next.classGroupId, lang as 'ar' | 'en'), next.subjectId, lang))
          .catch(() => null)
          .then(classLabel => setPeriodLine(formatNextPeriod(next, {
            classLabel, today: todayISO(), lang: lang as 'ar' | 'en',
            nowLabel: t('homePeriodNow'), nextLabel: t('homePeriodNext'),
          })));
      }
      const pick: HomeLessonPick | null = fromSchedule && scheduled
        ? { topic: scheduled.topic, unitOrder: null, gradeId: scheduled.gradeId, subjectId: scheduled.subjectId, lessonId: scheduled.lessonId }
        : saved;
      if (!pick?.topic) return;
      // A pick made in the sheet while this read was in flight wins — but the
      // topic and its lesson id must move together, so both are guarded by
      // the same condition rather than by two independent updaters.
      if (!teachingCtxRef.current.trim()) {
        setTeachingCtx(pick.topic);
        setTeachingCtxLessonId(pick.lessonId ?? null);
        setTeachingCtxScope({ subjectId: pick.subjectId, gradeId: pick.gradeId });
      }
      // Restore the exact lesson that was picked. Re-deriving it from the
      // saved title put the teacher on a neighbouring lesson often enough
      // that «ابدأ الحصة» could open on something they never chose.
      const restored = resolvePickedLesson(pick.topic, pick, lang as 'ar' | 'en');
      if (restored) {
        // Guarded: this promise can resolve after a deep link has already
        // hard-pinned the lesson the teacher navigated from, and used to
        // silently replace it with the home pick.
        setSessionMemory(prev => softPinIfUnpinned(prev, restored));
      }
    });
  // `user?.id`: the pick is stored per user, and a page reload straight onto
  // /iqra ran this before sign-in was restored — it read the unscoped key, got
  // nothing, and the chat sat on the grade 10 default while the sidebar (which
  // already re-reads on user change) showed the teacher's real lesson. "make
  // me a quiz" then asked which subject instead of using it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, user?.id]);

  useEffect(() => {
    teachingCtxRef.current = teachingCtx;
  }, [teachingCtx]);

  const stopReply = useCallback(() => {
    void Haptics.selectionAsync().catch(() => {});
    abortRef.current?.abort();
  }, []);

  // A reply still streaming when the screen goes should not keep a socket
  // open — nor keep the API generating tokens nobody will read.
  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    setSessionDocs(getSessionDocuments());
    return subscribeSessionDocuments(() => setSessionDocs(getSessionDocuments()));
  }, []);

  const handleDocumentsReady = useCallback((docs: SessionDocument[]) => {
    if (!docs.length) return;
    const names = docs.map(d => d.name).join(lang === 'ar' ? '، ' : ', ');
    const topic = primaryTopicFromDocuments(docs, names);
    const stamp = Date.now();
    const uploadMsg: Message = {
      id: `docs-upload-${stamp}`,
      role: 'user',
      text: lang === 'ar' ? 'رفعت الملفات التالية' : 'Uploaded the following files',
      attachments: docs.map(d => ({
        id: d.id,
        name: d.name,
        kind: d.kind,
      })),
      timestamp: new Date(),
    };
    const note: Message = {
      id: `docs-ready-${stamp}`,
      role: 'assistant',
      text: t('docReadyMessage', names),
      timestamp: new Date(),
      quickTopic: topic,
    };
    setMessages(prev => {
      const withoutPrior = prev.filter(
        m => !m.id.startsWith('docs-ready-') && !m.id.startsWith('docs-upload-'),
      );
      return [...withoutPrior, uploadMsg, note];
    });
    // Bias session topic toward uploads so "خطة درس" uses the file, not the soft-pinned lesson
    setSessionMemory(prev => ({
      ...prev,
      activeTopicAr: topic,
      activeTopicEn: topic,
      lessonPin: prev.lessonPin === 'hard' ? 'hard' : 'soft',
    }));
    setSessionDocs(getSessionDocuments());
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 120);
  }, [lang, t]);

  // Sync deep-link params whenever the tab is navigated to with new params.
  // Tab screens stay mounted, so useState initializers only run once — this
  // effect re-applies fresh params each time the user taps "Ask iQra" on a
  // different lesson without unmounting the screen.
  useEffect(() => {
    const send = resolveDeepLinkSend(params);
    if (!send) return;
    setDeepLinkLessonId(params.lessonId ?? null);
    setDeepLinkColor(params.subjectColor ?? null);
    setAutoSendPending(send);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.initialMessage, params.lessonId, params.subjectColor, params.resourceId, params.askId]);

  // The tab bar's GlobalLessonBar lives outside this screen and has no direct
  // handle on changeLessonOpen — it navigates here with a nonce instead.
  useEffect(() => {
    if (!params.openLessonPicker) return;
    // Only a same-app path, and never the chat itself (that would be a loop).
    const to = params.returnTo;
    pickerReturnTo.current =
      to && to.startsWith('/') && !to.startsWith('//') && !to.includes('\\') && !isTabActive(to, 'iqra') ? to : null;
    setChangeLessonOpen(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the nonce; returnTo rides with it
  }, [params.openLessonPicker]);

  const sendMessage = useCallback(
    async (
      text: string,
      pinnedLessonId?: string,
      scopeSubjectId?: string,
      attachments?: ChatAttachment[],
      /** Shelf document the teacher tapped — named first in the support block. */
      pinnedResourceId?: string,
      /**
       * «على موضوعي كما كتبته» was tapped under guessed lessons: build the
       * material on the typed topic, with no lesson and no further question.
       */
      asTyped?: boolean,
    ) => {
      const shown = text.trim();
      // «الثاني» after «أي درس…؟» picks the second lesson offered, and keeps
      // the ask it was offered for.
      const ordinal = !pinnedLessonId && pendingScopeLessonIdsRef.current.length
        ? ordinalChoice(shown)
        : null;
      const ordinalLessonId = ordinal ? pendingScopeLessonIdsRef.current[ordinal - 1] : undefined;
      if (ordinalLessonId) pinnedLessonId = ordinalLessonId;
      const q = ordinalLessonId
        ? (pendingScopeAskRef.current ?? shown)
        : mergeScopeReply(pendingScopeAskRef.current, shown);
      if (!q && !(attachments && attachments.length)) return;
      if (thinkingRef.current) {
        showToast(t('iqraChatBusy'));
        return;
      }
      pendingScopeAskRef.current = null;
      pendingScopeLessonIdsRef.current = [];

      // This turn reads and writes the CONVERSATION's lesson, not the selected
      // one (`chatLessonFocus.ts`): a question about another lesson moves the
      // conversation — so «ورقة عمل عليه» follows it — while the card and the
      // top lesson bar keep the lesson the teacher picked.
      const memory = conversationView(sessionMemory);
      const setConversation = (update: (prev: ChatSessionMemory) => ChatSessionMemory) =>
        setSessionMemory(prev => commitConversation(prev, update(conversationView(prev))));

      setInput('');
      setEphemeralSuggestions([]);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

      // Capture and consume the deep-link state so "Open lesson" chip appears once
      const msgLessonId = deepLinkLessonId;
      const msgColor    = deepLinkColor;
      setDeepLinkLessonId(null);
      setDeepLinkColor(null);

      const userMsg: Message = {
        id: Date.now().toString(),
        role: 'user',
        text: shown,
        attachments,
        timestamp: new Date(),
      };
      const updatedMessages = [...messages, userMsg];
      setMessages(updatedMessages);

      if (!q) {
        setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
        return;
      }

      thinkingRef.current = true;
      setIsThinking(true);
      // Let the user bubble and thinking indicator paint before the KB scans
      // below run synchronously on the JS thread; otherwise the tap looks dead.
      await new Promise(resolve => requestAnimationFrame(() => resolve(null)));

      // Demo-mode replies are near-instant, which makes the thinking bubble
      // flash imperceptibly. A short dwell keeps the "إقرأ يكتب…" moment
      // visible; real AI latency will replace this entirely.
      if (DEMO_MODE) {
        await new Promise(resolve => setTimeout(resolve, 750));
      }

      // 0. Intent Router — BEFORE curriculum context / Teaching Assistant.
      //    Greetings & small talk must never trigger lesson generation.
      const wasAwaitingClarify = awaitingClarifyRef.current;
      // A reply that answers the chat's own question, or names a subject or a
      // grade, is never "unclear": «العربي الثاني» got «وضّح لي أكثر».
      const answersChat = awaitingClarifyRef.current
        || q !== shown
        || !!ordinalLessonId
        || !!extractQuerySubjectId(q)
        || !!extractQueryGradeId(q);
      // The lesson on the card, so «علمني» teaches it instead of asking «شرح
      // مفهوم، أم مادة؟» as if nothing were open. Not a lesson the teacher left
      // (pin 'none'): that one is no longer what a bare ask means.
      const openLessonId = pinnedLessonId
        ?? (memory.lessonPin !== 'none' ? memory.activeLessonId : null);
      const openLesson = openLessonId ? getLessonById(openLessonId) : null;
      // The app-help rules are a lazily loaded chunk; the router reads them
      // synchronously, so wait for them before routing (instant after the first
      // message). A failed fetch must not block the chat: it routes without them.
      // A failed fetch is remembered, not hidden: an app-help answer built without
      // the rules can be wrong, so it says so (see the app_help branch below).
      const appHelpRulesLoaded = await loadAppHelp().then(() => true, () => false);
      const route = classifyChatIntent(q, lang as 'ar' | 'en', answersChat, user?.firstName, {
        activeLessonTitle: openLesson ? (lang === 'ar' ? openLesson.titleAr : openLesson.titleEn) : null,
      });
      awaitingClarifyRef.current = route.intent === 'ambiguous';
      // Every turn that asks back or gives up instead of answering — so dead
      // ends are counted, not found one screenshot at a time. Only `shown`,
      // the teacher's own words this turn; `askSample` decides if they go.
      const reportUnanswered = (kind: UnansweredKind) => trackEvent(
        'chat_unanswered',
        unansweredEventProps({ kind, query: shown, lang: lang as 'ar' | 'en', lessonOpen: !!openLesson }),
      );
      if (route.intent === 'artifact') {
        setThinkingLabel(
          /خطة|lesson\s*plan/i.test(q) ? t('iqraGeneratingLessonPlan') : t('iqraGeneratingArtifact'),
        );
      } else {
        setThinkingLabel(t('iqraTyping'));
      }

      // Set when the remote path has put an empty assistant bubble on screen
      // to stream into; the final message replaces it instead of appending.
      // Declared outside the try so the outer catch can clear it too.
      let streamedId: string | null = null;

      try {
      if (route.intent === 'app_help') {
        const help = answerAppHelp(q, lang as 'ar' | 'en', k => t(k as TranslationKey));
        setMessages(prev => [...prev, {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          text: appHelpRulesLoaded ? help.text : `${help.text}\n\n${t('appHelpRulesUnavailable')}`,
          appHelp: true,
          placeLinks: help.places.map(p => ({
            id: `place-${p.id}`,
            label: t(p.labelKey as TranslationKey),
            prompt: '',
            route: p.route,
            routeParams: p.routeParams,
            isTool: p.isTool,
          })),
          timestamp: new Date(),
        }]);
        setEphemeralSuggestions([]);
        return;
      }

      // An infographic, generated here and drawn as a card. Ahead of the social
      // check for the same reason as below: a bare «إنفوجرافيك» is "ambiguous".
      if (route.intent !== 'off_topic' && isInfographicAsk(q)) {
        setThinkingLabel(t('iqraGeneratingArtifact'));
        const named = topicFromQuery(q);
        const namedRanked = named.length >= 3 ? searchKBRanked(named, lang as 'ar' | 'en') : [];
        const namedLesson = namedRanked[0]
          && (isConfidentSingleSubjectHit(namedRanked) || namedRanked[0].score >= KB_CONFIDENT_SCORE)
          ? namedRanked[0].lesson
          : null;
        // «عن الدرس» / «لهذا الدرس» names no topic — it means the card's lesson.
        const namesNothing = !named || /درس|هذا|هذه|الحالي|\bthis\b|\blesson\b/i.test(named);
        const ctxId = pinnedLessonId ?? teachingCtxLessonId ?? memory.activeLessonId;
        const lesson = namedLesson ?? (namesNothing && ctxId ? getLessonById(ctxId) : null);
        const topic = lesson
          ? (lang === 'ar' ? lesson.titleAr : lesson.titleEn)
          : (namesNothing
            ? ((lang === 'ar' ? memory.activeTopicAr : memory.activeTopicEn) ?? named)
            : named);
        // No lesson behind the ask: label it with the lesson the chat is on,
        // else the sheet's pick — not the generator's maths default.
        const scopeLesson = ctxId ? getLessonById(ctxId) : null;
        const scopeBook = scopeLesson ? getBookForLesson(scopeLesson) : undefined;
        const generated = await generateChatInfographic({
          topic: topic || q,
          lesson,
          lang: lang as 'ar' | 'en',
          scope: scopeBook ? { subjectId: scopeBook.subjectId, gradeId: scopeBook.gradeId } : teachingCtxScope,
        });
        setMessages(prev => [...prev, {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          text: generated.text,
          artifactData: generated.data,
          artifactProse: generated.prose,
          artifactMeta: { title: generated.title, ...generated.meta },
          lessonTopic: generated.topic,
          timestamp: new Date(),
        }]);
        setEphemeralSuggestions([]);
        awaitingClarifyRef.current = false;
        return;
      }

      // Material with its own screen (game, slides, test, إملاء) → a button
      // that opens it on this lesson. Ahead of the social check because a bare
      // «إملاء» classifies as ambiguous; arithmetic games stay with the drill.
      const toolAsk = route.intent === 'off_topic' || drillAskOp(q) ? null : toolAskFromQuery(q);
      if (toolAsk) {
        const target = TOOL_ASK_TARGETS[toolAsk];
        const topic = target.isTool
          ? ((lang === 'ar' ? memory.activeTopicAr : memory.activeTopicEn) ?? null)
          : null;
        awaitingClarifyRef.current = false;
        setMessages(prev => [...prev, {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          text: toolAskReply(toolAsk, lang as 'ar' | 'en', topic),
          toolAsk: true,
          placeLinks: [{
            id: `tool-ask-${toolAsk}`,
            label: t(target.labelKey as TranslationKey),
            prompt: '',
            route: target.route,
            isTool: target.isTool,
          }],
          timestamp: new Date(),
        }]);
        setEphemeralSuggestions([]);
        return;
      }

      if (!route.useTeachingPipeline) {
        if (route.clarify) reportUnanswered(route.clarify);
        const socialMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          text: route.socialReply ?? t('iqraOutOfScope'),
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, socialMsg]);
        return;
      }

      // An arithmetic game/drill ask (× ÷ +) gets the drill itself rather than a
      // generic activity write-up: it's fixed arithmetic, so there is nothing
      // for the curriculum pipeline to ground. Grade: named in the message,
      // else the lesson the chat is on.
      const drillOp = drillAskOp(q);
      if (drillOp) {
        const ctxLessonId = pinnedLessonId ?? teachingCtxLessonId ?? memory.activeLessonId;
        const ctxLesson = ctxLessonId ? getLessonById(ctxLessonId) : null;
        const gradeId = extractQueryGradeId(q) ?? (ctxLesson ? getBookForLesson(ctxLesson)?.gradeId : null);
        const drill: DrillConfig = {
          op: drillOp,
          tables: defaultTablesForGrade(gradeId),
          max: defaultMaxForGrade(gradeId),
          seconds: DEFAULT_SECONDS,
        };
        const title = t(DRILL_TITLE_KEYS[drillOp]);
        const tables = tablesLabel(drill.tables, lang === 'ar' ? '، ' : ', ');
        const detail = drillOp === 'add'
          ? t('iqraDrillUpTo', drill.max)
          : drillOp === 'sub'
          ? t('iqraDrillNumbersUpTo', drill.max)
          : t(drillOp === 'div' ? 'iqraDrillDivisors' : 'iqraDrillTables', tables);
        setMessages(prev => [...prev, {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          text: t('iqraDrillReady', title, detail, drill.seconds),
          timestamp: new Date(),
        }]);
        setEphemeralSuggestions([{
          id: 'play-drill',
          label: t('iqraDrillOpen', title),
          prompt: '',
          route: drillPath(drill),
        }]);
        return;
      }

      // Docs first — soft-pinned curriculum must not steal uploaded materials.
      const docBundleEarly = getDocumentContextBundle(lang as 'ar' | 'en');
      const hasDocsEarly =
        docBundleEarly.readyCount > 0 && !!docBundleEarly.promptBlock.trim();

      // The teacher said they are leaving the current lesson («خلينا نتكلم عن
      // الأحياء»). Search the topic they named, not the sentence around it, and
      // let neither the hard pin nor `teachingCtx` drag the old lesson back —
      // a match below moves the conversation to the new one, a miss answers
      // out-of-scope. The conversation leaves the lesson; the selected lesson
      // (the card, the top bar, `teachingCtx`) stays until the teacher picks
      // another (`chatLessonFocus.ts`).
      const switchTopic = pinnedLessonId ? null : topicSwitchTarget(q);
      const searchText = switchTopic ?? q;
      if (switchTopic !== null) {
        setConversation(prev => ({ ...prev, lessonPin: 'none' }));
      }

      // A grade the teacher names explicitly ("grade one", «الصف الأول») beats
      // whatever grade the picker's pinned/default lesson happens to be — see
      // extractQueryGradeId's doc comment for the reported bug this closes.
      // Not applied to `pinnedLessonId`: that is a lesson tapped this exact
      // turn, a stronger and more deliberate signal than a word in free text.
      const queryGradeId = extractQueryGradeId(q);

      // 1. Local KB retrieval — confidence-gated; soft default lesson must not steal topics.
      const ranked = pinnedLessonId
        ? []
        : searchKBRanked(searchText, lang as 'ar' | 'en');
      const confidentHit = isConfidentSingleSubjectHit(ranked);

      // The lesson this send was explicitly pinned to, when there is one. It
      // is also the honest teaching context: `teachingCtx` and
      // `sessionMemory` in this closure still describe the previous lesson
      // when the send comes from the change-lesson sheet, which is how a
      // reply about the newly picked lesson could still announce «تركيزك
      // الحالي» as the one the teacher had just left.
      const pinnedLesson = pinnedLessonId ? getLessonById(pinnedLessonId) : null;

      let results: KBLesson[];
      if (pinnedLessonId) {
        results = pinnedLesson
          ? [pinnedLesson]
          : deduplicateByUnit(searchKBSemantic(q, lang as 'ar' | 'en'), 3);
      } else {
        results = deduplicateByUnit(
          ranked.length ? ranked.map(r => r.lesson) : searchKBSemantic(searchText, lang as 'ar' | 'en'),
          3,
        );
      }

      // The picked lesson is background, not a leash. This block used to push
      // it to the top of `results` on every send, bypassing
      // `activeLessonReuse` below — so «كيف أدير صفًا مزعجًا؟» came back
      // about the lesson on the card. The gate below now decides alone; this
      // only resolves the lesson so the prompt line can tell whether it made
      // it into `results`.
      let teachingCtxOverruledByGrade = false;
      let ctxLesson: KBLesson | null = null;
      if (!pinnedLessonId && switchTopic === null && teachingCtx.trim()) {
        ctxLesson = resolvePickedLesson(
          teachingCtx.trim(),
          { lessonId: teachingCtxLessonId },
          lang as 'ar' | 'en',
        );
        teachingCtxOverruledByGrade =
          !!queryGradeId
          && !!ctxLesson
          && getBookForLesson(ctxLesson)?.gradeId !== queryGradeId;
      }

      // The conversation's lesson is reused when the message names no topic of
      // its own, or its own words point at it — never because it is pinned
      // (`activeLessonReuse`). `background`: the teacher picked it and nothing
      // in the curriculum matches the words; the live model is told the lesson
      // and judges, the offline assistant (no model) still answers from it.
      const activeLesson = memory.activeLessonId ? getLessonById(memory.activeLessonId) : null;
      const activeReuse = pinnedLessonId ? 'none' : activeLessonReuse({
        memory,
        intent: route.intent,
        query: q,
        hasConfidentKbHit: confidentHit,
        hasDocuments: hasDocsEarly,
        activeLessonGradeId: activeLesson ? getBookForLesson(activeLesson)?.gradeId : null,
        activeLessonSubjectId: activeLesson ? getBookForLesson(activeLesson)?.subjectId ?? null : null,
        topRankedSubjectId: ranked[0] && ranked[0].score >= KB_SUGGEST_SCORE
          ? getBookForLesson(ranked[0].lesson)?.subjectId ?? null
          : null,
        searchSupportsActive: searchSupportsLesson(ranked, activeLesson?.id),
        searchPointsElsewhere: searchPointsElsewhere(ranked, activeLesson?.id),
        // A lesson the conversation moved to is not the one the teacher picked.
        isSelectedLesson: !sessionMemory.conversation,
      });
      const reuseActive = activeReuse === 'ground' || (activeReuse === 'background' && DEMO_MODE);
      if (reuseActive && activeLesson) {
        results = withActiveLesson(results, activeLesson, q);
      }

      // With uploads + soft pin only: clear KB results so generators/TA ground on documents
      if (
        hasDocsEarly
        && !pinnedLessonId
        && memory.lessonPin !== 'hard'
        && !confidentHit
      ) {
        results = [];
      }

      // Confident KB hit on a different lesson → treat as hard pin going forward
      let pendingHardPin: KBLesson | null = null;
      if (
        !pinnedLessonId
        && confidentHit
        && ranked[0]
        // A lesson the conversation left (or the teacher cleared) is picked up again.
        && (ranked[0].lesson.id !== memory.activeLessonId || memory.lessonPin === 'none')
        && !isReferentialQuery(q)
        && route.intent !== 'refinement'
      ) {
        pendingHardPin = ranked[0].lesson;
        results = [ranked[0].lesson, ...results.filter(r => r.id !== ranked[0]!.lesson.id)].slice(0, 3);
      }

      // A change to material built on a typed topic, not a lesson («اجعله
      // أقصر» after «لو كنت وزير التربية…»): that topic, and no lesson.
      const refineTopic = route.intent === 'refinement' && !pinnedLessonId
        ? refinementFreeTopic(q, memory.freeTopic)
        : '';

      // Refinement with no prior lesson context → ask, don't invent a topic
      if (
        route.intent === 'refinement'
        && !pinnedLessonId
        && !refineTopic
        && !memory.activeLessonId
        && !teachingCtx.trim()
        && results.length === 0
      ) {
        const clarifyMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          text: lang === 'ar'
            ? 'بكل سرور — أي درس أو مادة تريد أن نعدّل فيها؟'
            : 'Happy to refine — which lesson or material should I adjust?',
          timestamp: new Date(),
        };
        reportUnanswered('refine_target');
        awaitingClarifyRef.current = true;
        setMessages(prev => [...prev, clarifyMsg]);
        return;
      }

      // Scope to a specific subject: chip tap takes priority, then an explicit
      // subject name in the query text (e.g. "الكيمياء" / "الرياضيات").
      //
      // Neither applies to a lesson pinned this turn: the teacher tapped it (a
      // chip, the sheet), which is a stronger signal than a word in the text.
      // A chip offered for «…للصف السادس…» used to re-send the ask pinned to
      // its lesson, and the grade filter then dropped the lesson it had pinned.
      const querySubjectId = extractQuerySubjectId(q);
      if (pinnedLesson) {
        // kept as tapped (a stale id that found no lesson is filtered below)
      } else if (scopeSubjectId) {
        results = filterResultsBySubject(results, scopeSubjectId);
      } else if (querySubjectId) {
        results = filterResultsBySubject(results, querySubjectId);
      }

      // Scope to a grade the teacher named explicitly — same reasoning as the
      // subject scope above, so a wrong-grade default lesson can't sneak back
      // in through the general KB search results.
      if (queryGradeId && !pinnedLesson) {
        results = filterResultsByGrade(results, queryGradeId);
      }

      // «على موضوعي كما كتبته», or a change to material built on a typed
      // topic: no lesson, by the teacher's choice.
      if (asTyped || refineTopic) {
        results = [];
        pendingHardPin = null;
      }

      // The grade and subject an ask for material is built in — the grade the
      // message names, else the picked lesson's (a new topic keeps the picked
      // grade: "a quiz on fractions" with grade 7 picked is grade 7's), and the
      // subject a chip or the message names. A chip offered for an ask must be
      // in it, or the next step drops the lesson the chip pinned.
      const pickedGradeId =
        (activeLesson ? getBookForLesson(activeLesson)?.gradeId : null)
        ?? (ctxLesson ? getBookForLesson(ctxLesson)?.gradeId : null)
        ?? teachingCtxScope?.gradeId
        ?? null;
      const artifactAskScope: AskScope = {
        gradeId: queryGradeId ?? pickedGradeId,
        subjectId: scopeSubjectId ?? querySubjectId ?? null,
      };
      const lessonBook = (l: KBLesson) => getBookForLesson(l);

      // A named subject keeps the picked grade unless the message names
      // another: with grade 3 picked, "a study plan for english" is grade 3
      // English. `results` came from a whole-KB search capped at three, so
      // it rarely holds that scope — search the scope itself, and keep only a
      // confident match. None → `subjectScopeLessons` offers the lessons.
      const subjectScopeGradeId = querySubjectId && !scopeSubjectId && !pinnedLessonId && !asTyped && !refineTopic
        ? queryGradeId
          ?? (activeLesson ? getBookForLesson(activeLesson)?.gradeId : null)
          ?? (ctxLesson ? getBookForLesson(ctxLesson)?.gradeId : null)
          ?? null
        : null;
      let subjectScopeLessons: KBLesson[] = [];
      if (subjectScopeGradeId && querySubjectId) {
        // Search the scope on what is left once the ask and the subject are
        // stripped. "give me study plan for english" leaves nothing; the
        // whole-KB `results` had kept grade 10 English "Event planning" on the
        // word "plan", so nothing from `results` is trusted here.
        const topic = stripSubjectNames(topicFromQuery(q));
        const scoped = topic.length >= 3
          ? searchKBRanked(topic, lang as 'ar' | 'en', { gradeId: subjectScopeGradeId })
            .filter(r => getBookForLesson(r.lesson)?.subjectId === querySubjectId)
          : [];
        // Naming the picked lesson's own subject and nothing else ("a study
        // plan for math" with a grade 10 maths lesson picked) is about that
        // lesson. Another subject never falls back to it.
        const pickedInScope = [activeLesson, ctxLesson].find(l => {
          const book = l ? getBookForLesson(l) : undefined;
          return book?.gradeId === subjectScopeGradeId && book.subjectId === querySubjectId;
        }) ?? null;
        results = (scoped[0]?.score ?? 0) >= KB_CONFIDENT_SCORE
          ? deduplicateByUnit(scoped.map(r => r.lesson), 3)
          : (topic.length < 3 && pickedInScope ? [pickedInScope] : []);
        if (!results.length) {
          subjectScopeLessons = getLessonsInScope(subjectScopeGradeId, querySubjectId);
        }
        // The whole-KB top hit is not this answer's lesson any more; pinning
        // it moved the lesson card to "Event planning".
        if (pendingHardPin && !results.some(r => r.id === pendingHardPin!.id)) {
          pendingHardPin = null;
        }
      }

      // A question for the live model, which can answer a general one itself
      // and ask its own follow-up. The «which subject?» / «which lesson?» /
      // out-of-scope stops below exist for the offline assistant, which can
      // only answer from a lesson; in front of a model they turned «كيف أتعامل
      // مع طالب مشاغب؟» into a subject menu, because the keyword search had
      // matched an English, a maths and a physics lesson.
      //
      // A material on a topic no lesson is about («نشاط صفي للصف السادس: لو كنت
      // وزير التربية ليوم واحد») goes to the model too: those stops sent it to
      // wrong-grade and wrong-subject chips that led back to the same question
      // (`freeTopicArtifactGoesLive`). Its weak keyword matches are dropped so
      // nothing below builds a generator on them.

      // 1b. Ambiguity check — only when nothing is pinned (soft default does not count).
      // Also skipped when the teacher named any recognisable subject in their query;
      // asking "which subject?" when they just said "الأحياء" is confusing.
      const hasHardContext = Boolean(
        pinnedLessonId
        || asTyped
        || refineTopic
        || scopeSubjectId
        || querySubjectId
        || teachingCtx
        || memory.lessonPin === 'hard',
      );
      const softBareArtifact =
        route.intent === 'artifact'
        && isBareArtifactShortcut(q)
        && memory.lessonPin === 'soft'
        && !!memory.activeLessonId
        && !confidentHit
        && !hasDocsEarly;
      const freeTopicArtifact = freeTopicArtifactGoesLive({
        demoMode: DEMO_MODE,
        intent: route.intent,
        hasHardContext,
        hasDocuments: hasDocsEarly,
        isSoftBareArtifact: softBareArtifact,
        confidentHit,
        topic: topicFromQuery(q),
      });
      if (freeTopicArtifact) results = [];
      const liveTeaching = !DEMO_MODE && (route.intent === 'teaching' || freeTopicArtifact);
      // A confident single-subject hit has already settled the subject: a weak
      // other-subject lesson further down `results` is not a second reading.
      if (!hasHardContext && !liveTeaching && !confidentHit && results.length > 0) {
        // Only subjects this teacher teaches are worth asking about — and for
        // an ask for material, only lessons in the grade it is built in:
        // «نشاط صفي لو كنت وزير تعليم ليوم واحد» with a grade 8 Arabic lesson
        // picked asked «الكيمياء أم التربية المهنية أم اللغة الإنجليزية؟» on the
        // words «يوم» and «التعليم».
        const askable = route.intent === 'artifact'
          ? lessonsInAskScope(results, artifactAskScope, lessonBook, isSubjectShown)
          : lessonsTheTeacherTeaches(results, isSubjectShown);
        const ambiguousSubjects = detectSubjectAmbiguity(askable);
        if (!ambiguousSubjects && askable.length < results.length) results = askable;
        if (ambiguousSubjects) {
          const clarifyMsg: Message = {
            id: (Date.now() + 1).toString(),
            role: 'assistant',
            text: t('iqraClarifySubject'),
            clarificationSubjects: ambiguousSubjects,
            clarificationQuery: q,
            timestamp: new Date(),
          };
          reportUnanswered('which_subject');
          awaitingClarifyRef.current = true;
          // A typed subject («العربي») instead of a chip still joins this ask.
          pendingScopeAskRef.current = q;
          setMessages(prev => [...prev, clarifyMsg]);
          return;
        }
      }

      // A question on a topic of its own that grounded on no lesson takes the
      // conversation off the one it was on, so the next «أعطني أمثلة عليه» is
      // not about the lesson on the card (`leavesLesson`).
      if (leavesLesson({
        query: q,
        intent: route.intent,
        pinnedThisTurn: !!pinnedLessonId,
        groundsOnActive: activeReuse === 'ground',
        movesToLesson: !!pendingHardPin,
      })) {
        setConversation(leaveLesson);
      }

      const hasKBMatch = results.length > 0;
      // What the live model is given as the textbook: only lessons there is a
      // reason to believe in (`liveChatGrounding`). Everything else keeps
      // reading `results`, and so does the offline assistant.
      const groundedResults = liveTeaching
        ? liveChatGrounding({
          ranked,
          results,
          anchorIds: [pinnedLesson?.id, reuseActive ? activeLesson?.id : undefined, ctxLesson?.id]
            .filter((id): id is string => !!id),
          scopedConfident: !!subjectScopeGradeId,
        })
        : results;
      const docBundle = docBundleEarly;
      const hasDocs = hasDocsEarly;
      const docNames = docBundle.documents
        .filter(d => d.status === 'ready')
        .map(d => d.name);

      // 2. Build KB + document context for remote path
      // A pinned lesson IS the teaching context, and outranks `teachingCtx`.
      // `teachingCtx` in this closure still names the previous lesson whenever
      // the send came from a deep link or the change-lesson sheet, so the
      // prompt announced «المعلم يدرّس حاليًا» with the lesson the teacher had
      // just left while the answer below was grounded on the new one. The
      // offline path already resolved this the same way (`teachingContext`
      // prefers `pinnedLesson`); this is the remote path catching up.
      // Announce the card's lesson only when it is actually part of this
      // answer's grounding. Stamping it on every turn told the model the
      // teacher was still on that lesson whatever they had just asked.
      // A card topic with no curriculum lesson behind it follows the gate.
      const ctxLessonInPlay = ctxLesson
        ? results.some(r => r.id === ctxLesson!.id)
        : reuseActive;
      // A `background` lesson (see `activeLessonReuse`) is named here too, with
      // the same «only if the question is about it», and is not in the textbook
      // block below — «كيف أبدأ الحصة» can mean it, «كيف أدير صفًا مزعجًا؟» does not.
      const backgroundTopic = activeReuse === 'background' && activeLesson
        ? (lang === 'ar' ? activeLesson.titleAr : activeLesson.titleEn)
        : '';
      const teachingTopic = pinnedLesson
        ? (lang === 'ar' ? pinnedLesson.titleAr : pinnedLesson.titleEn)
        : switchTopic !== null || teachingCtxOverruledByGrade
          ? ''
          : (ctxLessonInPlay ? teachingCtx : '') || backgroundTopic;
      const teachingPrefix = teachingTopic
        ? (lang === 'ar'
          ? `[سياق التدريس: الدرس المختار في التطبيق هو "${teachingTopic}". اربط إجابتك به فقط إن كان السؤال عنه أو يشير إليه؛ وإلا فأجب عن السؤال كما طُرح.]\n\n`
          : `[Teaching context: the lesson selected in the app is "${teachingTopic}". Tie your answer to it only if the question is about it or refers to it; otherwise answer the question as asked.]\n\n`)
        : '';

      const kbPart = groundedResults.length
        ? teachingPrefix + buildResponse(q, groundedResults, lang as 'ar' | 'en', mode, pinnedResourceId)
        : (teachingTopic ? teachingPrefix.trim() : '');
      const kbContext = [docBundle.promptBlock, kbPart].filter(Boolean).join('\n\n') || undefined;

      // 3. Build conversation history (last 10 messages for context window)
      const history = updatedMessages.slice(-10).map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.text,
      }));

      let responseText: string;
      let artifactData: ChatArtifactData | undefined;
      let artifactProse: string | undefined;
      let artifactMeta: Message['artifactMeta'];
      let outOfScopeSuggestions: { text: string; lessonId: string }[] | undefined;
      let teachingActions: TeachingAction[] | undefined;
      let pedagogicalClarification: ClarificationOption[] | undefined;
      let clarificationQuery: string | undefined;
      // The explanation assumed «لأول مرة»; offer the review framing after it,
      // pinned to the lesson it explained (its text alone would be re-searched).
      let offerReview = false;
      let taLessonId: string | undefined;
      let taPatch: Partial<ChatSessionMemory> = {};
      let lessonTopic: string | undefined;
      let quickTopic: string | undefined;

      const runTeachingAssistant = () => {
        const reply = buildTeachingAssistantReply({
          query: q,
          lessons: results,
          lang: lang as 'ar' | 'en',
          mode,
          teachingContext: pinnedLesson
            ? (lang === 'ar' ? pinnedLesson.titleAr : pinnedLesson.titleEn)
            : switchTopic !== null || teachingCtxOverruledByGrade || !ctxLessonInPlay
              ? null
              : (teachingCtx || memory.activeTopicAr || memory.activeTopicEn),
          // DEMO_MODE is on by default, and in that path this — not
          // `buildResponse` — writes the reply the teacher reads. Threading the
          // pin only through the remote path would have left the fix invisible
          // in the shipped build.
          pinnedResourceId,
          memory,
          documentContext: hasDocs ? docBundle.promptBlock : null,
          documentNames: docNames,
          routeIntent:
            route.intent === 'artifact' || route.intent === 'refinement' || route.intent === 'teaching'
              ? route.intent
              : 'teaching',
        });
        offerReview = Boolean(reply.offerReview);
        taLessonId = reply.activeLesson?.id;
        taPatch = reply.memoryPatch;
        return reply;
      };

      const artifactType =
        artifactFromQuery(q)
        ?? (route.intent === 'refinement' ? memory.lastGeneratedResource : null);

      // Guessed lesson → confirm before building on it.
      //
      // An artifact is where being wrong is expensive: a weak fuzzy match still
      // produces a full worksheet that claims NCCD grounding, and the teacher
      // finds out in front of a class. Retrieval below the confidence bar used
      // to be discarded outright, which is what made chat feel like it demanded
      // a lesson it could have guessed — so instead of dropping the candidates,
      // offer them. One tap re-runs the same ask, hard-pinned.
      //
      // Deliberately not applied to teaching answers: there, a near-miss costs a
      // sentence the teacher can correct in the next turn, and the question
      // would cost more than the mistake.
      // A free-topic ask going to the live model asks nothing
      // (`freeTopicArtifactGoesLive`). Otherwise the guesses come from the
      // ask's own grade and subject only — the whole-KB search offered grade 10
      // English for a grade 6 activity, and a chip outside the scope re-sent
      // the ask pinned to a lesson the grade filter dropped again, a loop — and
      // none when the search already decided (see `artifactGuessRanked`).
      const lessonGuess = freeTopicArtifact
        ? { ask: false as const }
        : shouldAskWhichLesson({
          intent: route.intent,
          hasHardContext,
          hasDocuments: hasDocs,
          isSoftBareArtifact: softBareArtifact,
          ranked: route.intent === 'artifact'
            ? artifactGuessRanked({
              query: q,
              topic: freeArtifactTopic(q),
              lang: lang as 'ar' | 'en',
              ranked,
              confidentHit,
              scope: artifactAskScope,
              teaches: isSubjectShown,
            })
            : ranked,
        });
      // The topic as typed, for an ask for material (or the one a refinement
      // changes): what the material is built on when no lesson in scope
      // grounds it.
      const typedTopic = !artifactType || hasDocs
        ? ''
        : route.intent === 'artifact'
          ? freeArtifactTopic(q)
          : refineTopic;
      if (lessonGuess.ask) {
        const clarifyMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          text: lessonGuess.candidates.length === 1 ? t('iqraDidYouMean') : t('iqraWhichLesson'),
          // A guess is never the only way on: the teacher can keep the topic
          // they typed («لو كنت وزير التربية…» is no lesson, and need not be).
          clarificationLessons: [
            ...lessonGuess.candidates.map(c => ({
              id: c.id,
              title: lang === 'ar' ? c.titleAr : c.titleEn,
            })),
            ...(typedTopic ? [{ id: AS_TYPED_CHOICE, title: asTypedChoiceLabel(lang as 'ar' | 'en') }] : []),
          ],
          clarificationQuery: q,
          timestamp: new Date(),
        };
        // The `finally` on the enclosing try clears the thinking state, the
        // same way the subject-clarification branch above relies on it.
        reportUnanswered('did_you_mean');
        awaitingClarifyRef.current = true;
        pendingScopeAskRef.current = q;
        pendingScopeLessonIdsRef.current = lessonGuess.candidates.map(c => c.id);
        setMessages(prev => [...prev, clarifyMsg]);
        return;
      }

      // Nothing in scope grounds an ask for material, and it names a topic:
      // build on that topic, labelled, rather than asking «عن أي درس؟» — the
      // teacher already said.
      // A free-topic ask main's live route already took
      // (`freeTopicArtifactGoesLive`: no hard context, live mode) stays with
      // the model; this one covers the rest — a picked lesson, demo mode, the
      // «كما كتبته» chip, a refinement.
      const freeTopicAsk = !freeTopicArtifact && isFreeTopicArtifactAsk({
        intent: route.intent,
        hasArtifactType: !!artifactType,
        hasKBMatch,
        hasDocuments: hasDocs,
        isSoftBareArtifact: softBareArtifact,
        typedTopic,
      });

      if (!hasKBMatch && !hasDocs && !(softBareArtifact && artifactType) && !liveTeaching && !freeTopicAsk) {
        if (subjectScopeLessons.length) {
          // Subject and grade are known, the lesson is not: ask, with that
          // scope's lessons as chips (a chip pins its lesson).
          const scope = resolveCurriculumContext(subjectScopeLessons[0]!);
          responseText = lang === 'ar'
            ? `أي درس من ${scope.subjectAr} لـ${scope.gradeAr}؟ اختر درسًا أو اكتب عنوانه.`
            : `Which ${scope.gradeEn} ${scope.subjectEn} lesson? Pick one or type its title.`;
          pendingScopeAskRef.current = q;
          pendingScopeLessonIdsRef.current = subjectScopeLessons.slice(0, 4).map(l => l.id);
          reportUnanswered('which_lesson_in_scope');
          outOfScopeSuggestions = subjectScopeLessons.slice(0, 4).map(l => ({
            text: lang === 'ar' ? l.titleAr : l.titleEn,
            lessonId: l.id,
          }));
        } else if (route.intent === 'artifact') {
          // Artifact shortcuts like "خطة" must not die silently — ask for the lesson topic.
          responseText = t('iqraArtifactNeedTopic');
          pendingScopeAskRef.current = q;
          reportUnanswered('artifact_topic');
        } else if (wasAwaitingClarify) {
          // Short / vague reply to a clarifying question — keep the dialogue open
          // rather than showing the generic out-of-scope message.
          responseText = lang === 'ar'
            ? 'وضّح لي أكثر: ما المادة والدرس الذي تريد التحضير له؟'
            : 'Tell me more — which subject and lesson would you like to prepare for?';
          reportUnanswered('tell_more');
        } else {
          responseText = t('iqraOutOfScope');
          outOfScopeSuggestions = getTopicSuggestions(3, lang as 'ar' | 'en');
          reportUnanswered('out_of_scope');
        }
      } else if (
        artifactType
        && (route.intent === 'artifact' || route.intent === 'refinement')
        && (hasKBMatch || hasDocs || softBareArtifact || freeTopicAsk)
      ) {
        // Real generators (same as AI Tools) — not thin chat outlines
        // Resolve topic from the typed ask FIRST so soft-pinned "تركيب الاقترانات"
        // cannot override "خطة درس عن الأسس والمعادلات".
        const topicForArt = typedTopic || resolveArtifactTopic({
          lang: lang as 'ar' | 'en',
          query: q,
          lesson: null,
          activeTopicAr: memory.activeTopicAr,
          activeTopicEn: memory.activeTopicEn,
          docTopic: hasDocs
            ? primaryTopicFromDocuments(docBundle.documents, docNames[0] || q)
            : null,
          preferDocuments: hasDocs && memory.lessonPin !== 'hard',
          // «حسّن…» / "make the quiz harder" is the change, not the lesson.
          refinement: route.intent === 'refinement',
        });
        // A new topic keeps the picked grade unless the message names another:
        // "a quiz on fractions" with grade 7 picked meant grade 7's fractions,
        // not whichever grade's lesson scored highest.
        const artGradeId = queryGradeId
          ?? (activeLesson ? getBookForLesson(activeLesson)?.gradeId : null)
          ?? (ctxLesson ? getBookForLesson(ctxLesson)?.gradeId : null)
          ?? teachingCtxScope?.gradeId
          ?? null;
        // What labels the request when no lesson grounds it (an upload, a
        // free-typed topic): the subject the message names, else the lesson
        // the chat is on, else the sheet's pick. Never a bare maths default.
        //
        // The picked lesson's subject only when it is in this grade: a grade 10
        // maths card does not make a grade 6 free-topic activity maths, and the
        // generators would write maths if the request said so.
        const artScope: ArtifactScope = {
          subjectId: scopeSubjectId
            ?? querySubjectId
            ?? pickedSubjectInGrade(artGradeId, [
              activeLesson ? getBookForLesson(activeLesson) : null,
              ctxLesson ? getBookForLesson(ctxLesson) : null,
              teachingCtxScope,
            ]),
          gradeId: artGradeId,
        };
        // The lessons this material may be built on: the grade above, and the
        // subject a chip or the message names.
        const artLessonScope: AskScope = { gradeId: artGradeId, subjectId: artifactAskScope.subjectId };
        const inArtScope = (l: KBLesson) => inAskScope(l, artLessonScope, lessonBook);
        const topicRankedAll = searchKBRanked(topicForArt, lang as 'ar' | 'en');
        const topicRankedInGrade = artGradeId
          ? searchKBRanked(topicForArt, lang as 'ar' | 'en', { gradeId: artGradeId })
            .filter(r => inArtScope(r.lesson))
          : [];
        // The grade's own hits, unless the message names a lesson whole in a
        // subject the grade has no answer in. No hit in the grade is no lesson:
        // falling back to the whole KB put «لو كنت وزير التربية ليوم واحد» for
        // grade 6 on grade 10 English «يوم في الفندق».
        const topicRanked = !artGradeId || namedLessonBeatsGrade(topicRankedInGrade, topicRankedAll, l => getBookForLesson(l)?.subjectId)
          ? topicRankedAll.filter(r => !artLessonScope.subjectId || inAskScope(r.lesson, { subjectId: artLessonScope.subjectId }, lessonBook))
          : topicRankedInGrade;
        const topicConfident = isConfidentSingleSubjectHit(topicRanked);
        // Unit-level asks (الدائرة) often tie several lessons — still prefer
        // that unit; a tie across units is common words, not a topic.
        const topicStrong =
          topicConfident
          || topHitHoldsTopic(topicRanked, l => l.unitId);
        let lessonForArt = chooseArtifactLesson({
          pinned: pinnedLesson ?? null,
          asTyped: asTyped || !!refineTopic,
          topicRanked,
          strong: topicStrong,
          results,
          inScope: inArtScope,
          typedTopic,
          documentsFirst: hasDocs && memory.lessonPin !== 'hard',
          softLesson: softBareArtifact && memory.activeLessonId
            ? getLessonById(memory.activeLessonId) ?? null
            : null,
        });
        // Soft pin only when the teacher did not name a different topic
        if (
          softBareArtifact
          && !pinnedLesson
          && !asTyped
          && !topicStrong
          && memory.activeLessonId
        ) {
          lessonForArt = getLessonById(memory.activeLessonId) ?? lessonForArt;
        }
        // No lesson grounds it: the topic as typed, without the subject name
        // and the length (they are the request's scope and duration).
        const finalTopic = !lessonForArt && !hasDocs && typedTopic ? typedTopic : resolveArtifactTopic({
          lang: lang as 'ar' | 'en',
          query: q,
          lesson: lessonForArt,
          activeTopicAr: memory.activeTopicAr,
          activeTopicEn: memory.activeTopicEn,
          docTopic: hasDocs
            ? primaryTopicFromDocuments(docBundle.documents, docNames[0] || q)
            : null,
          preferDocuments: hasDocs && memory.lessonPin !== 'hard',
          refinement: route.intent === 'refinement',
        });
        try {
          const generated = await generateChatArtifact({
            artifact: artifactType,
            topic: finalTopic,
            lesson: lessonForArt,
            lang: lang as 'ar' | 'en',
            documentContext: hasDocs ? docBundle.promptBlock : null,
            fromSoftPin: softBareArtifact && !topicStrong && !pinnedLesson,
            scope: artScope,
            ask: q,
            noLesson: !lessonForArt && !hasDocs,
          });
          // Name the file the teacher opened, and say plainly that the
          // material above is not drawn from it. This branch emits no support
          // pack, so without the line the tapped document is never mentioned
          // at all — silence a teacher would reasonably read as "it used it".
          const openedNote = pinnedResourceNote(pinnedResourceId, lang as 'ar' | 'en');
          responseText = openedNote ? `${generated.text}\n\n${openedNote}` : generated.text;
          artifactData = generated.data;
          artifactProse = generated.prose;
          artifactMeta = {
            title: generated.title,
            subject: generated.meta.subject,
            grade: generated.meta.grade,
            duration: generated.meta.duration,
            lang: generated.meta.lang,
          };
          lessonTopic = generated.topic;
          quickTopic = generated.topic;
          teachingActions = undefined;
          setConversation(prev => {
            let next = prev;
            // Pin the lesson the material was built on, never a search hit it
            // was not (an out-of-scope hit is no longer used, see above).
            if (pendingHardPin && pendingHardPin.id === lessonForArt?.id) next = pinLesson(next, pendingHardPin, 'hard');
            else if (lessonForArt && (prev.lessonPin === 'soft' || softBareArtifact)) {
              next = pinLesson(next, lessonForArt, softBareArtifact ? 'soft' : 'hard');
            } else if (lessonForArt && prev.lessonPin === 'none') {
              next = pinLesson(next, lessonForArt, 'hard');
            }
            // Built on a typed topic: remember it for «اجعله أقصر» (see
            // `refinementFreeTopic`). A lesson clears it (`pinLesson`).
            if (!lessonForArt && !hasDocs) next = { ...next, freeTopic: finalTopic };
            return recordGeneratedResource(next, artifactType);
          });
        } catch (genErr) {
          console.error('[iqra chat] artifact generation failed', genErr);
          if (isCapError(genErr)) {
            // A cap is a refusal, not a failure to paper over — the same rule
            // `generateWithProvenance` applies, and the reason it rethrows
            // rather than falling back to mock content. Answering "this month's
            // allowance is spent" with a local lesson outline would be the
            // substitution that module exists to prevent, with nothing on
            // screen to say the AI never ran.
            responseText = aiErrorText(genErr, t);
          } else {
            const ta = runTeachingAssistant();
            responseText = ta.text || t('iqraChatError');
            teachingActions = ta.actions;
            if (ta.activeLesson) {
              lessonTopic = lang === 'ar' ? ta.activeLesson.titleAr : ta.activeLesson.titleEn;
              quickTopic = lessonTopic;
            }
            setConversation(prev => ({ ...prev, ...ta.memoryPatch }));
          }
        }
      } else if (DEMO_MODE) {
        const ta = runTeachingAssistant();
        responseText = ta.text || t('iqraOfflineFallback');
        teachingActions = ta.actions;
        if (ta.needsClarification) {
          pedagogicalClarification = ta.clarificationOptions;
          clarificationQuery = ta.clarificationQuery;
          teachingActions = [];
        }
        if (ta.activeLesson) {
          lessonTopic = lang === 'ar' ? ta.activeLesson.titleAr : ta.activeLesson.titleEn;
          quickTopic = lessonTopic;
        } else if (hasDocs) {
          quickTopic = primaryTopicFromDocuments(docBundle.documents, docNames[0] || q);
          lessonTopic = quickTopic;
        }
        setConversation(prev => {
          let next: ChatSessionMemory = {
            ...prev,
            ...ta.memoryPatch,
            generatedResources: ta.memoryPatch.generatedResources ?? prev.generatedResources,
            lastGeneratedResource:
              ta.memoryPatch.lastGeneratedResource ?? prev.lastGeneratedResource,
            prepCompleted: ta.memoryPatch.prepCompleted ?? prev.prepCompleted,
            prepLessonId: ta.memoryPatch.prepLessonId ?? prev.prepLessonId,
            lastCompletedPrepStep:
              ta.memoryPatch.lastCompletedPrepStep ?? prev.lastCompletedPrepStep,
          };
          if (pendingHardPin) next = pinLesson(next, pendingHardPin, 'hard');
          return next;
        });
      } else {
        // Stream into a bubble that appears with the first words, so the
        // thinking footer stays up until there is text to show. The id scheme
        // matches the rest of the file; the message is replaced by the final
        // one below, never left as a second copy.
        streamedId = (Date.now() + 1).toString();
        const placeholderId = streamedId;
        const controller = new AbortController();
        abortRef.current = controller;
        setCanStop(true);
        let inserted = false;
        let streamed = '';
        // The lesson/topic bookkeeping for a reply the model actually wrote.
        // Shared by a finished reply, a Stopped one with text, and one cut off
        // by a lost connection, so none of them skips the pin.
        const applyReplyBookkeeping = () => {
          if (groundedResults[0]) {
            lessonTopic = lang === 'ar' ? groundedResults[0].titleAr : groundedResults[0].titleEn;
            quickTopic = lessonTopic;
            const pin = pendingHardPin;
            if (pin) setConversation(prev => pinLesson(prev, pin, 'hard'));
          } else if (hasDocs) {
            quickTopic = primaryTopicFromDocuments(docBundle.documents, docNames[0] || q);
            lessonTopic = quickTopic;
          }
        };
        try {
          const out = await remoteAIService.chat(
            { messages: history, context: kbContext, mode, language: lang as 'ar' | 'en' },
            {
              signal: controller.signal,
              onDelta: full => {
                streamed = full;
                if (!inserted) {
                  inserted = true;
                  setStreamingId(placeholderId);
                  setMessages(prev => [...prev, { id: placeholderId, role: 'assistant', text: full, timestamp: new Date() }]);
                } else {
                  setMessages(prev => prev.map(m => (m.id === placeholderId ? { ...m, text: full } : m)));
                }
              },
            },
          );
          responseText = out.content;
          if (out.cancelled) {
            if (!responseText.trim()) {
              // Stopped before a word arrived: nothing to keep. Put the
              // question back so retrying is one tap.
              setMessages(prev => prev.filter(m => m.id !== placeholderId));
              streamedId = null;
              setInput(prev => prev || shown);
              return;
            }
            showToast(t('iqraStopped'));
          }
          if (!responseText.trim()) {
            const ta = runTeachingAssistant();
            responseText = ta.text || t('iqraNoResults');
            teachingActions = ta.actions;
            if (ta.activeLesson) {
              lessonTopic = lang === 'ar' ? ta.activeLesson.titleAr : ta.activeLesson.titleEn;
              quickTopic = lessonTopic;
            } else if (hasDocs) {
              quickTopic = primaryTopicFromDocuments(docBundle.documents, docNames[0] || q);
              lessonTopic = quickTopic;
            }
            setConversation(prev => {
              let next = { ...prev, ...ta.memoryPatch };
              if (pendingHardPin) next = pinLesson(next, pendingHardPin, 'hard');
              return next;
            });
          } else {
            applyReplyBookkeeping();
          }
        } catch (remoteErr) {
          console.error('[iqra chat] remote AI failed', remoteErr);
          if (streamed.trim()) {
            // The connection died mid-reply. What arrived is real model text;
            // keep it and say the turn did not finish, rather than replace it
            // with a local answer that reads as if the model wrote it.
            responseText = streamed;
            applyReplyBookkeeping();
            showToast(t('iqraChatError'));
          } else if (isCapError(remoteErr)) {
            // Quota spent or live mode off: say so. This used to fall through
            // to the local knowledge-base reply below under «تحقق من
            // الإنترنت», so a teacher whose allowance was gone got an answer
            // that read like the AI's, with a message blaming their network.
            responseText = aiErrorText(remoteErr, t);
          } else {
            const ta = runTeachingAssistant();
            responseText = ta.text || t('iqraOfflineFallback');
            teachingActions = ta.actions;
            if (ta.activeLesson) {
              lessonTopic = lang === 'ar' ? ta.activeLesson.titleAr : ta.activeLesson.titleEn;
              quickTopic = lessonTopic;
            } else if (hasDocs) {
              quickTopic = primaryTopicFromDocuments(docBundle.documents, docNames[0] || q);
              lessonTopic = quickTopic;
            }
            setConversation(prev => {
              let next = { ...prev, ...ta.memoryPatch };
              if (pendingHardPin) next = pinLesson(next, pendingHardPin, 'hard');
              return next;
            });
          }
        } finally {
          abortRef.current = null;
          setCanStop(false);
        }
      }

      // Ensure teacher actions always have a topic when KB or docs matched
      if (!quickTopic && groundedResults[0]) {
        quickTopic = lang === 'ar' ? groundedResults[0].titleAr : groundedResults[0].titleEn;
        lessonTopic = quickTopic;
      }
      if (!quickTopic && hasDocs) {
        quickTopic = primaryTopicFromDocuments(docBundle.documents, docNames[0] || q);
        lessonTopic = quickTopic;
      }

      const showLessonPrep = Boolean(
        DEMO_MODE
        && (hasKBMatch || hasDocs)
        && !pedagogicalClarification
        && (quickTopic || (teachingActions && teachingActions.length > 0)),
      );

      // Why this is not just `Boolean(pedagogicalClarification)`, and why the
      // rule lives next to the classifier that consumes it: see
      // `leavesClarificationStanding`.
      awaitingClarifyRef.current = leavesClarificationStanding({
        responseText,
        hasStructuredClarification: Boolean(pedagogicalClarification),
        producedArtifact: Boolean(artifactData),
      });

      const assistantMsg: Message = {
        id: streamedId ?? (Date.now() + 1).toString(),
        role: 'assistant',
        text: responseText,
        artifactData,
        artifactProse,
        artifactMeta,
        sources: results,
        lessonTopic,
        quickTopic,
        teachingActions,
        curriculumLessonId: msgLessonId ?? undefined,
        subjectColor: msgColor ?? undefined,
        suggestions: outOfScopeSuggestions,
        pedagogicalClarification,
        clarificationQuery,
        showLessonPrep,
        timestamp: new Date(),
      };
      // Read into a const: the updater runs later, after `streamedId` is reset.
      const replaceId = streamedId;
      setMessages(prev =>
        replaceId && prev.some(m => m.id === replaceId)
          ? prev.map(m => (m.id === replaceId ? assistantMsg : m))
          : [...prev, assistantMsg],
      );
      // The placeholder is now the real answer: a throw further down must not
      // filter it out as if it were an unfinished bubble.
      streamedId = null;

      // Composer shortcuts only — never persist as floating chips in the timeline
      const nextEphemeral: EphemeralSuggestion[] = [];
      if (mode === 'teacher' && teachingActions?.length && quickTopic) {
        // Same rule as the composer chips: drop what is made or not needed,
        // lead with the next step. موادي only counts for the card's lesson.
        const prep = prepForChipsRef.current;
        const replyLessonId = taLessonId ?? memory.activeLessonId;
        nextEphemeral.push(
          ...ephemeralFromTeachingActions(
            nextStepActions(
              teachingActions,
              { ...memory, ...taPatch },
              prep.lessonId && prep.lessonId === replyLessonId ? prep : {},
            ),
            quickTopic,
            lang as 'ar' | 'en',
          ),
        );
      }
      if (outOfScopeSuggestions?.length) {
        nextEphemeral.push(
          ...outOfScopeSuggestions.map(s => ({
            id: `sug-${s.lessonId}`,
            label: s.text,
            prompt: s.text,
            lessonId: s.lessonId,
          })),
        );
      }
      // Guess, then offer: the explanation went ahead as first-time, and the
      // review framing is one tap away instead of a question asked first.
      if (offerReview && !artifactData && taLessonId) {
        const review = reviewFollowUp(q, lang as 'ar' | 'en');
        nextEphemeral.unshift({
          id: 'review-framing',
          label: review.label,
          prompt: review.prompt,
          lessonId: taLessonId,
        });
      }
      if (msgLessonId) {
        nextEphemeral.push({
          id: `open-lesson-${msgLessonId}`,
          label: lang === 'ar' ? '📖 افتح الدرس' : '📖 Open lesson',
          prompt: '',
          lessonId: msgLessonId,
          subjectColor: msgColor ?? undefined,
        });
      }
      setEphemeralSuggestions(nextEphemeral);
      } catch (err) {
        console.error('[iqra chat] sendMessage failed', err);
        const errMsg: Message = {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: t('iqraChatError'),
          timestamp: new Date(),
        };
        setMessages(prev => [...prev.filter(m => !streamedId || m.id !== streamedId), errMsg]);
        showToast(t('iqraChatError'));
        // The box was cleared on send; put the question back so trying again
        // is one tap, not retyping it. Never over something typed since.
        if (shown) setInput(prev => prev || shown);
      } finally {
        thinkingRef.current = false;
        setIsThinking(false);
        setThinkingLabel('');
        setStreamingId(null);
        setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
      }
    },
    [deepLinkColor, deepLinkLessonId, isSubjectShown, lang, messages, mode, sessionMemory, t, teachingCtx, teachingCtxLessonId, teachingCtxScope],
  );

  /**
   * Send what a deep link arrived asking for.
   *
   * Two things were wrong here and both had the same symptom — a teacher who
   * tapped a worksheet in مكتبة الدرس got an answer about a different lesson.
   *
   * **The pin was dropped.** This called `sendMessage(msg)` with no
   * `pinnedLessonId`, so the lesson that came with the link never reached
   * retrieval and the reply fell through to keyword search on the message text,
   * then to whatever lesson chat had already pinned — by default the seeded demo
   * lesson. The lesson id was passed, received, and used only to draw an
   * "Open lesson" chip.
   *
   * **And on a returning visit nothing was sent at all.** The guard required
   * `messages.length === 1`, but the welcome message is only rebuilt on language
   * change and this is a tab screen that stays mounted. So the second time a
   * teacher tapped through, the message sat in state unsent and the tap looked
   * like it had done nothing. It now appends to the conversation in progress:
   * the teacher keeps their history and the new lesson is re-pinned below.
   *
   * `thinkingRef` rather than `isThinking`: `sendMessage` bails with a "busy"
   * toast mid-flight, which would consume the deep link without answering it.
   */
  useEffect(() => {
    if (!autoSendPending || thinkingRef.current) return;
    // Wait for the welcome message, so a cold start does not answer above it.
    if (messages.length === 0) return;
    const send = autoSendPending;
    setAutoSendPending(null);
    void sendMessage(send.text, send.pinnedLessonId, undefined, undefined, send.pinnedResourceId);
  }, [messages, autoSendPending, sendMessage]);

  /**
   * Follow the deep-linked lesson in session memory too.
   *
   * Pinning the send fixes the answer; this fixes what the screen says about
   * itself. Without it `CurrentLessonCard` still names the previously selected
   * lesson — and worse, `teachingCtx` still holds it, so the *next* message the
   * teacher types drifts straight back to it. Hard, for the same reason the
   * change-lesson sheet pins hard: the teacher named this lesson by navigating
   * from it.
   */
  useEffect(() => {
    if (!autoSendPending?.pinnedLessonId) return;
    const lesson = getLessonById(autoSendPending.pinnedLessonId);
    if (!lesson) return;
    setSessionMemory(prev => pinLesson(prev, lesson, 'hard'));
    setTeachingCtx(lang === 'ar' ? lesson.titleAr : lesson.titleEn);
    setTeachingCtxLessonId(lesson.id);
    const book = getBookForLesson(lesson);
    setTeachingCtxScope(book ? { subjectId: book.subjectId, gradeId: book.gradeId } : null);
  }, [autoSendPending, lang]);

  // Handle subject-clarification chip taps (ambiguous query flow)
  const handleClarifySubject = useCallback(
    (originalQuery: string, subjectId: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      sendMessage(originalQuery, undefined, subjectId);
    },
    [sendMessage],
  );

  // Confirming a guessed lesson re-runs the original ask against that lesson —
  // `pinnedLessonId` is the same door the lesson suggestion chips already use,
  // so the confirmed turn is grounded exactly as a confident hit would be.
  const handleClarifyLesson = useCallback(
    (originalQuery: string, lessonId: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      // «على موضوعي كما كتبته» is no lesson: the same ask, built on its topic.
      if (lessonId === AS_TYPED_CHOICE) sendMessage(originalQuery, undefined, undefined, undefined, undefined, true);
      else sendMessage(originalQuery, lessonId);
    },
    [sendMessage],
  );

  // First-time vs review clarification — continue same lesson without retyping context
  const handlePedagogicalClarify = useCallback(
    (originalQuery: string, option: ClarificationOption) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const tag = option.id === 'review'
        ? (lang === 'ar' ? 'مراجعة قبل الاختبار' : 'review before the test')
        : (lang === 'ar' ? 'شرح لأول مرة' : 'first-time explanation');
      const next = originalQuery.trim()
        ? `${originalQuery.trim()} — ${tag}`
        : tag;
      // Mark lesson clarified immediately so the next turn answers fully
      setSessionMemory(prev => ({
        ...prev,
        clarifiedLessonIds: prev.activeLessonId
          ? [...new Set([...prev.clarifiedLessonIds, prev.activeLessonId])]
          : prev.clarifiedLessonIds,
      }));
      sendMessage(next, sessionMemory.activeLessonId ?? undefined);
    },
    [lang, sendMessage, sessionMemory.activeLessonId],
  );

  // One-shot composer shortcuts → user bubble in the timeline, then disappear
  const handleEphemeralPress = useCallback(
    (suggestion: EphemeralSuggestion) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setEphemeralSuggestions([]);

      // Deep-link "Open lesson" — navigate once; not a chat turn
      if (suggestion.id.startsWith('open-lesson-') && suggestion.lessonId) {
        router.push({
          pathname: '/curriculum/lesson-detail',
          params: {
            lessonId: suggestion.lessonId,
            subjectColor: suggestion.subjectColor ?? colors.primary,
          },
        });
        return;
      }

      // A ready-made URL (the times-table drill carries its own query string).
      if (suggestion.route && !suggestion.isTool && !suggestion.routeParams) {
        router.push(suggestion.route as any);
        return;
      }

      if (suggestion.route) {
        // A chip under a reply is about that reply's lesson, which may not be
        // the one on the card (`chatLessonFocus.ts`).
        const convo = conversationView(sessionMemory);
        const topic =
          (lang === 'ar' ? convo.activeTopicAr : convo.activeTopicEn) ?? '';
        router.push({
          pathname: suggestion.route as any,
          // Same params as the "+" menu: a generator opened without the
          // lesson's picker indices defaults to the first subject.
          params: suggestion.isTool
            ? {
              ...(topic ? { topic } : {}),
              ...(lessonPickerParams(convo.activeLessonId, lang as 'ar' | 'en') ?? {}),
              ...(suggestion.routeParams ?? {}),
            }
            : suggestion.routeParams,
        });
        return;
      }

      if (suggestion.prompt.trim()) {
        sendMessage(suggestion.prompt, suggestion.lessonId);
      }
    },
    [colors.primary, lang, sendMessage, sessionMemory],
  );

  const handleLessonSuggestion = useCallback((s: LessonSuggestion) => {
    // The lab sheet is reviewed content, not something to generate: post it.
    if (s.action === 'virtual-lab' && s.lessonId) {
      // The chip stays after a tap; a second one should not post it again.
      if (hasLabSheetMessage(messages, s.lessonId)) {
        showToast(t('virtualLabAlreadyPosted'));
        return;
      }
      const lab = virtualLabFor(s.lessonId, { dev: __DEV__ });
      const ctx = resolveLessonPrepContext(s.lessonId, 'ar');
      if (lab && ctx) {
        const m = virtualLabChatMessage(lab.sheet, lab.resource, ctx);
        trackEvent('virtual_lab_opened', { lessonId: s.lessonId, surface: 'chat' });
        setMessages(prev => [...prev, {
          id: Date.now().toString(), role: 'assistant', text: m.text,
          artifactData: m.data, artifactProse: m.prose, artifactMeta: m.meta,
          lessonTopic: ctx.topic, curriculumLessonId: s.lessonId, timestamp: new Date(),
        }]);
        return;
      }
    }
    const prompt = lang === 'ar' ? s.promptAr : s.promptEn;
    if (s.toolType) {
      // Recording happens after the reply; prompt carries the intent
    }
    // Starter chips are built from the picked lesson (`buildLessonSuggestions`).
    sendMessage(prompt, s.lessonId ?? sessionMemory.activeLessonId ?? undefined);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, messages, sendMessage, sessionMemory.activeLessonId, t]);


  const handleResourcePress = useCallback((type: SessionArtifact, done: boolean) => {
    const topic =
      (lang === 'ar' ? sessionMemory.activeTopicAr : sessionMemory.activeTopicEn)
      ?? '';
    if (done && topic) {
      const hw = type === 'homework' ? { isHomework: '1' } : {};
      router.push({
        pathname: resourceRoute(type) as any,
        // Without the lesson's own picker indices the tool opens on
        // Mathematics whatever the teacher is teaching — see
        // `lessonPickerParams`.
        params: {
          topic,
          ...(lessonPickerParams(sessionMemory.activeLessonId, lang as 'ar' | 'en') ?? {}),
          ...hw,
        },
      });
      return;
    }
    sendMessage(materialPrompt(type, topic, lang as 'ar' | 'en'), sessionMemory.activeLessonId ?? undefined);
  }, [lang, sendMessage, sessionMemory]);

  /**
   * The "+" menu lists only tools the conversation can carry out itself, and
   * the result lands in the thread — see `CHAT_MENU_TOOLS`. Everything that
   * opens another screen lives on the Tools tab and the lesson card.
   */
  const toolsMenuSections: MenuSection[] = [
    { id: 'all', title: '', tools: CHAT_MENU_TOOLS },
  ];

  const toolsMenuActions: MenuAction[] = DOCUMENT_UPLOAD_ENABLED
    ? [
      {
        id: 'attach-file',
        icon: 'document-attach-outline',
        label: t('chatToolsAttachFile'),
        onPress: async () => {
          setToolsMenuOpen(false);
          const picked = await pickTeachingDocuments();
          if (picked.length) {
            await addAndProcessFiles(picked, (name: string) => showToast(t('docRejected', name)));
          }
        },
      },
      {
        id: 'attach-image',
        icon: 'image-outline',
        label: t('chatToolsAttachImage'),
        onPress: async () => {
          setToolsMenuOpen(false);
          const picked = await pickTeachingImages();
          if (picked.length) {
            await addAndProcessFiles(picked, (name: string) => showToast(t('docRejected', name)));
          }
        },
      },
    ]
    : [];

  const handleToolSelect = useCallback((tool: ToolDef) => {
    setToolsMenuOpen(false);
    void Haptics.selectionAsync().catch(() => {});
    trackEvent('tool_opened', { toolId: tool.id, source: 'chat_menu' });

    const topic =
      (lang === 'ar' ? sessionMemory.activeTopicAr : sessionMemory.activeTopicEn) ?? '';

    const artifact = CHAT_NATIVE_TOOLS[tool.id];
    // Without a lesson there is nothing to generate about, so the tool's own
    // screen opens instead (it has the picker).
    //
    // The worksheet always opens its own screen: the in-chat paper had no
    // difficulty levels and no answer checking, so "+ → ورقة عمل" and the
    // board's «اصنع» gave a teacher two different worksheets for one lesson.
    if (artifact && topic && tool.id !== 'worksheet') {
      // `false` = generate rather than open: the teacher asked for the tool, not
      // for whatever was made earlier.
      handleResourcePress(artifact, false);
      return;
    }

    if (tool.route) {
      router.push({
        pathname: tool.route as any,
        params: {
          ...(topic ? { topic } : {}),
          // The lesson's grade and subject travel with the topic. A tool's own
          // `routeParams` still win — they are the explicit choice.
          ...(lessonPickerParams(sessionMemory.activeLessonId, lang as 'ar' | 'en') ?? {}),
          ...(tool.routeParams ?? {}),
        },
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleResourcePress, lang, sessionMemory]);

  // What موادي already holds for the lesson on the card, so the card's count
  // and the chips say what the board says — not only what this chat made.
  const baseLessonView = buildCurrentLessonView(sessionMemory, sessionDocs, lang as 'ar' | 'en');
  const savedForLesson = baseLessonView
    ? savedPrepArtifacts(prepMaterials, baseLessonView.topic, baseLessonView.lessonId)
    : [];
  const currentLessonView = savedForLesson.length
    ? buildCurrentLessonView(sessionMemory, sessionDocs, lang as 'ar' | 'en', savedForLesson)
    : baseLessonView;

  // «غير مطلوب» choices for the lesson on the empty-state board — the same
  // store and key as the home board, so a row skipped on one is skipped on both.
  const prepSkipKey = prepLessonKey(currentLessonView?.topic?.trim() ?? '', currentLessonView?.lessonId);
  const [prepSkips, setPrepSkips] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    loadPrepSkips(prepSkipKey).then(list => { if (live) setPrepSkips(list); });
    return () => { live = false; };
  }, [prepSkipKey]);
  const togglePrepSkip = useCallback((row: PrepRow) => {
    if (!prepSkipKey) return;
    void setPrepSkip(prepSkipKey, row.type, !row.skipped).then(setPrepSkips);
  }, [prepSkipKey]);

  // The board opens folded to one line; unfolded is remembered across launches.
  // Keyed on `user?.id` like the lesson pick: the flag is stored per user, and
  // a reload mounts this screen before the session is restored.
  const [prepBoardOpen, setPrepBoardOpen] = useState(false);
  useEffect(() => {
    let live = true;
    loadPrepBoardOpen().then(open => { if (live) setPrepBoardOpen(open); });
    return () => { live = false; };
  }, [user?.id]);
  const togglePrepBoard = useCallback(() => {
    setPrepBoardOpen(open => {
      void savePrepBoardOpen(!open);
      return !open;
    });
  }, []);

  /**
   * Class Mode entry, carried over from the retired home screen: build a deck
   * for the current lesson straight from the curriculum book and go to the
   * projector. No prep required — the teacher can start cold.
   *
   * Guarded against a second tap because the deck generation is an async round
   * trip; without it, an impatient double tap queues two decks and the second
   * overwrites the first mid-navigation.
   */
  const handleStartClass = useCallback(async () => {
    if (startingClass) return;
    const topic = currentLessonView?.topic?.trim();
    if (!topic) return;
    setStartingClass(true);
    setStartClassError('');
    setStartClassNote(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      // A «عرض الحصة» already saved for this lesson is the deck the teacher
      // meant to teach from; build a warm-up only when there is none.
      const saved = savedDeckFor(prepMaterials, topic, sessionMemory.activeLessonId);
      if (saved) {
        setPendingClassroomActivity(saved);
        trackEvent('class_started', { source: 'chat', deck: 'saved' });
        router.push('/ai-tools/classroom/presentation' as any);
        return;
      }
      // The lesson's OWN subject, not the deck builder's maths default. That
      // default was silent and wrong: `isMathContext` reads the subject name,
      // so a chemistry lesson announced as "Mathematics" came back as a deck
      // of algebra questions under the chemistry title — the teacher changed
      // the lesson and «ابدأ الحصة» still projected the previous subject.
      const activity = await buildClassDeck({
        topic,
        lang: lang as 'ar' | 'en',
        subjectId: currentLessonView?.subjectId,
        subjectName: currentLessonView?.subjectName,
        // Only when a lesson is genuinely pinned: with a free-typed topic the
        // card falls back to the demo lesson for its labels, and grounding the
        // deck on that fallback would be the very swap this fixes.
        lessonId: sessionMemory.activeLessonId,
      });
      setPendingClassroomActivity(activity);
      trackEvent('class_started', { source: 'chat', deck: 'built' });
      router.push('/ai-tools/classroom/presentation' as any);
    } catch (e) {
      // Surfacing this as a chat message would still be wrong — the teacher
      // pressed a button on a card, they did not ask a question. But saying
      // nothing at all was worse: `Haptics` is a no-op on web, so the whole
      // failure signal was a buzz that platform never plays, and the press
      // vanished. The card says what happened instead, and stays the retry.
      const failure = startClassFailure(e);
      // A spent allowance is a state to read, not a failed press: no error buzz.
      if (!failure.note) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setStartClassError(t(failure.key));
      setStartClassNote(failure.note);
    } finally {
      setStartingClass(false);
    }
  }, [
    startingClass,
    currentLessonView?.topic,
    currentLessonView?.subjectId,
    currentLessonView?.subjectName,
    sessionMemory.activeLessonId,
    prepMaterials,
    lang,
    t,
  ]);
  // Saved materials and «غير مطلوب» belong to the card's lesson; they only
  // apply when that is also the chat's own active lesson, not the default one
  // the card falls back to.
  const chipsShareCardLesson = !!sessionMemory.activeLessonId
    && currentLessonView?.lessonId === sessionMemory.activeLessonId;
  prepForChipsRef.current = currentLessonView
    ? { lessonId: currentLessonView.lessonId, saved: savedForLesson, skipped: prepSkips }
    : {};
  const lessonSuggestions = buildLessonSuggestions(
    sessionMemory,
    lang as 'ar' | 'en',
    sessionDocs.some(d => d.status === 'ready'),
    chipsShareCardLesson ? { saved: savedForLesson, skipped: prepSkips } : {},
    { dev: __DEV__ },
  );
  const suggestions = lessonSuggestions.length > 0
    ? []
    : SUGGESTIONS[mode][lang as 'ar' | 'en'];
  /**
   * The starting actions, in one place.
   *
   * They render inside the intro while the thread is empty and above the
   * composer once it isn't — the same chips either way, so "جهّز خطة الدرس"
   * does not become a different affordance halfway through a conversation.
   */
  // The lab chip is the lesson's own material, so it must stay reachable where
  // the starter row is not shown: under the readiness board, and once a reply's
  // follow-up chips have replaced the starter row.
  const labChip = lessonSuggestions.find(s => s.action === 'virtual-lab');
  // Each chip wears its tool's own drawing and colour (CONCEPTS), as on the
  // Tools tab. They were all teal text on one teal tint behind a font emoji,
  // so «جهّز خطة الدرس» and «جهّز ورقة عمل» read as the same button.
  const chipIcon = (sug: (typeof lessonSuggestions)[number]): Concept | null =>
    sug.toolType ? CONCEPTS[sug.toolType]
      : sug.action === 'virtual-lab'
      ? { icon: CORNERS.lab.icon as IconName, glyph: CORNERS.lab.drawing, color: CORNERS.lab.light.primary }
      : null;
  const lessonChip = (sug: (typeof lessonSuggestions)[number]) => {
    const concept = chipIcon(sug);
    return {
      key: sug.id,
      // Without a drawing the emoji is the only cue left, so it stays.
      label: concept ? (lang === 'ar' ? sug.labelAr : sug.labelEn) : `${sug.emoji} ${lang === 'ar' ? sug.labelAr : sug.labelEn}`,
      concept,
      onPress: () => handleLessonSuggestion(sug),
    };
  };
  const starterChips = (variant: 'intro' | 'composer', labOnly = false) => {
    if (labOnly && !labChip) return null;
    const items: { key: string; label: string; concept: Concept | null; onPress: () => void }[] = labOnly && labChip
      ? [lessonChip(labChip)]
      : lessonSuggestions.length > 0
      ? lessonSuggestions.map(lessonChip)
      : suggestions.map((sug, i) => ({
        key: `s-${i}`,
        label: sug.text,
        concept: null,
        onPress: () => sendMessage(sug.text, sug.lessonId),
      }));
    const wide = variant === 'intro' && isDesktop;
    if (items.length === 0) return null;

    return (
      <View
        style={[
          variant === 'intro' ? styles.introChips : styles.composerChips,
          wide && styles.introChipsWide,
          { flexDirection: isRTL ? 'row-reverse' : 'row' },
        ]}
      >
        {items.map(item => (
          <Pressable
            key={item.key}
            onPress={item.onPress}
            accessibilityRole="button"
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.chip,
              wide && styles.chipWide,
              { flexDirection: isRTL ? 'row-reverse' : 'row' },
              // A tool chip sits on the card so its colour is the one that
              // speaks; a plain question chip keeps the brand tint.
              item.concept
                ? {
                  backgroundColor: hovered || pressed ? colors.secondary : colors.card,
                  borderColor: hovered ? readableOn(item.concept.color, colors.card, 3) : colors.border,
                }
                : { backgroundColor: colors.secondary, borderColor: colors.primary + '2E' },
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            {item.concept ? (
              <ConceptIcon
                icon={item.concept.icon}
                glyph={item.concept.glyph}
                size={wide ? ICON.lg : ICON.md}
                color={readableOn(item.concept.color, colors.card, 3)}
              />
            ) : null}
            <Text
              style={[
                styles.chipText,
                wide && styles.chipTextWide,
                { color: item.concept ? colors.foreground : colors.primary, fontFamily: 'ReadexPro_500Medium' },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
    );
  };

  /**
   * The readiness board for the empty state, or null.
   *
   * Phone and narrow web only: on desktop the workspace home carries it, and
   * repeating it here would be the same five rows twice on one window. Hidden
   * once the conversation starts — it answers "what is missing", which stops
   * being the question the moment the teacher has asked one.
   *
   * Folded to one line by default, and unfolded it lists only what is still
   * missing: five full rows used to fill the phone before a word was typed.
   */
  const introPrepBoard = (() => {
    if (isDesktop || messages.length > 1) return null;
    const topic = currentLessonView?.topic?.trim() ?? '';
    const rows = buildPrepBoard(prepMaterials, topic, currentLessonView?.lessonId, prepSkips);
    const readyCount = rows.filter(r => r.done).length;
    // The lesson's own grade and subject, never the picker's index 0 — see the
    // subjectIdx trap in CLAUDE.md. `topicPickerParams` grounds a free-typed
    // topic; both return null when the lesson is unknown, and then the tool
    // opens on its own defaults rather than on a wrong subject.
    const idx =
      lessonPickerParams(currentLessonView?.lessonId, lang as 'ar' | 'en') ??
      topicPickerParams(topic, lang as 'ar' | 'en');
    // The lesson id too: a title does not identify a lesson (Slides reads it).
    const lessonId = currentLessonView?.lessonId;
    const toolParams = { ...(topic ? { topic } : {}), ...(idx ?? {}), ...(lessonId && topic ? { lessonId } : {}) };
    return (
      <View style={{ width: '100%', marginTop: 14, gap: 8 }}>
        {/* A phone was never asked to set up a class or a timetable: the
            only prompt lived on the desktop Today screen, and Classes and
            Schedule sit under Profile. */}
        {setupNeed ? (
          <View
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              gap: 10,
              padding: 12,
              borderRadius: 12,
              backgroundColor: colors.secondary,
            }}
          >
            <Ionicons name={setupNeed === 'class' ? 'people-outline' : 'calendar-outline'} size={20} color={colors.primary} />
            <Text style={{ flex: 1, fontSize: 14, lineHeight: 22, fontFamily: 'Almarai_400Regular', color: colors.foreground, textAlign: isRTL ? 'right' : 'left' }}>
              {t('chatSetupTitle')}
            </Text>
            <Pressable
              onPress={() => router.push((setupNeed === 'class' ? '/classes' : '/schedule') as never)}
              accessibilityRole="button"
              style={({ pressed }) => ({ backgroundColor: colors.primary, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, opacity: pressed ? 0.85 : 1 })}
            >
              <Text style={{ color: colors.primaryForeground, fontSize: 13, fontFamily: 'ReadexPro_600SemiBold' }}>
                {t(setupNeed === 'class' ? 'chatSetupClass' : 'chatSetupSchedule')}
              </Text>
            </Pressable>
          </View>
        ) : null}
        {periodLine ? (
          <View
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignSelf: isRTL ? 'flex-end' : 'flex-start',
              alignItems: 'center',
              gap: 6,
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 4,
              backgroundColor: colors.secondary,
            }}
          >
            <Ionicons name="time-outline" size={14} color={colors.primary} />
            <Text style={{ fontSize: 13, fontFamily: 'ReadexPro_600SemiBold', color: colors.primary }}>{periodLine}</Text>
          </View>
        ) : null}
        <LessonPrepBoard
          rows={rows}
          colors={colors}
          isRTL={isRTL}
          isAr={lang === 'ar'}
          compact
          disabled={!topic}
          title={t('homePrepTitle')}
          readyLabel={t('homeReady', rows.filter(r => r.done).length, rows.filter(r => !r.skipped).length)}
          openLabel={t('homeOpen')}
          makeLabel={t('homePrepMake')}
          createLabel={t('homePrepCreate')}
          notYetLabel={t('homePrepNotYet')}
          doneLabel={t('homePrepDone')}
          onOpen={(row) =>
            row.material && router.push({ pathname: '/workspace/view', params: { id: row.material.id } })
          }
          onMake={(row) => router.push({ pathname: row.route as never, params: toolParams as never })}
          onToggleSkip={togglePrepSkip}
          skipLabel={t('homePrepSkip')}
          skipShortLabel={t('homePrepSkipShort')}
          skippedLabel={t('homePrepSkipped')}
          restoreLabel={t('homePrepRestore')}
          classLabelFor={(id) => classNameFor(prepClasses, id, lang as 'ar' | 'en')}
          onOpenAll={() => router.push({ pathname: '/workspace', params: { q: topic } })}
          allCopiesLabel={t('homePrepAllCopies')}
          fold={{
            open: prepBoardOpen,
            onToggle: togglePrepBoard,
            toggleLabel: t('homePrepFoldHint'),
            allReadyLabel: t('homePrepAllReady'),
            showReadyLabel: topic ? t('homePrepShowReady', readyCount) : '',
            onShowReady: () => router.push({ pathname: '/workspace', params: { q: topic } }),
          }}
        />
      </View>
    );
  })();

  const livePrepProgress = DEMO_MODE
    ? buildPrepProgressView(sessionMemory, lang as 'ar' | 'en', chipsShareCardLesson ? savedForLesson : [])
    : null;
  const lastPrepMessageId = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]?.role === 'assistant' && messages[i]?.showLessonPrep) {
        return messages[i]!.id;
      }
    }
    return null;
  })();

  /*
    The canvas opens itself the moment a material exists, and only on desktop:
    generating a lesson plan and then having to ask for it full-size is the
    letterbox problem with an extra click in front of it. It stays on the
    message, so scrolling the thread does not change what is on the canvas.
  */
  const lastArtifactMessageId = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]?.artifactData && messages[i]?.artifactMeta) return messages[i]!.id;
    }
    return null;
  })();
  useEffect(() => {
    if (!isDesktop || !lastArtifactMessageId) return;
    setCanvasMessageId(lastArtifactMessageId);
  }, [isDesktop, lastArtifactMessageId]);

  const canvasMessage = isDesktop && canvasMessageId
    ? messages.find(m => m.id === canvasMessageId) ?? null
    : null;
  const canvasOpen = Boolean(canvasMessage);
  /** Narrowed once here so the canvas's edit callback needs no cast. */
  const canvasPlan =
    canvasMessage?.artifactData?.kind === 'lesson-plan' ? canvasMessage.artifactData : null;
  /** Desktop and nothing said yet — the intro and the composer are centred together. */
  const emptyDesktop = isDesktop && messages.length <= 1;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
     <View style={{ flex: 1, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
      <View
        style={
          canvasOpen
            ? {
                // Wide enough for a readable reply, narrow enough that the
                // material — not the transcript — is what the window is for.
                width: 430,
                flexGrow: 0,
                flexShrink: 0,
                backgroundColor: colors.card,
                borderEndWidth: 1,
                borderEndColor: colors.border,
              }
            : { flex: 1 }
        }
      >
      {/* ─── Header ────────────────────────────────────────────────── */}
      {isDesktop ? (
        /*
          Desktop keeps the one thing this band carried that the window does
          not already say: the demo pill. The mark and the wordmark moved to
          the nav rail, which is permanent — repeating them here cost ~110px
          above every screen to name an app the teacher is already inside.
          The pill stays, and stays visible, because hiding it would let
          sample content read as real.
        */
        <View
          style={[
            styles.deskHeader,
            centered,
            { flexDirection: isRTL ? 'row-reverse' : 'row', paddingTop: topPad + 8 },
          ]}
        >
          <AiSourceBadge isRTL={isRTL} />
        </View>
      ) : (
      <View
        style={[
          styles.header,
          {
            paddingTop: topPad + 12,
            backgroundColor: colors.card,
            borderBottomColor: colors.border,
          },
        ]}
      >
        {/*
          Identity only.
          The header used to carry the mark, the wordmark, a tagline, the demo
          label and a scrolling strip of tool chips — five things above a
          conversation that had not started yet, on a phone where that strip
          cost a third of the screen. The chips are actions, so they belong
          where the teacher is acting: in the thread while it is empty, above
          the composer once it isn't. What is left here is the logo, plus the
          demo pill, which stays because hiding it would let sample content
          read as real.
        */}
        {/*
          One row: the mark at the start, the demo pill at the end. The pill
          once had its own line because it collided with a CENTRED brand
          (~85px) at 170-200px wide; pinned to opposite ends they fit a 360px
          phone with room to spare, and the header loses a row.
          The pill stays visible — hiding it would let sample content read
          as real.
        */}
        <View style={[styles.headerTop, centered, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={[styles.brandCentre, isRTL && { flexDirection: 'row-reverse' }]}>
            <IqraaMark size={28} tone="brand" />
            <Text style={[styles.brandWord, { color: colors.foreground }]}>
              {t('appName')}
            </Text>
          </View>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4 }}>
            <AiSourceBadge isRTL={isRTL} />
            <NotificationBell />
          </View>
        </View>
      </View>
      )}

      {/* ─── Current lesson (persistent, collapses on scroll) ───────── */}
      {currentLessonView ? (
        <View style={isDesktop ? [centered, styles.lessonSlotWide] : undefined}>
        <CurrentLessonCard
          lesson={currentLessonView}
          collapsed={lessonCardCollapsed}
          isRTL={isRTL}
          lang={lang as 'ar' | 'en'}
          colors={colors}
          startClassLabel={t('startClass')}
          startClassBusy={startingClass}
          startClassError={startClassError}
          startClassNote={startClassNote}
          onStartClass={handleStartClass}
          changeLabel={t('changeLesson')}
          clearLabel={t('unpinLesson')}
          uploadedLabel={(n) => t('lessonUploadedFiles', n)}
          onChangeLesson={() => setChangeLessonOpen(true)}
          onToggleCollapse={() => setLessonCardCollapsed(c => !c)}
          onClear={() => {
            setSessionMemory(prev => ({ ...prev, lessonPin: 'none', conversation: null }));
            setTeachingCtx('');
            setTeachingCtxLessonId(null);
            setTeachingCtxScope(null);
          }}
          // The board right below it is already counting, from better data.
          hideCount={Boolean(introPrepBoard)}
          // «0/5» alone does not say five of what; the window has room to.
          readyLabel={(done, total) => t('homeReady', done, total)}
          readyInline={isDesktop}
          // The lesson's subject, as an edge bar — Today's band does the same job.
          accent={subjectChipColor(currentLessonView.subjectId, colors.card)}
          // A band welded to both window edges on desktop; a card over the
          // thread it describes here.
          containerStyle={
            isDesktop
              ? { borderRadius: 14, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }
              : undefined
          }
        />
        </View>
      ) : null}

      {(
        <ContextBanner
          colors={colors}
          isRTL={isRTL}
          lang={lang as 'ar' | 'en'}
          t={t}
          currentTopic={teachingCtx}
          hidePill
          externalOpen={changeLessonOpen}
          onExternalOpenChange={onPickerOpenChange}
          onGlobalPick={(pick) => {
            // Changing the lesson in chat updates the app-wide context too —
            // home and the tools hub follow (one source of truth).
            setPeriodLine(''); // no longer the timetable's lesson
            void saveLessonPick({
              topic: pick.topic,
              unitOrder: null,
              subjectId: pick.subjectId,
              gradeId: pick.gradeId,
              lessonId: pick.lessonId,
            });
          }}
          onContextChange={(ctx, pick) => {
            setTeachingCtx(ctx);
            setTeachingCtxLessonId(pick?.lessonId ?? null);
            setTeachingCtxScope(pick ? { subjectId: pick.subjectId, gradeId: pick.gradeId } : null);
            if (!ctx.trim()) return;
            const picked = resolvePickedLesson(ctx, pick, lang as 'ar' | 'en');
            if (picked) {
              setSessionMemory(prev => pinLesson(prev, picked, 'hard'));
            } else {
              // No curriculum lesson behind this topic. Drop the previous
              // lesson id as well as its title: keeping it left every
              // generator — and «ابدأ الحصة» — grounded on the lesson the
              // teacher just navigated away from, while the card showed the
              // new topic. Both language fields move together for the same
              // reason; a half-updated pair reads as the old lesson in the
              // other language.
              const topic = ctx.trim();
              setSessionMemory(prev => ({
                ...prev,
                activeLessonId: null,
                activeTopicAr: topic,
                activeTopicEn: topic,
                lessonPin: 'hard',
                // A new pick starts the conversation on it (as `pinLesson` does).
                conversation: null,
              }));
            }
          }}
          onAsk={(topic, pick) => {
            if (skipNextAsk.current) { skipNextAsk.current = false; return; } // picked from Today/the lesson bar: no overview in a chat nobody is looking at
            // `onContextChange` just fired and queued the pin update for this
            // same topic, but React hasn't applied it yet — `sessionMemory`
            // in this closure is still the *previous* lesson. Passing that
            // stale id here as `pinnedLessonId` forced sendMessage's pipeline
            // to keep answering about the lesson the teacher just left.
            // Resolve fresh, the same way onContextChange does, so both agree
            // on the lesson that was actually just picked.
            const picked = resolvePickedLesson(topic, pick, lang as 'ar' | 'en');
            // Same trap the subject line used to have: this used to say
            // "Grade 10" unconditionally, which misdescribed the lesson to
            // the model for every Grade 9 pick.
            const grade = CONTEXT_GRADES.find(g => g.id === pick?.gradeId) ?? CONTEXT_GRADES[0];
            sendMessage(
              lang === 'ar'
                ? `أدرّس "${topic}" ${grade ? `لطلبة ${grade.nameAr}` : 'للصف العاشر'}. أعطني نظرة شاملة عن الموضوع مع أهم مفاهيمه.`
                : `I'm teaching "${topic}" to ${grade?.name ?? 'Grade 10'} students. Give me a comprehensive overview of this topic with key concepts.`,
              picked?.id ?? undefined,
            );
          }}
        />
      )}

      {/* ─── Messages ──────────────────────────────────────────────── */}
      {/*
        Desktop, nothing said yet: the intro, its chips and the composer are one
        offer, so they are centred as a group between two spacers. The list
        stops growing, and the composer stays where it was in the tree — it is
        the same TextInput before and after the first send, so focus survives.
        The spacers are `null` once there is a thread, which keeps every other
        sibling in its slot.
      */}
      {emptyDesktop ? <View style={{ flex: 1 }} /> : null}
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={m => m.id}
        extraData={streamingId}
        style={emptyDesktop ? { flexGrow: 0, flexShrink: 1 } : { flex: 1 }}
        /*
          An empty thread used to pin its intro to the top of a 900px-tall
          window with the composer welded to the bottom, and nothing in
          between: ~250px of nothing separated the offer from the box that
          answers it. Now the composer sits right under the chips.
        */
        contentContainerStyle={[
          styles.messageList,
          centered,
          emptyDesktop && styles.messageListEmpty,
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          if (y > 48 && !lessonCardCollapsed) setLessonCardCollapsed(true);
        }}
        scrollEventThrottle={16}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => (
          <MessageBubble
            message={item}
            colors={colors}
            isRTL={isRTL}
            onLongPress={item.role === 'assistant' && !item.appHelp && !item.toolAsk ? () => handleExportMessage(item) : undefined}
            onCopy={item.role === 'assistant' && item.id !== streamingId ? handleCopyMessage : undefined}
            onExport={item.role === 'assistant' && item.id !== streamingId ? handleExportMessage : undefined}
            onSaveMaterial={item.role === 'assistant' ? handleSaveMaterial : undefined}
            onAddToClass={item.role === 'assistant' ? handleAddToClass : undefined}
            onPresentMaterial={item.role === 'assistant' ? handlePresentMaterial : undefined}
            onOpenCanvas={isDesktop && item.role === 'assistant' ? (m) => setCanvasMessageId(m.id) : undefined}
            onCanvas={item.id === canvasMessageId}
            busyMaterial={materialBusyId === item.id}
            copyLabel={t('iqraCopyMessage')}
            exportLabel={t('iqraExportMessage')}
            onClarifySubject={handleClarifySubject}
            onClarifyLesson={handleClarifyLesson}
            onPedagogicalClarify={handlePedagogicalClarify}
            onPlacePress={handleEphemeralPress}
            introName={currentLessonView?.topic?.trim() ? t('iqraAgentAsk', currentLessonView.topic.trim()) : t('iqraAgentName')}
            // The heading names the lesson, so it wears the lesson's subject —
            // on the page ground, not on a card. No lesson, no subject: brand teal.
            introColor={currentLessonView?.topic?.trim() ? subjectChipColor(currentLessonView.subjectId, colors.background) : undefined}
            introPitch={t('iqraAgentPitch')}
            // Only while the thread is still just the intro — otherwise the
            // same three chips appear twice on one screen.
            // Nor the lesson chips under the readiness board: its rows already are
            // «جهّز خطة الدرس» / «جهّز ورقة عمل», the same actions twice — but
            // the lab chip is not one of those rows, so it stays, alone.
            introActions={
              item.id === 'welcome' && messages.length <= 1
                ? (introPrepBoard && lessonSuggestions.length > 0 ? starterChips('intro', true) : starterChips('intro'))
                : null
            }
            introBoard={item.id === 'welcome' ? introPrepBoard : null}
            t={t}
            onEditArtifact={handleEditArtifact}
            prepProgress={
              item.id === lastPrepMessageId ? livePrepProgress : null
            }
          />
        )}
        ListFooterComponent={
          isThinking && !streamingId ? (
            <View style={[styles.thinkingRow, isRTL && { flexDirection: 'row-reverse' }]}>
              <IqraaMark size={34} tone="soft" thinking style={styles.avatar} />
              <View style={[styles.thinkingBubble, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.thinkingText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
                  {thinkingLabel || t('iqraTyping')}
                </Text>
              </View>
            </View>
          ) : null
        }
      />

      {/*
        Standing shortcuts, above the composer.
        Shown once the intro has scrolled out of the way, and only when the
        one-shot follow-ups below are not — two chip strips stacked on a phone
        is the clutter this change set out to remove.
        Not under an answer about the app: «جهّز خطة الدرس» next to «where is
        Settings» offers a lesson to someone who asked for a screen. Nor under a
        question back to the teacher («أيّ مادة تقصد؟»): it carries its own
        choices, and «جهّز ورقة عمل» under «أريد ورقة عمل → أيّ مادة؟» repeats
        the ask instead of answering it.
      */}
      {ephemeralSuggestions.length === 0 && !isThinking && messages.length > 1
        && !messages[messages.length - 1]?.appHelp && !messages[messages.length - 1]?.toolAsk
        && !asksTheTeacher(messages[messages.length - 1]) ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          // A horizontal ScrollView ignores alignSelf on its *content*, so the
          // column cap has to sit on the view itself — without it the chips
          // ran along the window edge instead of the thread they belong to.
          style={[
            {
              maxHeight: 48,
              backgroundColor: isDesktop ? 'transparent' : colors.card,
              borderTopWidth: isDesktop ? 0 : StyleSheet.hairlineWidth,
              borderTopColor: colors.border,
            },
            isDesktop && centered,
          ]}
          contentContainerStyle={[
            styles.docActionsScroll,
            centered,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          {starterChips('composer')}
        </ScrollView>
      ) : null}

      {/* ─── Ephemeral input shortcuts (composer only — leave the timeline) ── */}
      {ephemeralSuggestions.length > 0 && !isThinking ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[
            {
              maxHeight: 48,
              backgroundColor: isDesktop ? 'transparent' : colors.card,
              borderTopWidth: isDesktop ? 0 : StyleSheet.hairlineWidth,
              borderTopColor: colors.border,
            },
            isDesktop && centered,
          ]}
          contentContainerStyle={[
            styles.docActionsScroll,
            centered,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          {labChip ? (
            <Pressable
              key={labChip.id}
              onPress={() => handleLessonSuggestion(labChip)}
              style={({ pressed }) => [
                styles.docActionChip,
                {
                  borderColor: colors.primary + '55',
                  backgroundColor: colors.secondary,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text style={{ fontFamily: 'ReadexPro_500Medium', fontSize: 12, color: colors.foreground }}>
                {`${labChip.emoji} ${lang === 'ar' ? labChip.labelAr : labChip.labelEn}`}
              </Text>
            </Pressable>
          ) : null}
          {ephemeralSuggestions.map(suggestion => (
            <Pressable
              key={suggestion.id}
              onPress={() => handleEphemeralPress(suggestion)}
              style={({ pressed }) => [
                styles.docActionChip,
                {
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  alignItems: 'center',
                  gap: SPACE.xs,
                  borderColor: colors.primary + '55',
                  backgroundColor: colors.secondary,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              {suggestion.toolType ? (
                <ConceptIcon
                  icon={CONCEPTS[suggestion.toolType].icon}
                  glyph={CONCEPTS[suggestion.toolType].glyph}
                  size={ICON.sm}
                  color={readableOn(CONCEPTS[suggestion.toolType].color, colors.secondary, 3)}
                />
              ) : null}
              <Text style={{ fontFamily: 'ReadexPro_500Medium', fontSize: 12, color: colors.foreground }}>
                {suggestion.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {/* ─── Input Bar ─────────────────────────────────────────────── */}
      <View
        style={[
          styles.inputBar,
          {
            backgroundColor: isDesktop ? 'transparent' : colors.card,
            borderTopColor: colors.border,
            // The tab bar is display:none on desktop but still measures 84px,
            // which is the band of dead space that sat under the composer.
            borderTopWidth: isDesktop ? 0 : 1,
            // With the keyboard open the tab bar is hidden and the screen ends
            // at the keyboard's top edge, so neither the tab bar's height nor
            // the home-indicator inset belongs under the composer any more.
            paddingBottom: isDesktop ? 22 : keyboardVisible ? 8 : tabBarHeight + Math.max(insets.bottom, 8),
            // Desktop pads INSIDE the column below, as the lesson strip and the
            // thread do. Padding out here made the composer 820px against their
            // 788px — a 16px step on each side.
            paddingHorizontal: isDesktop ? 0 : 12,
            paddingTop: emptyDesktop ? 18 : 10,
          },
        ]}
      >
        <View style={[centered, isDesktop && { paddingHorizontal: 16 }]}>
        {DOCUMENT_UPLOAD_ENABLED ? (
          <DocumentAttachmentBar
            isRTL={isRTL}
            chipsOnly
            showAttachButtons={false}
            onDocumentsReady={handleDocumentsReady}
            onRejectedFile={(name) => showToast(t('docRejected', name))}
          />
        ) : null}
        <View
          style={[
            styles.inputWrap,
            { backgroundColor: colors.muted, borderRadius: 24 },
            // A card on the page ground, not a tinted slot inside a bar: on
            // desktop the bar around it is gone, so the composer has to carry
            // its own edge.
            isDesktop && {
              backgroundColor: colors.card,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: colors.border,
              paddingVertical: 10,
              paddingHorizontal: 12,
              shadowColor: '#1E1B5E',
              shadowOpacity: 0.07,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 4 },
            },
            // Focus shows on the pill itself. The web default was a hard black
            // rectangle around the bare textarea, inside the rounded pill.
            !isDesktop && { borderWidth: 1.5, borderColor: 'transparent' },
            inputFocused && { borderColor: colors.primary },
            isRTL && { flexDirection: 'row-reverse' },
          ]}
        >
          {/*
            One "+" instead of a row of icons. It opens every teaching tool plus
            the upload actions, so the composer gains the whole catalog without
            gaining a single pixel of chrome.
          */}
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              setToolsMenuOpen(true);
            }}
            style={({ pressed }) => [
              styles.plusBtn,
              // A bare «+» is the only door to the whole tool catalogue; a
              // mouse has room to say so. A phone keeps the 34px circle.
              isDesktop && styles.plusBtnLabelled,
              isDesktop && { flexDirection: isRTL ? 'row-reverse' : 'row' },
              { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('chatToolsTitle')}
            hitSlop={5}
          >
            <Ionicons name="add" size={20} color={colors.primary} />
            {isDesktop ? (
              <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
                {t('chatToolsTitle')}
              </Text>
            ) : null}
          </Pressable>
          <TextInput
            ref={composerRef}
            // Web only: a one-row <textarea> that `fitTextareaHeight` grows. Native
            // sizes its own multiline input, and `rows` there is Android's line count.
            {...(Platform.OS === 'web' ? { rows: 1 } : {})}
            style={[
              styles.input,
              // Web's one line is as tall as the send button, so a single line of
              // text sits level with the buttons instead of on the bottom edge.
              Platform.OS === 'web' && styles.inputWeb,
              isDesktop && styles.inputWide,
              { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' },
            ]}
            placeholder={t(DOCUMENT_UPLOAD_ENABLED ? 'iqraPlaceholderDocs' : 'iqraPlaceholder')}
            placeholderTextColor={colors.mutedForeground}
            // A placeholder is not a label: it is the first thing a screen
            // reader skips and the first thing sighted users lose, the moment
            // they start typing. The name and the instructions have to outlive
            // the empty field.
            accessibilityLabel={t('iqraInputLabel')}
            accessibilityHint={t('iqraInputHint')}
            value={input}
            onChangeText={setInput}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            multiline
            maxLength={800}
            onSubmitEditing={() => sendMessage(input)}
            // Web: a multiline input never reaches `onSubmitEditing` without
            // `blurOnSubmit`, which would also drop focus after every send. So
            // Enter is decided here (Shift+Enter still breaks the line), and
            // the default is prevented so no newline lands in the field.
            onKeyPress={
              Platform.OS === 'web'
                ? (e) => {
                    const ne = e.nativeEvent as { key?: string; shiftKey?: boolean; isComposing?: boolean };
                    if (shouldSendOnEnter({ key: ne.key, shiftKey: !!ne.shiftKey, isComposing: !!ne.isComposing })) {
                      e.preventDefault();
                      sendMessage(input);
                    }
                  }
                : undefined
            }
          />
          {canStop ? (
            <Pressable
              onPress={stopReply}
              accessibilityRole="button"
              accessibilityLabel={t('iqraStop')}
              hitSlop={3}
              style={({ pressed }) => [
                styles.sendBtn,
                { backgroundColor: colors.foreground, borderRadius: RADIUS.pill, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Ionicons name="stop" size={16} color={colors.background} />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => sendMessage(input)}
              disabled={!input.trim() || isThinking}
              accessibilityRole="button"
              accessibilityLabel={t('iqraSend')}
              hitSlop={3}
              style={({ pressed }) => [
                styles.sendBtn,
                {
                  backgroundColor: input.trim() ? colors.primary : colors.muted,
                  borderRadius: 20,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              {/* Up, not a mirrored arrow: in RTL a bare left arrow in a disc
                  reads as "back", and it sat beside the browser's own. */}
              <Ionicons
                name="arrow-up"
                size={20}
                color={input.trim() ? colors.primaryForeground : colors.mutedForeground}
              />
            </Pressable>
          )}
        </View>
        </View>
      </View>
      {/* Heavier than the one above, so the group sits a little above centre. */}
      {emptyDesktop ? <View style={{ flex: 1.4 }} /> : null}
      </View>

      {canvasMessage ? (
        <MaterialCanvas
          title={canvasMessage.artifactMeta?.title ?? t('canvasTitle')}
          subtitle={[canvasMessage.artifactMeta?.subject, canvasMessage.artifactMeta?.grade]
            .filter(Boolean)
            .join(' • ')}
          data={canvasMessage.artifactData}
          text={documentTextFor(canvasMessage)}
          colors={colors}
          isRTL={canvasMessage.artifactMeta?.lang ? canvasMessage.artifactMeta.lang === 'ar' : isRTL}
          t={canvasMessage.artifactMeta?.lang ? getT(canvasMessage.artifactMeta.lang) : t}
          closeLabel={t('canvasClose')}
          onClose={() => setCanvasMessageId(null)}
          onEditPlan={
            canvasPlan
              ? (field, value) =>
                  handleEditArtifact(canvasMessage.id, {
                    kind: 'lesson-plan',
                    plan: { ...canvasPlan.plan, [field]: value },
                  })
              : undefined
          }
          actions={[
            ...(canvasMessage.artifactData && canPresentArtifact(canvasMessage.artifactData)
              ? [{
                  id: 'present',
                  label: t('iqraPresentMaterial'),
                  icon: 'tv-outline' as const,
                  primary: true,
                  disabled: materialBusyId === canvasMessage.id,
                  onPress: () => handlePresentMaterial(canvasMessage),
                }]
              : []),
            {
              id: 'save',
              label: canvasMessage.savedMaterialId ? t('iqraSavedMaterial') : t('iqraSaveMaterial'),
              icon: canvasMessage.savedMaterialId
                ? ('checkmark-circle' as const)
                : ('bookmark-outline' as const),
              disabled: materialBusyId === canvasMessage.id,
              onPress: () => { void handleSaveMaterial(canvasMessage); },
            },
            {
              id: 'export',
              label: t('iqraExportMessage'),
              icon: 'share-outline' as const,
              onPress: () => handleExportMessage(canvasMessage),
            },
          ]}
        />
      ) : null}
     </View>
      <ComposerToolsMenu
        visible={toolsMenuOpen}
        onClose={() => setToolsMenuOpen(false)}
        colors={colors}
        isRTL={isRTL}
        title={t('chatToolsTitle')}
        contextLabel={
          currentLessonView?.unitLesson ? t('chatToolsFor', currentLessonView.unitLesson) : undefined
        }
        actions={toolsMenuActions}
        sections={toolsMenuSections}
        labelFor={(tool) => t(tool.titleKey as any)}
        descFor={(tool) => t(tool.descKey as any)}
        badgeFor={(tool) => {
          const key = toolBadgeKey(tool, newTools);
          return key ? t(key as any) : null;
        }}
        onSelectTool={handleToolSelect}
      />
      <ExportMenu
        visible={exportVisible}
        onClose={() => setExportVisible(false)}
        isRTL={isRTL}
        loadingPDF={loadingPDF}
        loadingWord={loadingWord}
        copyChoice={exportDoc ? { value: exportCopy, onChange: setExportCopy } : undefined}
        printStyle={exportDoc ? { value: printStyle, onChange: setPrintStyle } : undefined}
        onShare={async () => {
          setExportVisible(false);
          const key = shareToastKey(await shareAsText(exportDocs()?.text ?? exportText, currentLessonView?.topic ?? 'Iqrra'));
          if (key) showToast(t(key));
        }}
        onCopy={async () => {
          setExportVisible(false);
          await copyToClipboard(exportDocs()?.text ?? exportText);
          showToast(t('copiedToClipboard'));
        }}
        onPDF={async () => {
          setLoadingPDF(true);
          try {
            const html = exportDocs()?.html
              ?? `<html><body dir="${isRTL ? 'rtl' : 'ltr'}" style="font-family: sans-serif; padding: 24px; white-space: pre-wrap;">${exportText.replace(/</g, '&lt;')}</body></html>`;
            await exportAsPDF(html, `iqra-${Date.now()}.pdf`);
          } finally {
            setLoadingPDF(false);
            setExportVisible(false);
          }
        }}
        onWord={async () => {
          setLoadingWord(true);
          try {
            const built = exportDocs();
            if (built) await exportBuiltWord(built.word, `iqra-${Date.now()}`);
            else await exportAsWord(exportText, `iqra-${Date.now()}`, isRTL);
          } finally {
            setLoadingWord(false);
            setExportVisible(false);
          }
        }}
        labels={{
          title: t('exportTitle'),
          shareLabel: t('exportShareText'),
          shareSub: t('exportShareTextSub'),
          copyLabel: t('exportCopy'),
          copySub: t('exportCopySub'),
          pdfLabel: t('exportPDF'),
          pdfSub: t('exportPDFSub'),
          wordLabel: t('exportWord'),
          wordSub: t('exportWordSub'),
          cancel: t('cancel'),
        }}
      />
      <ClassPickerSheet
        visible={classPromptFor !== null}
        selectedClassId={classPromptCurrent}
        onClose={closeClassPrompt}
        multiple
        onPick={picks => { void attachMaterialToClass(picks); }}
        onClear={() => { void detachMaterialFromClass(); }}
      />
      <Toast visible={toastVisible} message={toastMsg} onHide={() => setToastVisible(false)} />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
/** Reading column. Chat is prose; past ~760px the line length stops being readable. */
const CONTENT_MAX_WIDTH = 760;

const styles = StyleSheet.create({
  header: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: 10 },
  // `center`, not `space-between`: the brand is now this row's only child, and
  // space-between would pin a lone child to the start — which is exactly where
  // إقرأ used to sit.
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16 },
  // Replaces the old `brandRow`, which space-between pinned to the row's start.
  brandCentre: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  // Desktop: no card, no border, no logo — one row holding the demo pill,
  // aligned to the start edge of the same column the thread uses.
  deskHeader: { alignItems: 'center', paddingHorizontal: 16, paddingBottom: 2 },
  lessonSlotWide: { paddingHorizontal: 16, paddingTop: 10 },
  brandWord: { fontFamily: 'ReadexPro_700Bold', fontSize: 19 },
  chip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 20, borderWidth: 1, alignItems: 'center', gap: 6 },
  chipWide: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 14 },
  chipText: { fontSize: 12 },
  chipTextWide: { fontSize: 14 },
  docActionsScroll: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  docActionChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },

  messageList: { padding: 16, gap: 12, paddingBottom: 8, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  messageListEmpty: { paddingBottom: 4 },

  // Physical trailing edge (right). Do not flip for language RTL — that pinned bubbles left.
  rowUser: { width: '100%', flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 4 },
  bubbleUser: { maxWidth: '78%', padding: 12, paddingHorizontal: 16, alignSelf: 'flex-end' },
  attachList: { gap: 6, marginBottom: 8 },
  attachChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },

  rowAssistant: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 4 },
  rowAssistantRTL: { flexDirection: 'row-reverse' },
  avatar: { marginTop: 4 },
  intro: { alignItems: 'center', gap: 10, paddingTop: 28, paddingBottom: 12, paddingHorizontal: 24 },
  introCompact: { gap: 14, paddingTop: 16, paddingBottom: 8, paddingHorizontal: 4 },
  introCompactText: { fontSize: TYPE.body, lineHeight: 26 },
  introWide: { gap: 14, paddingTop: 8 },
  introName: { fontSize: 22, textAlign: 'center' },
  introNameWide: { fontSize: 30 },
  introPitch: { fontSize: TYPE.body, lineHeight: 25, textAlign: 'center', maxWidth: 380 },
  introPitchWide: { fontSize: 16, lineHeight: 28, maxWidth: 520 },
  introChips: { flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 6 },
  introChipsWide: { gap: 10, marginTop: 16 },
  composerChips: { gap: 8 },
  bubbleAssistant: { padding: 14, borderWidth: 1 },
  bubbleBold: { fontSize: 14, fontFamily: 'ReadexPro_600SemiBold', marginBottom: 2 },
  bubbleText: { fontSize: TYPE.body, lineHeight: 23, fontFamily: 'Almarai_400Regular' },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', marginVertical: 1 },
  sourceText: { fontSize: 11, lineHeight: 18, marginTop: 6, fontFamily: 'Almarai_400Regular', fontStyle: 'italic' },
  timestamp: { fontSize: 10, lineHeight: 16, marginTop: 6, fontFamily: 'Almarai_400Regular' },

  msgActions: { alignItems: 'center', flexWrap: 'wrap', columnGap: 14, rowGap: 8, marginTop: 6, paddingHorizontal: 4 },
  msgActionBtn: { alignItems: 'center', gap: 4 },
  msgActionText: { fontSize: 11, fontFamily: 'ReadexPro_500Medium' },
  suggestionChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  suggestionChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 14, borderWidth: 1 },
  suggestionChipText: { fontSize: 12 },

  thinkingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  thinkingBubble: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderWidth: 1 },
  thinkingText: { fontSize: TYPE.body, lineHeight: 24 },

  inputBar: { borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 10 },
  inputBarInner: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  inputWrap: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 14, paddingVertical: 8, gap: 8 },
  input: { flex: 1, fontSize: TYPE.body, maxHeight: 100, paddingVertical: 0, outlineStyle: 'none' as never },
  // 22 + 2×8 = 38, the send button's height: one line sits level with the buttons.
  inputWeb: { lineHeight: 22, paddingVertical: 8 },
  inputWide: { fontSize: TYPE.body, maxHeight: 160, lineHeight: 22 },
  plusBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginBottom: 1,
  },
  plusBtnLabelled: { width: 'auto', paddingHorizontal: 12, gap: 4 },
  sendBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
});

// ─── Context-banner styles ────────────────────────────────────────────────────
const ctxStyles = StyleSheet.create({
  container:  { borderTopWidth: StyleSheet.hairlineWidth },
  pillRow:    { alignItems: 'center', gap: 6 },
  pill:       { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20, borderWidth: 1 },
  pillText:   { fontSize: 12 },
  clearBtn:   { padding: 4 },
  // Must wrap: Grade 10 offers 13 subjects, and an unwrapped row pushed all but
  // the first four off the screen edge (RTL row-reverse, so off to the left)
  // with no scroll to reach them — the subjects were rendered but unreachable.
  subjRow:    { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  // paddingVertical 8, not 6: at 6 the pill is ~26px tall, well under the 44px
  // touch target, and these wrap to several rows of small tap targets.
  subjPill:   { paddingHorizontal: 14, paddingVertical: 8 },
  subjText:   { fontSize: 13 },
  // Modal
  modal:        { flex: 1 },
  modalHeader:  { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
  modalCancel:  { width: 60 },
  modalCancelText: { fontSize: TYPE.body },
  modalTitle:   { fontSize: 16 },
  modalBody:    { padding: 20, paddingBottom: 40 },
  modalSectionLabel: { fontSize: 12, textTransform: 'uppercase', marginBottom: 10 },
  modalFooter:  { padding: 16, borderTopWidth: 1 },
  askBtn:       { alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16 },
  askBtnText:   { fontSize: TYPE.body, flexShrink: 1 },
});
