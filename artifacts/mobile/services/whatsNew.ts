/**
 * «ما الجديد» — telling people who already use the app that something changed
 * (docs/superpowers/specs/2026-10-30-whats-new-design.md).
 *
 * `WHATS_NEW` is the list. A user-visible feature adds its entry here in the same
 * PR, dated the day it merges, so the note ships with the feature — the same web
 * deploy and over-the-air update — and can never arrive before it. A PR that adds
 * no entry for a visible change says why in its body.
 *
 * Who sees what is decided here, pure, so `node --test` can pin it
 * (services/__tests__/whatsNew.test.ts). The dialog is
 * components/whatsNew/WhatsNewHost.tsx, the Profile screen app/whats-new.tsx,
 * and the AsyncStorage I/O whatsNewStorage.ts.
 */
import type { TranslationKey } from './i18n.ts';
import { TOUR_MAX_AGE_DAYS, TOUR_SINCE, isTourHome, tourRoleOf, type TourRole, type TourUserLike } from './tour.ts';
import { needsGradeSetup, needsGuardianApproval, needsRosterClaim, needsTeacherSetup } from './routeGating.ts';
import { IQRA_CHAT_ENABLED } from './features.ts';

export type WhatsNewEntry = {
  /** Never reused or renamed: it is what a device remembers as seen. */
  id: string;
  /** The Amman calendar day the feature reached users, `YYYY-MM-DD`. A future day stays hidden until it comes. */
  date: string;
  roles: readonly TourRole[];
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  /** Where «جرّبها» goes. Must be a screen every role in `roles` may open — the test checks. */
  route?: string;
  /**
   * A tool in `services/toolCatalog.ts` that this entry announces: its card on the
   * Tools tab and in the chat "+" menu wears «جديد» (`newToolIds`). Tools are a
   * teacher's, so `roles` must include `teacher` — the test checks.
   */
  toolId?: string;
};

const ALL_ROLES: readonly TourRole[] = ['teacher', 'student', 'parent'];

/** Newest first. Append above the top entry; never edit an `id` that has shipped. */
export const WHATS_NEW: readonly WhatsNewEntry[] = [
  {
    id: 'art-perspective-g7-8',
    // The day it merges: re-date it if the merge is another day (a later day stays hidden until it comes).
    date: '2027-01-02',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArtPerspTitle',
    bodyKey: 'whatsNewArtPerspBody',
    route: '/curriculum/arts',
  },
  {
    id: 'arabic-corner-grade-2',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2027-01-02',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArabic2Title',
    bodyKey: 'whatsNewArabic2Body',
    route: '/curriculum/arabic',
  },
  {
    id: 'art-make-grades-4-5',
    // The day it merges: re-date it if the merge is another day (a later day stays hidden until it comes).
    date: '2027-01-01',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArtMake45Title',
    bodyKey: 'whatsNewArtMake45Body',
    route: '/curriculum/arts',
  },
  {
    id: 'slide-written-answers',
    // The day it merges: re-date it if the merge is another day.
    date: '2027-01-01',
    roles: ['teacher'],
    titleKey: 'whatsNewSlideAnswersTitle',
    bodyKey: 'whatsNewSlideAnswersBody',
    route: '/ai-tools/slides',
  },
  {
    id: 'library-games-tile',
    // The day it merges: re-date it if the merge is another day.
    date: '2027-01-01',
    roles: ['teacher', 'student', 'parent'],
    titleKey: 'whatsNewLibraryGamesTitle',
    bodyKey: 'whatsNewLibraryGamesBody',
    route: '/play',
  },
  {
    id: 'story-star-from-sky',
    // The day it merges: re-date it if the merge is another day.
    date: '2027-01-01',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewStarTitle',
    bodyKey: 'whatsNewStarBody',
    route: '/curriculum/resources',
  },
  {
    id: 'art-lesson-about',
    // The day it merges: re-date it if the merge is another day.
    date: '2027-01-01',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArtAboutTitle',
    bodyKey: 'whatsNewArtAboutBody',
    route: '/curriculum/arts',
  },
  {
    id: 'physics-figure-notes',
    // The day it merges: re-date it if the merge is another day.
    date: '2027-01-01',
    roles: ['teacher'],
    titleKey: 'whatsNewPhysicsFiguresTitle',
    bodyKey: 'whatsNewPhysicsFiguresBody',
    route: '/ai-tools/slides',
  },
  {
    id: 'teacher-appraisal',
    // The day it merges: re-date it if the merge is another day.
    date: '2027-01-01',
    roles: ['teacher'],
    titleKey: 'whatsNewAppraisalTitle',
    bodyKey: 'whatsNewAppraisalBody',
    route: '/manager-notes',
  },
  {
    id: 'grade5-slides-rule-and-examples',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-31',
    roles: ['teacher'],
    titleKey: 'whatsNewBookSlidesTitle',
    bodyKey: 'whatsNewBookSlidesBody',
    route: '/ai-tools/slides',
  },
  {
    id: 'grade1-compare-game',
    // The day it merges: re-date it if the merge is another day.
    date: '2026-12-31',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewCompareTitle',
    bodyKey: 'whatsNewCompareBody',
  },
  {
    id: 'grade1-tens-ones-game',
    // The day it merges: re-date it if the merge is another day.
    date: '2026-12-30',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewTensTitle',
    bodyKey: 'whatsNewTensBody',
  },
  {
    id: 'grade1-make-ten-game',
    // The day it merges: re-date it if the merge is another day.
    date: '2026-12-30',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewMakeTenTitle',
    bodyKey: 'whatsNewMakeTenBody',
  },
  {
    id: 'math-book-grade-3',
    // The day it merges: re-date it if the merge is another day.
    date: '2026-12-30',
    roles: ['teacher'],
    titleKey: 'whatsNewBookMath3Title',
    bodyKey: 'whatsNewBookMath3Body',
  },
  {
    id: 'triangle-figures',
    // The day it merges — a later day stays hidden until it comes; re-date it if the merge is another day.
    date: '2026-12-29',
    roles: ['teacher'],
    titleKey: 'whatsNewTriangleFiguresTitle',
    bodyKey: 'whatsNewTriangleFiguresBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'skills-grade-labels',
    // The day it merges: re-date it if the merge is another day.
    date: '2026-12-29',
    roles: ['teacher'],
    titleKey: 'whatsNewSkillsGradeTitle',
    bodyKey: 'whatsNewSkillsGradeBody',
    route: '/curriculum/skills',
  },
  {
    id: 'math-grade-1-books',
    // The day it merges: re-date it if the merge is another day.
    date: '2026-12-29',
    roles: ['teacher'],
    titleKey: 'whatsNewMathG1Title',
    bodyKey: 'whatsNewMathG1Body',
    route: '/curriculum/math',
  },
  {
    id: 'art-grades-4-5',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-28',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArtGrades45Title',
    bodyKey: 'whatsNewArtGrades45Body',
    route: '/curriculum/arts',
  },
  {
    id: 'vocab-sheet',
    // The day it merges — a later day stays hidden until it comes; re-date it if the merge is another day.
    date: '2026-12-28',
    roles: ['teacher'],
    titleKey: 'whatsNewVocabSheetTitle',
    bodyKey: 'whatsNewVocabSheetBody',
    route: '/ai-tools/vocab-sheet',
    toolId: 'vocab-sheet',
  },
  {
    id: 'islamic-corner-grade-1',
    // The day it merges: re-date it if the merge is another day.
    date: '2026-12-28',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewIslamicTitle',
    bodyKey: 'whatsNewIslamicBody',
    route: '/curriculum/islamic',
  },
  {
    id: 'art-make',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-28',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArtMakeTitle',
    bodyKey: 'whatsNewArtMakeBody',
    route: '/curriculum/arts',
  },
  {
    id: 'live-team-answered',
    // The day it merges: re-date it if the merge is another day.
    date: '2026-12-27',
    roles: ['teacher'],
    titleKey: 'whatsNewLiveTeamAnsweredTitle',
    bodyKey: 'whatsNewLiveTeamAnsweredBody',
    // No `route`: a live game starts from a deck's presenter, there is no screen to jump to.
  },
  {
    id: 'grade-10-science-book-first',
    // The day it merges: re-date it if the merge is another day.
    date: '2026-12-27',
    roles: ['teacher'],
    titleKey: 'whatsNewScienceBookTitle',
    bodyKey: 'whatsNewScienceBookBody',
  },
  {
    id: 'math-book-first',
    // The day it merges: re-date it if the merge is another day.
    date: '2026-12-27',
    roles: ['teacher'],
    titleKey: 'whatsNewBookMathTitle',
    bodyKey: 'whatsNewBookMathBody',
  },
  {
    id: 'remedial-plan',
    // The day it merges — re-date it if the merge is another day.
    date: '2026-12-27',
    roles: ['teacher'],
    titleKey: 'whatsNewRemedialPlanTitle',
    bodyKey: 'whatsNewRemedialPlanBody',
    route: '/evaluations',
  },
  {
    id: 'difficulty-levels',
    // The day it merges: re-date it if the merge is another day.
    date: '2026-12-26',
    roles: ['teacher'],
    titleKey: 'whatsNewDifficultyTitle',
    bodyKey: 'whatsNewDifficultyBody',
    route: '/ai-tools/quiz',
  },
  {
    id: 'quick-check-in-tools',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-26',
    roles: ['teacher'],
    titleKey: 'whatsNewQuickCheckTitle',
    bodyKey: 'whatsNewQuickCheckBody',
    route: '/ai-tools/classroom/builder?activityType=quick-check',
    toolId: 'quick-check',
  },
  {
    id: 'grade-10-book-questions',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-26',
    roles: ['teacher'],
    titleKey: 'whatsNewBookQuestionsTitle',
    bodyKey: 'whatsNewBookQuestionsBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'maths-written-as-the-book',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-26',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewBookNotationTitle',
    bodyKey: 'whatsNewBookNotationBody',
    route: '/curriculum/math',
  },
  {
    id: 'exam-close-collects',
    // The day it merges — re-date it if the merge is another day.
    date: '2026-12-25',
    roles: ['teacher'],
    titleKey: 'whatsNewCloseCollectTitle',
    bodyKey: 'whatsNewCloseCollectBody',
    route: '/evaluations',
  },
  {
    id: 'arabic-corner-semester-2',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-25',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArabicSem2Title',
    bodyKey: 'whatsNewArabicSem2Body',
    route: '/curriculum/arabic',
  },
  {
    id: 'lab-physics-laws',
    date: '2026-12-25',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewLabLawsTitle',
    bodyKey: 'whatsNewLabLawsBody',
    route: '/curriculum/lab',
  },
  {
    id: 'skills-corner-boards',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-25',
    roles: ['teacher'],
    titleKey: 'whatsNewSkillsBoardTitle',
    bodyKey: 'whatsNewSkillsBoardBody',
    route: '/curriculum/skills',
  },
  {
    id: 'art-room',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-25',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArtRoomTitle',
    bodyKey: 'whatsNewArtRoomBody',
    route: '/curriculum/arts',
  },
  {
    id: 'solve-graphically-plane',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-25',
    roles: ['teacher'],
    titleKey: 'whatsNewSolvePlaneTitle',
    bodyKey: 'whatsNewSolvePlaneBody',
    route: '/ai-tools/quiz',
  },
  {
    id: 'exit-ticket-in-tools',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-21',
    roles: ['teacher'],
    titleKey: 'whatsNewExitTicketTitle',
    bodyKey: 'whatsNewExitTicketBody',
    route: '/ai-tools/classroom/builder?activityType=exit-ticket',
    toolId: 'exit-ticket',
  },
  {
    id: 'question-figures-charts-classes',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-20',
    roles: ['teacher'],
    titleKey: 'whatsNewFiguresChartsClassesTitle',
    bodyKey: 'whatsNewFiguresChartsClassesBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'slides-export-answer-reveal',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-19',
    roles: ['teacher'],
    titleKey: 'whatsNewExportRevealTitle',
    bodyKey: 'whatsNewExportRevealBody',
    route: '/ai-tools/slides',
  },
  {
    id: 'live-team-mode',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-18',
    roles: ['teacher'],
    titleKey: 'whatsNewLiveTeamsTitle',
    bodyKey: 'whatsNewLiveTeamsBody',
    // No `route`: a live game starts from a deck's presenter, there is no screen to jump to.
  },
  {
    id: 'arabic-corner-audio',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-18',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArabicAudioTitle',
    bodyKey: 'whatsNewArabicAudioBody',
    route: '/curriculum/arabic',
  },
  {
    id: 'say-it-back-activity',
    date: '2026-12-18',
    roles: ['teacher'],
    titleKey: 'whatsNewSayItBackTitle',
    bodyKey: 'whatsNewSayItBackBody',
    route: '/ai-tools/activity',
  },
  {
    id: 'solution-chain-activity',
    date: '2026-12-17',
    roles: ['teacher'],
    titleKey: 'whatsNewSolutionChainTitle',
    bodyKey: 'whatsNewSolutionChainBody',
    route: '/ai-tools/activity',
  },
  {
    id: 'class-goal',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-16',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewClassGoalTitle',
    bodyKey: 'whatsNewClassGoalBody',
    // No `route`: the only screen both roles may open is `/school`, which a teacher's tab bar hides, and
    // the teacher's card lives on a class's «الواجبات» tab. The dialog just tells them; the card is where they look.

  },
  {
    id: 'teaching-strategies',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-13',
    roles: ['teacher'],
    titleKey: 'whatsNewTeachingStrategiesTitle',
    bodyKey: 'whatsNewTeachingStrategiesBody',
    route: '/teaching-strategies',
    toolId: 'teaching-strategies',
  },
  {
    id: 'rescue-mistakes',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-12',
    roles: ['student'],
    titleKey: 'whatsNewRescueTitle',
    bodyKey: 'whatsNewRescueBody',
    route: '/my-exams',
  },
  {
    id: 'arabic-corner-letters',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-12',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArabicTitle',
    bodyKey: 'whatsNewArabicBody',
    route: '/curriculum/arabic',
  },
  {
    // No `route`: the dialog opens on the student's home, and the tile is in the library.
    id: 'lesson-summary',
    // The day it merges — a later day stays hidden until it comes; re-date it if the merge is another day.
    date: '2026-12-11',
    roles: ['student'],
    titleKey: 'whatsNewLessonSummaryTitle',
    bodyKey: 'whatsNewLessonSummaryBody',
  },
  {
    id: 'music-room-staff',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-11',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewMusicStaffTitle',
    bodyKey: 'whatsNewMusicStaffBody',
    route: '/curriculum/arts',
  },
  {
    // No `route`: a live game starts from a deck's presenter, there is no screen to jump to.
    id: 'live-game-debrief',
    // The day it merges — a later day stays hidden until it comes; re-date it if the merge is another day.
    date: '2026-12-11',
    roles: ['teacher'],
    titleKey: 'whatsNewLiveDebriefTitle',
    bodyKey: 'whatsNewLiveDebriefBody',
  },
  {
    id: 'teaching-methods',
    date: '2026-12-10',
    roles: ['teacher'],
    titleKey: 'whatsNewTeachingMethodsTitle',
    bodyKey: 'whatsNewTeachingMethodsBody',
    route: '/ai-tools/teaching-methods',
    toolId: 'teaching-methods',
  },
  {
    // No `route`: the dialog opens on «المدرسة», where the card is.
    id: 'student-path',
    // The day it merges — a later day stays hidden until it comes; re-date it if the merge is another day.
    date: '2026-12-10',
    roles: ['student'],
    titleKey: 'whatsNewStudentPathTitle',
    bodyKey: 'whatsNewStudentPathBody',
  },
  {
    // No `route`: the dialog opens on Create, where the checklist is. The body says "if you have no result yet",
    // because a teacher with marked results never sees the checklist.
    id: 'first-run-checklist',
    // The day it merges — a later day stays hidden until it comes; re-date it if the merge is another day.
    date: '2026-12-10',
    roles: ['teacher'],
    titleKey: 'whatsNewFirstRunTitle',
    bodyKey: 'whatsNewFirstRunBody',
  },
  {
    // No `route`: the dialog opens on Create, where the card is.
    id: 'class-result-card',
    date: '2026-12-10',
    roles: ['teacher'],
    titleKey: 'whatsNewClassResultTitle',
    bodyKey: 'whatsNewClassResultBody',
  },
  {
    id: 'remedial-worksheet',
    // The day it merges — a later day stays hidden until it comes; re-date it if the merge is another day.
    date: '2026-12-10',
    roles: ['teacher'],
    titleKey: 'whatsNewRemedialWorksheetTitle',
    bodyKey: 'whatsNewRemedialWorksheetBody',
    route: '/evaluations',
  },
  {
    id: 'music-room',
    // The day it merges: change this if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-09',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewMusicTitle',
    bodyKey: 'whatsNewMusicBody',
    route: '/curriculum/arts',
  },
  {
    id: 'inside-outside-activity',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewInsideOutsideTitle',
    bodyKey: 'whatsNewInsideOutsideBody',
    route: '/ai-tools/activity',
  },
  {
    id: 'quiz-to-class',
    // The day it merges — a later day stays hidden until it comes; re-date it if the merge is another day.
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewQuizToClassTitle',
    bodyKey: 'whatsNewQuizToClassBody',
    route: '/ai-tools/quiz',
  },
  {
    id: 'jigsaw-activity',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewJigsawTitle',
    bodyKey: 'whatsNewJigsawBody',
    route: '/ai-tools/activity',
  },
  {
    // No `route`: the dialog opens on this very screen, so «جرّبها» would lead nowhere.
    id: 'simpler-create',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewSimplerCreateTitle',
    bodyKey: 'whatsNewSimplerCreateBody',
  },
  {
    id: 'question-figures-slides',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewFiguresSlidesTitle',
    bodyKey: 'whatsNewFiguresSlidesBody',
    route: '/ai-tools/slides',
  },
  {
    id: 'question-figures-triangle',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewFiguresTriangleTitle',
    bodyKey: 'whatsNewFiguresTriangleBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'question-figures-hundred',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewFiguresHundredTitle',
    bodyKey: 'whatsNewFiguresHundredBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'whiteboard-instruments',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardInstrumentsTitle',
    bodyKey: 'whatsNewBoardInstrumentsBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'four-tab-bar',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewNewNavTitle',
    bodyKey: 'whatsNewNewNavBody',
    route: '/my-classes',
  },
  {
    id: 'question-figures-charts-more',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewFiguresChartsMoreTitle',
    bodyKey: 'whatsNewFiguresChartsMoreBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'question-figures-charts',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewFiguresChartsTitle',
    bodyKey: 'whatsNewFiguresChartsBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'question-figures-early',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewFiguresEarlyTitle',
    bodyKey: 'whatsNewFiguresEarlyBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'question-figures-shapes',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewFiguresShapesTitle',
    bodyKey: 'whatsNewFiguresShapesBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'draw-on-paper',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewDrawOnPaperTitle',
    bodyKey: 'whatsNewDrawOnPaperBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'question-figures-angles',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewFiguresAnglesTitle',
    bodyKey: 'whatsNewFiguresAnglesBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'whiteboard-tidy',
    date: '2026-12-09',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardTidyTitle',
    bodyKey: 'whatsNewBoardTidyBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'readiness-check',
    date: '2026-12-08',
    roles: ['teacher'],
    titleKey: 'whatsNewReadinessTitle',
    bodyKey: 'whatsNewReadinessBody',
    route: '/ai-tools/lesson-plan',
  },
  {
    id: 'prior-review-routine',
    date: '2026-12-08',
    roles: ['teacher'],
    titleKey: 'whatsNewPriorReviewTitle',
    bodyKey: 'whatsNewPriorReviewBody',
    route: '/ai-tools/lesson-plan',
  },
  {
    id: 'whiteboard-arabic-graph',
    date: '2026-12-08',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardArabicTitle',
    bodyKey: 'whatsNewBoardArabicBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'reciprocal-activity',
    date: '2026-12-08',
    roles: ['teacher'],
    titleKey: 'whatsNewReciprocalTitle',
    bodyKey: 'whatsNewReciprocalBody',
    route: '/ai-tools/activity',
  },
  {
    id: 'iqrra-new-look',
    date: '2026-12-08',
    roles: ['teacher', 'student', 'parent'],
    titleKey: 'whatsNewNewLookTitle',
    bodyKey: 'whatsNewNewLookBody',
  },
  {
    id: 'whiteboard-select-texts',
    date: '2026-12-08',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardTextsTitle',
    bodyKey: 'whatsNewBoardTextsBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'whiteboard-multi-select',
    date: '2026-12-08',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardMultiTitle',
    bodyKey: 'whatsNewBoardMultiBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'whiteboard-edit-pages',
    date: '2026-12-07',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardEditTitle',
    bodyKey: 'whatsNewBoardEditBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'numbered-heads-activity',
    date: '2026-12-07',
    roles: ['teacher'],
    titleKey: 'whatsNewNumberedHeadsTitle',
    bodyKey: 'whatsNewNumberedHeadsBody',
    route: '/ai-tools/activity',
  },
  {
    id: 'school-review',
    date: '2026-12-06',
    roles: ['teacher'],
    titleKey: 'whatsNewSchoolReviewTitle',
    bodyKey: 'whatsNewSchoolReviewBody',
    route: '/my-school',
  },
  {
    id: 'answer-diagnosis',
    date: '2026-12-06',
    roles: ['teacher'],
    titleKey: 'whatsNewDiagnoseTitle',
    bodyKey: 'whatsNewDiagnoseBody',
    route: '/evaluations',
  },
  {
    id: 'fishbowl-activity',
    date: '2026-12-06',
    roles: ['teacher'],
    titleKey: 'whatsNewFishbowlTitle',
    bodyKey: 'whatsNewFishbowlBody',
    route: '/ai-tools/activity',
  },
  {
    id: 'whiteboard-graph',
    date: '2026-12-06',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardGraphTitle',
    bodyKey: 'whatsNewBoardGraphBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'whiteboard-select',
    date: '2026-12-06',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardSelectTitle',
    bodyKey: 'whatsNewBoardSelectBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'gallery-walk-activity',
    date: '2026-12-06',
    roles: ['teacher'],
    titleKey: 'whatsNewGalleryWalkTitle',
    bodyKey: 'whatsNewGalleryWalkBody',
    route: '/ai-tools/activity',
  },
  {
    id: 'press-conference-activity',
    date: '2026-12-05',
    roles: ['teacher'],
    titleKey: 'whatsNewPressConferenceTitle',
    bodyKey: 'whatsNewPressConferenceBody',
    route: '/ai-tools/activity',
  },
  {
    id: 'skills-corner',
    date: '2026-12-05',
    roles: ['teacher'],
    titleKey: 'whatsNewSkillsTitle',
    bodyKey: 'whatsNewSkillsBody',
    route: '/curriculum/skills',
  },
  {
    id: 'blended-teaching-styles',
    // The Amman day this merges. Edit it if the merge is on another day; a later day stays hidden until it comes.
    date: '2026-12-05',
    roles: ['teacher'],
    titleKey: 'whatsNewBlendedStylesTitle',
    bodyKey: 'whatsNewBlendedStylesBody',
    route: '/ai-tools/lesson-plan',
  },
  {
    id: 'think-pair-share-activity',
    date: '2026-12-04',
    roles: ['teacher'],
    titleKey: 'whatsNewThinkPairShareTitle',
    bodyKey: 'whatsNewThinkPairShareBody',
    route: '/ai-tools/activity',
  },
  {
    id: 'peer-teaching-activity',
    date: '2026-12-04',
    roles: ['teacher'],
    titleKey: 'whatsNewPeerTeachingTitle',
    bodyKey: 'whatsNewPeerTeachingBody',
    route: '/ai-tools/activity',
  },
  {
    id: 'student-report',
    date: '2026-12-04',
    roles: ['teacher'],
    titleKey: 'whatsNewStudentReportTitle',
    bodyKey: 'whatsNewStudentReportBody',
    route: '/classes',
  },
  {
    id: 'homework-instant-feedback',
    date: '2026-12-04',
    roles: ['teacher'],
    titleKey: 'whatsNewHomeworkFeedbackTitle',
    bodyKey: 'whatsNewHomeworkFeedbackBody',
    route: '/classes',
  },
  {
    id: 'speaking-activities',
    date: '2026-12-04',
    roles: ['teacher'],
    titleKey: 'whatsNewSpeakingActivitiesTitle',
    bodyKey: 'whatsNewSpeakingActivitiesBody',
    route: '/ai-tools/activity',
  },
  {
    id: 'lesson-library-after-generate',
    date: '2026-12-04',
    roles: ['teacher'],
    titleKey: 'whatsNewLessonLibraryTitle',
    bodyKey: 'whatsNewLessonLibraryBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'lab-grades-and-media',
    date: '2026-12-04',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewLabGradesTitle',
    bodyKey: 'whatsNewLabGradesBody',
    route: '/curriculum/lab',
  },
  {
    id: 'academy',
    date: '2026-12-03',
    roles: ['teacher'],
    titleKey: 'whatsNewAcademyTitle',
    bodyKey: 'whatsNewAcademyBody',
    route: '/academy',
  },
  {
    id: 'whiteboard-shapes',
    date: '2026-11-27',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardShapesTitle',
    bodyKey: 'whatsNewBoardShapesBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'exam-total-marks',
    date: '2026-11-27',
    roles: ['teacher'],
    titleKey: 'whatsNewExamTotalTitle',
    bodyKey: 'whatsNewExamTotalBody',
    route: '/evaluations',
  },
  {
    id: 'instant-feedback-teacher',
    date: '2026-11-26',
    roles: ['teacher'],
    titleKey: 'whatsNewInstantFeedbackTeacherTitle',
    bodyKey: 'whatsNewInstantFeedbackTeacherBody',
    route: '/evaluations',
  },
  {
    id: 'instant-feedback-student',
    date: '2026-11-26',
    roles: ['student'],
    titleKey: 'whatsNewInstantFeedbackStudentTitle',
    bodyKey: 'whatsNewInstantFeedbackStudentBody',
    route: '/my-exams',
  },
  {
    id: 'board-share-link',
    date: '2026-11-25',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardShareTitle',
    bodyKey: 'whatsNewBoardShareBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'whiteboard-text-edit',
    date: '2026-11-25',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardTextEditTitle',
    bodyKey: 'whatsNewBoardTextEditBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'whiteboard-text',
    date: '2026-11-25',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardTextTitle',
    bodyKey: 'whatsNewBoardTextBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'library-maths-sheets-g1-9',
    date: '2026-11-24',
    roles: ['teacher'],
    titleKey: 'whatsNewLibraryMathsSheetsTitle',
    bodyKey: 'whatsNewLibraryMathsSheetsBody',
    route: '/curriculum/resources',
  },
  {
    id: 'g10-english-whole-track',
    date: '2026-11-24',
    roles: ['teacher'],
    titleKey: 'whatsNewG10EnglishTrackTitle',
    bodyKey: 'whatsNewG10EnglishTrackBody',
    route: '/ai-tools/quiz',
  },
  {
    id: 'g10-exams-humanities-pe',
    date: '2026-11-24',
    roles: ['teacher'],
    titleKey: 'whatsNewG10ExamTargetsTitle',
    bodyKey: 'whatsNewG10ExamTargetsBody',
    route: '/evaluations',
  },
  {
    id: 'join-request-notice',
    date: '2026-11-23',
    roles: ['teacher'],
    titleKey: 'whatsNewJoinRequestsTitle',
    bodyKey: 'whatsNewJoinRequestsBody',
    route: '/classes',
  },
  {
    id: 'chat-stays-on-topic',
    date: '2026-11-21',
    roles: ['teacher'],
    titleKey: 'whatsNewChatOnTopicTitle',
    bodyKey: 'whatsNewChatOnTopicBody',
    route: '/iqra',
  },
  {
    id: 'whiteboard-redo-colours',
    date: '2026-11-21',
    roles: ['teacher'],
    titleKey: 'whatsNewBoardRedoTitle',
    bodyKey: 'whatsNewBoardRedoBody',
    route: '/ai-tools/whiteboard',
  },
  {
    id: 'whiteboard-in-tools',
    date: '2026-11-20',
    roles: ['teacher'],
    titleKey: 'whatsNewWhiteboardTitle',
    bodyKey: 'whatsNewWhiteboardBody',
    route: '/ai-tools/whiteboard',
    toolId: 'whiteboard',
  },
  {
    id: 'chat-free-topic-material',
    date: '2026-11-20',
    roles: ['teacher'],
    titleKey: 'whatsNewChatFreeTopicTitle',
    bodyKey: 'whatsNewChatFreeTopicBody',
    route: '/iqra',
  },
  {
    id: 'material-share-link',
    date: '2026-11-20',
    roles: ['teacher'],
    titleKey: 'whatsNewShareLinkTitle',
    bodyKey: 'whatsNewShareLinkBody',
    route: '/ai-tools/lesson-plan',
  },
  {
    id: 'worksheet-export-key-logo',
    date: '2026-11-20',
    roles: ['teacher'],
    titleKey: 'whatsNewWorksheetExportTitle',
    bodyKey: 'whatsNewWorksheetExportBody',
    route: '/ai-tools/worksheet',
  },
  {
    id: 'teacher-profile-optional',
    date: '2026-11-19',
    roles: ['teacher'],
    titleKey: 'whatsNewTeacherProfileTitle',
    bodyKey: 'whatsNewTeacherProfileBody',
    route: '/teacher-profile',
  },
  {
    id: 'g10-vocational-curriculum',
    date: '2026-11-13',
    roles: ['teacher'],
    titleKey: 'whatsNewG10VocationalTitle',
    bodyKey: 'whatsNewG10VocationalBody',
    route: '/curriculum/browse',
  },
  {
    id: 'follow-us-social',
    date: '2026-11-13',
    roles: ALL_ROLES,
    titleKey: 'whatsNewFollowUsTitle',
    bodyKey: 'whatsNewFollowUsBody',
    route: '/profile',
  },
  {
    id: 'exam-drawn-figures',
    date: '2026-11-03',
    roles: ['teacher'],
    titleKey: 'whatsNewDrawnFiguresTitle',
    bodyKey: 'whatsNewDrawnFiguresBody',
    route: '/evaluations',
  },
  {
    id: 'exams-clearer-cards',
    date: '2026-11-01',
    roles: ['student', 'parent'],
    titleKey: 'whatsNewExamsTitle',
    bodyKey: 'whatsNewExamsBody',
    route: '/my-exams',
  },
  {
    id: 'play-spelling-game',
    date: '2026-11-01',
    roles: ALL_ROLES,
    titleKey: 'whatsNewSpellingTitle',
    bodyKey: 'whatsNewSpellingBody',
    route: '/play/spelling',
  },
  {
    id: 'play-games-upgrade',
    date: '2026-10-30',
    roles: ALL_ROLES,
    titleKey: 'whatsNewGamesUpgradeTitle',
    bodyKey: 'whatsNewGamesUpgradeBody',
    route: '/play',
  },
  {
    id: 'play-hub-filters',
    date: '2026-10-30',
    roles: ALL_ROLES,
    titleKey: 'whatsNewPlayTitle',
    bodyKey: 'whatsNewPlayBody',
    route: '/play',
  },
  {
    id: 'tour-replay',
    date: '2026-10-27',
    roles: ALL_ROLES,
    titleKey: 'whatsNewTourTitle',
    bodyKey: 'whatsNewTourBody',
    route: '/profile',
  },
];

/** An entry older than this is not shown on its own; Profile → «ما الجديد» still lists it. */
export const WHATS_NEW_MAX_AGE_DAYS = 45;
/** The dialog shows at most this many, newest first, once per session. The rest wait for the next launch, and Profile lists them all. */
export const WHATS_NEW_MAX_SHOWN = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight in Amman (a fixed UTC+3, as homework due dates use) of the entry's day. */
export function entryTime(date: string): number {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00+03:00`) : NaN;
}

/** Per account, on this device — the same reasoning as `tourDoneKey`. */
export function whatsNewSeenKey(userId: string): string {
  return `@iqra_whats_new_seen_v1:${userId}`;
}

/** What storage answered: the ids seen, or `'all'` when it could not be read (never nag). */
export type SeenIds = readonly string[] | 'all';

/**
 * The entries the app may announce. An entry whose «جرّبها» opens the AI chat is
 * dropped while the chat is off (`IQRA_CHAT_ENABLED`): it would announce a
 * feature nobody can reach, and its button would land on a screen that sends
 * them home.
 */
export function offeredWhatsNew(
  entries: readonly WhatsNewEntry[] = WHATS_NEW,
  chatEnabled: boolean = IQRA_CHAT_ENABLED,
): WhatsNewEntry[] {
  return entries.filter(e => chatEnabled || !(e.route === '/iqra' || e.route?.startsWith('/iqra?')));
}

/** Every entry for a role whose day has come, newest first — the Profile screen's list. */
export function entriesFor(role: TourRole, now: number, entries: readonly WhatsNewEntry[] = offeredWhatsNew()): WhatsNewEntry[] {
  return entries
    .filter(e => e.roles.includes(role) && entryTime(e.date) <= now)
    .sort((a, b) => entryTime(b.date) - entryTime(a.date));
}

/**
 * What Profile → «ما الجديد» lists for an account. A teacher, student or parent gets
 * their own role's entries and can open each one. An admin has no tour role, so the
 * list used to be empty; they read the teacher entries (the product's main surface)
 * as plain notes, with no «جرّبها» link, because the routes are teacher screens an
 * admin account may not be allowed to open. The dialog never shows for an admin.
 */
export function profileWhatsNewFor(
  userRole: string | null | undefined,
  now: number,
  entries: readonly WhatsNewEntry[] = offeredWhatsNew(),
): { entries: WhatsNewEntry[]; canTry: boolean } {
  const role = tourRoleOf(userRole);
  if (role) return { entries: entriesFor(role, now, entries), canTry: true };
  if (userRole === 'school_admin' || userRole === 'system_admin') {
    return { entries: entriesFor('teacher', now, entries), canTry: false };
  }
  return { entries: [], canTry: false };
}

/**
 * What the dialog would show this account: its role's entries that arrived after
 * the account was made, are not too old, and have not been seen.
 */
export function unseenFor(opts: {
  role: TourRole;
  createdAt: number;
  seen: SeenIds;
  now: number;
  entries?: readonly WhatsNewEntry[];
}): WhatsNewEntry[] {
  const { role, createdAt, seen, now } = opts;
  if (seen === 'all') return [];
  return entriesFor(role, now, opts.entries)
    .filter(e => {
      const at = entryTime(e.date);
      return createdAt < at && now - at <= WHATS_NEW_MAX_AGE_DAYS * DAY_MS && !seen.includes(e.id);
    })
    .slice(0, WHATS_NEW_MAX_SHOWN);
}

// ─── «جديد» on a new tool's card ────────────────────────────────────────────

/** A tool's «جديد» goes this many days after its entry's day, or at its first open, whichever is sooner. */
export const NEW_TOOL_DAYS = 30;

/** Per account, on this device: the tools opened since they were announced. */
export function newToolOpenedKey(userId: string): string {
  return `@iqra_new_tool_opened_v1:${userId}`;
}

/**
 * The tools whose cards wear «جديد» for this account: announced by an entry for its
 * role, after the account was made (to a newer account nothing is new), within
 * `NEW_TOOL_DAYS`, and not opened since. `opened === 'all'` (unreadable storage)
 * shows none.
 */
export function newToolIds(opts: {
  role: TourRole;
  createdAt: number;
  opened: SeenIds;
  now: number;
  entries?: readonly WhatsNewEntry[];
}): Set<string> {
  const { role, createdAt, opened, now } = opts;
  const ids = new Set<string>();
  if (opened === 'all' || Number.isNaN(createdAt)) return ids;
  for (const e of entriesFor(role, now, opts.entries)) {
    if (!e.toolId) continue;
    const at = entryTime(e.date);
    if (createdAt < at && now - at <= NEW_TOOL_DAYS * DAY_MS && !opened.includes(e.toolId)) ids.add(e.toolId);
  }
  return ids;
}

/**
 * The tools a pathname belongs to — a tool's screen or anything under it
 * (`/ai-tools/classroom/builder` is the classroom). Opening it by any way in (its
 * card, a link from Today, a deep link) clears its «جديد». Two catalog entries can
 * share a screen, so this returns every match — but a tool that opens its screen
 * with `routeParams` is only that screen with those params: «غلق الدرس» is the
 * classroom builder with `activityType=exit-ticket`, and opening the builder on
 * bingo must not clear its badge.
 */
export function toolIdsForPath(
  pathname: string,
  tools: readonly { id: string; route?: string; routeParams?: Record<string, string> }[],
  search: Readonly<Record<string, string | string[] | undefined>> = {},
): string[] {
  return tools
    .filter(t => t.route && (pathname === t.route || pathname.startsWith(`${t.route}/`)))
    .filter(t => Object.entries(t.routeParams ?? {}).every(([k, v]) => search[k] === v))
    .map(t => t.id);
}

/**
 * The label a tool card wears, for the Tools tab and the chat "+" menu alike: a
 * tool's own fixed label (GeoGebra's) first, else «جديد» while it is new.
 */
export function toolBadgeKey(tool: { id: string; badgeKey?: string }, newTools: ReadonlySet<string>): string | undefined {
  return tool.badgeKey ?? (newTools.has(tool.id) ? 'whatsNewBadge' : undefined);
}

export type WhatsNewBlocker =
  | 'loading'
  | 'no-user'
  | 'no-role'
  | 'unread'
  | 'suppressed'
  | 'route'
  | 'gate'
  | 'tour'
  | 'no-created-at'
  | 'nothing-new';

export type WhatsNewInput = {
  user: TourUserLike | null | undefined;
  pathname: string;
  isLoading: boolean;
  gradeSetupSkipped: boolean | null;
  /** `null` until read. */
  seen: SeenIds | null;
  /** The tour's device-wide off switch (`TOUR_OFF_KEY`), `null` until read. */
  suppressed: boolean | null;
  /** This account's tour flag, `null` until read. */
  tourDone: boolean | null;
  /** A tour on screen, or a replay waiting for the home screen. */
  tourBusy: boolean;
  now: number;
  entries?: readonly WhatsNewEntry[];
};

/**
 * Why the dialog must not open now, or `null` when it may. It waits for the same
 * gates as the tour, and never competes with it: a young account that has not had
 * its tour gets the tour, not a list of changes to an app it has not seen.
 */
export function whatsNewBlocker(input: WhatsNewInput): WhatsNewBlocker | null {
  const { user, now } = input;
  if (input.isLoading) return 'loading';
  if (!user) return 'no-user';
  const role = tourRoleOf(user.role);
  if (!role) return 'no-role';
  if (input.seen === null || input.suppressed === null || input.tourDone === null) return 'unread';
  if (input.suppressed) return 'suppressed';
  if (input.tourBusy) return 'tour';
  if (!isTourHome(role, input.pathname)) return 'route';
  if (
    needsGuardianApproval(user) ||
    needsRosterClaim(user) ||
    needsTeacherSetup(user) ||
    needsGradeSetup(user, input.gradeSetupSkipped ?? false)
  ) {
    return 'gate';
  }

  const created = user.createdAt ? Date.parse(user.createdAt) : NaN;
  if (Number.isNaN(created)) return 'no-created-at';
  const tourAge = created >= Date.parse(TOUR_SINCE) && now - created <= TOUR_MAX_AGE_DAYS * DAY_MS;
  if (tourAge && !input.tourDone) return 'tour';

  return unseenFor({ role, createdAt: created, seen: input.seen, now, entries: input.entries }).length === 0
    ? 'nothing-new'
    : null;
}
