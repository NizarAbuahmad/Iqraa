/**
 * The library (المكتبة) — ready-made resources per grade, in one place.
 *
 * One shelf per kind of resource (infographics, videos, audio, games,
 * worksheets, templates…), filled from three places: what Iqrra staff upload
 * per grade/subject/lesson, the ready-made practice sheets, and the QR codes
 * printed in the NCCD books. A book code sits on the shelf of what it opens —
 * there is no «book sources» shelf: it hid them behind a per-book accordion,
 * away from the grade/subject filters a teacher is already using.
 * Filterable by grade, subject, category and lesson, and searchable, because a
 * teacher is preparing ONE lesson. Nothing here opens a generator — since 2026-09-25 the
 * library is ready-made material only. A system_admin sees «إضافة مورد»,
 * which opens `/admin/library`.
 *
 * **Student-reachable with no gating change.** `isNonTeacherRoute` matches by
 * prefix and `/curriculum` is already on the allowlist, so this route is
 * reachable the moment the file exists. A new tab would have cost an allowlist
 * entry, a role-gated tab, two icons and a locale pair for the same result.
 *
 * **Answer keys are visible to students, and that is a decision.** The
 * pre-made sheets carry their answer keys, and nothing here hides them from a
 * student who opens this screen. That was chosen deliberately (2026-09-15):
 * these sheets are practice, not assessment. Anything whose answer must stay
 * hidden belongs in an exam, which is handed out through `/take/:code` and
 * never renders its key. To reverse this later, gate the `answerKey` field
 * alone — not the row, and not the screen.
 *
 * Book-QR rows open in the browser and cannot become inline players — see
 * `services/bookQrLinks.ts` for why the ministry's own https host is unusable
 * and what that forces. The note under each insecure row says so per row: on a
 * list where one link is insecure and the rest are not, a single header note
 * tells a student nothing about the one they are about to tap. A book row is
 * titled by its book and located by its printed page, since a bare «صفحة ٣٥»
 * means nothing once it sits among the other videos.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { GlyphId } from '@/constants/glyphs';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLightStatusBar } from '@/hooks/useLightStatusBar';
import { useLanguage } from '@/context/LanguageContext';
import { isStudentRole, isTeacherRole, useAuth } from '@/context/AuthContext';
import { getMyExams, getMyGradeIds } from '@/services/studentExam';
import { actionableCount } from '@/services/myExams';
import { narrowSubjectsForGrade, narrowToSelection, preferredGrade, scopedSubjectIds, keepIfPresent } from '@/services/teacherCatalogFilter';
import { listLibraryChecked, type LibraryItem } from '@/services/libraryApi';
import { getBookForLesson, getLessonById } from '@/services/knowledgeBase';
import { openExternal } from '@/services/externalLinks';
import { printPremadeSheet } from '@/services/openResource';
import { qrResourcesForGrade } from '@/services/bookQrLinks';
import { getVideoFrameThumbnail } from '@/services/videoThumbnail';
import { imageCoverFromUrl, videoCoverFromUrl } from '@/services/resourceThumbnail';
import {
  buildResourceCatalog,
  filterResources,
  groupIntoShelves,
  type ResourceItem,
  type Shelf,
} from '@/services/resourceCatalog';
import { allPremade, premadeLoaded } from '@workspace/curriculum/premade';
import { usePremadeReady, premadeOrEmpty } from '@/services/usePremadeReady';
import { getSubjectsForGrade, getVisibleGrades } from '@workspace/curriculum';
import { ENGLISH_HUB_GRADES } from '@workspace/curriculum/englishHub';
import type { TranslationKey } from '@/services/i18n';
import { cellWidthPercent, gradesForChips, isVisualKind, libraryColumns, previewCount } from '@/services/libraryLayout';
import { QURAN_CORNER_RELEASED, quranCornerVisible } from '@/services/quranRelease';
import { palette, scheme } from '@/constants/colors';
import { LESSON_GAME_PAGES } from '@/services/lessonPages';
import { PROD_ORIGIN } from '@/services/siteOrigin';
import { CORNERS, type CornerId, type MotifId } from '@/constants/corners';
import { CONCEPTS } from '@/constants/icons';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { RESOURCE_KIND_ICON as KIND_ICON, RESOURCE_KIND_LABEL as KIND_LABEL } from '@/constants/resourceKind';
import { SHELF_COLOR, SHELF_ICON } from '@/constants/shelfLook';
import { readableOn, textOn } from '@/services/readableColor';
import { BackButton } from '@/components/ui/BackButton';
import { Band, BRAND_MOTIF_OPACITY } from '@/components/ui/Band';
import { LibraryTile, type TileLook } from '@/components/library/LibraryTile';
import { TYPE } from '@/constants/theme';

type Cols = 1 | 2 | 3;

/** One tile per shelf: its plural name, icon and colour. */
const SHELF_LABEL: Record<Shelf, TranslationKey> = {
  infographic: 'librarySecInfographic',
  image: 'librarySecImage',
  video: 'librarySecVideo',
  audio: 'librarySecAudio',
  game: 'librarySecGame',
  worksheet: 'librarySecWorksheet',
  template: 'librarySecTemplate',
  presentation: 'librarySecPresentation',
  document: 'librarySecDocument',
};

const ACCENT = palette.primary;
/** A corner tile's icon colours — the corner's own, so its hue is learned before it is entered. */
const cornerLook = (id: CornerId) => CORNERS[id][scheme];
/** A front-row tile in its corner's look and pattern. */
const cornerTile = (id: CornerId) => ({ look: cornerLook(id), glyph: CORNERS[id].drawing, motif: CORNERS[id].motif, motifOpacity: CORNERS[id].motifOpacity });
/** The curriculum and «my exams» tiles are the library's own: brand teal and the leaf. */
const BRAND_TILE = {
  look: { hero: palette.hero, primary: palette.primary, primaryForeground: palette.primaryForeground } as TileLook,
  motif: 'leaf' as MotifId,
  motifOpacity: BRAND_MOTIF_OPACITY,
};

/** The frozen sheets by id, built once: every printable row looks its sheet up. */
let premadeById: Map<string, ReturnType<typeof allPremade>[number]> | null = null;
function premadeSheet(id: string) {
  if (!premadeLoaded()) return undefined;
  premadeById ??= new Map(allPremade().map(sheet => [sheet.id, sheet]));
  return premadeById.get(id);
}

function itemThumbnail(item: ResourceItem): string | null {
  if (item.thumbnailUrl) return item.thumbnailUrl;
  if (!item.url) return null;
  if (item.kind === 'video') return videoCoverFromUrl(item.url);
  // A picture file is its own cover: infographics, photos, any uploaded image.
  return imageCoverFromUrl(item.url, item.mimeType) ?? (item.kind === 'image' ? item.url : null);
}
/** Solid fills carry white text: `hero` stays deep enough for that in dark mode. */
const ACCENT_FILL = palette.hero;

/**
 * What a Pressable's style callback receives. React Native types only
 * `pressed`; on the web `hovered` and `focused` arrive too, and are the whole
 * reason a mouse or keyboard user can tell which card they are on.
 */
type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

/**
 * Interaction states shared by every pressable in the library: a teal border
 * on hover or focus, a focus ring for keyboard users, and a small press-down
 * instead of a 25% fade. The web-only keys are cast, as the cursor already was.
 */
function interactionStyle(state: PressState, restBorder: string) {
  const lit = !!(state.hovered || state.focused);
  return {
    borderColor: lit ? ACCENT : restBorder,
    opacity: state.pressed ? 0.92 : 1,
    transform: state.pressed ? [{ scale: 0.985 }] : [],
    ...(Platform.OS === 'web'
      ? ({
          cursor: 'pointer',
          transitionProperty: 'border-color, transform',
          transitionDuration: '120ms',
          ...(state.focused
            ? { outlineStyle: 'solid', outlineWidth: 3, outlineColor: ACCENT, outlineOffset: 2 }
            : {}),
        } as object)
      : {}),
  };
}

/**
 * One result. Rows always sit under a single-kind heading, so none repeats
 * its kind: a heading that already says «أوراق عمل» does not need it again.
 *
 * Three shapes, by what the item is and how much room there is:
 *  - a **card** — 16:9 cover over the text — for videos, infographics and
 *    photos in a multi-column track, because those are things you recognise by
 *    their picture;
 *  - a **row with a 16:9 thumbnail** for the same kinds on a phone, where a
 *    full-width cover per item would make a long list very long;
 *  - the plain **row** for everything without a picture.
 */
function ResourceRow({
  item,
  accent,
  gradeId,
  cols = 1,
}: {
  item: ResourceItem;
  accent: string;
  /** The grade on screen: a book code carries no grade of its own, and its subject is named within one. */
  gradeId: string;
  /** Cards per row in the surrounding track. */
  cols?: Cols;
}) {
  const thumb = itemThumbnail(item);
  // A self-hosted (non-YouTube) video has no cover of its own — extract one
  // from the file itself rather than leaving it on the icon tile forever.
  const [generatedThumb, setGeneratedThumb] = useState<string | null>(null);
  useEffect(() => {
    if (thumb || item.kind !== 'video' || !item.url) return;
    let cancelled = false;
    void getVideoFrameThumbnail(item.url).then(uri => {
      if (!cancelled) setGeneratedThumb(uri);
    });
    return () => {
      cancelled = true;
    };
  }, [thumb, item.kind, item.url]);
  const effectiveThumb = thumb ?? generatedThumb;
  // A cover URL can be present but dead (wrong link, expired share, a page
  // instead of a direct image) — fall back to the icon tile rather than the
  // blank gap `<Image>` leaves behind when it fails to load.
  const [thumbFailed, setThumbFailed] = useState(false);
  const showThumb = effectiveThumb && !thumbFailed;
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const isAr = lang === 'ar';
  const title = isAr ? item.titleAr : item.titleEn;
  const page =
    item.page === undefined
      ? null
      : isAr
        ? item.page.toLocaleString('ar-EG')
        : String(item.page);
  const printable = item.actions.includes('print');
  const sheet = printable ? premadeSheet(item.nativeId) : undefined;
  const questionCount = sheet?.content.sections.reduce((n, s) => n + s.questions.length, 0) ?? 0;
  // A sheet's note says what a teacher gets before printing; a title alone
  // does not tell «12 questions with a key» from «a blank page».
  const note = item.description ?? (sheet ? t('premadeSheetMeta', questionCount) : null);
  // A book code reads «what it opens» (the headline, like every other row),
  // with «which book» and «which page» underneath — the page and book are where
  // to find the printed code. The kind is deliberately not shown: the title says
  // what it is, and «صفحة ويب» on every row told a teacher nothing.
  const isBook = item.source === 'book-qr';
  // A row with no title of its own already uses the book as its headline.
  const bookName = isBook && item.bookTitle && item.bookTitle !== title ? item.bookTitle : null;
  const bookPage = isBook && page ? t('qrOnPage', page) : null;

  const printSheet = () => printPremadeSheet(item.nativeId, title);

  const { user } = useAuth();
  // A teacher opens the sheet first — the viewer shows it and prints, shares
  // or exports to Word from there. The viewer lives under /workspace, which is
  // teacher-only, so anyone else still gets the direct print.
  const opensSheet = printable && isTeacherRole(user?.role);
  const onPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (item.url) void openExternal(item.url);
    else if (opensSheet) router.push({ pathname: '/workspace/view' as never, params: { premade: item.nativeId } });
    else if (printable) void printSheet();
  };

  // A picture-first kind: videos, infographics and photos are recognised by
  // their picture.
  const visual = isVisualKind(item.kind);
  const asCard = visual && cols >= 2;
  const isVideo = item.kind === 'video';

  // Subject, not kind, is what tells two videos in one shelf apart.
  const subject =
    item.subjectId
      ? getSubjectsForGrade(item.gradeId ?? gradeId).find(s => s.id === item.subjectId)
      : undefined;
  const subjectName = subject ? (isAr ? subject.nameAr : subject.name) : null;

  const noteStyle = [
    styles.rowNote,
    { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' } as const,
  ];
  const titleText = (
    <Text
      numberOfLines={2}
      style={[
        styles.rowTitle,
        { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' },
      ]}
    >
      {title}
    </Text>
  );
  const notes = (
    <>
      {bookName ? <Text numberOfLines={2} style={noteStyle}>{bookName}</Text> : null}
      {bookPage ? (
        <View style={[styles.bookHeadline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={[styles.pagePill, { backgroundColor: ACCENT + '14' }]}>
            <Text style={[styles.pageText, { color: ACCENT, fontFamily: 'ReadexPro_600SemiBold' }]}>{bookPage}</Text>
          </View>
        </View>
      ) : null}
      {note ? <Text numberOfLines={2} style={noteStyle}>{note}</Text> : null}
      {item.insecure ? <Text numberOfLines={2} style={noteStyle}>{t('qrInsecureRow')}</Text> : null}
    </>
  );

  /**
   * The cover: the picture when there is one, otherwise a neutral tile — not a
   * red-tinted one, which read as an error state next to the teal. A video
   * always carries a play badge over it, so the tile says "video" once.
   */
  const cover = (large: boolean) => (
    <View
      style={[
        large ? styles.coverLarge : styles.coverSmall,
        { backgroundColor: colors.muted },
      ]}
    >
      {showThumb ? (
        <Image
          source={{ uri: effectiveThumb }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessibilityElementsHidden
          onError={() => setThumbFailed(true)}
        />
      ) : !isVideo ? (
        <Ionicons name={KIND_ICON[item.kind]} size={large ? 40 : 24} color={readableOn(accent, colors.muted, 3)} />
      ) : null}
      {isVideo ? (
        <View style={[styles.playBadge, large ? styles.playBadgeLarge : styles.playBadgeSmall, { backgroundColor: ACCENT_FILL }]}>
          <Ionicons name="play" size={large ? 20 : 14} color="#fff" style={{ marginStart: large ? 2 : 1 }} />
        </View>
      ) : null}
    </View>
  );

  const actionLabel = isVideo ? t('resourceActionWatch') : t('resourceActionOpen');
  const forwardIcon = isRTL ? 'arrow-back' : 'arrow-forward';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={item.url ? 'link' : 'button'}
      accessibilityLabel={`${t(KIND_LABEL[item.kind])} — ${title ?? ''}${bookPage ? ` — ${bookPage}` : ''}`}
      android_ripple={{ color: ACCENT + '22' }}
      style={state => [
        styles.row,
        cols > 1 && { width: cellWidthPercent(cols) } as const,
        asCard && styles.card,
        {
          backgroundColor: colors.card,
          borderRadius: colors.radius,
          flexDirection: asCard ? 'column' : isRTL ? 'row-reverse' : 'row',
        },
        interactionStyle(state as PressState, colors.border),
      ]}
    >
      {asCard ? cover(true) : null}

      {asCard ? (
        <View style={styles.cardBody}>
          {titleText}
          {notes}
          <View style={[styles.cardFooter, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {subjectName ? (
              <View style={[styles.subjectChip, { backgroundColor: ACCENT + '14' }]}>
                <Text style={[styles.subjectText, { color: ACCENT, fontFamily: 'Almarai_400Regular' }]} numberOfLines={1}>
                  {subjectName}
                </Text>
              </View>
            ) : (
              <View />
            )}
            {printable ? (
              <View style={[styles.actionPill, { backgroundColor: accent, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Ionicons name={opensSheet ? 'eye-outline' : 'print-outline'} size={14} color={textOn(accent)} />
                <Text style={[styles.actionText, { color: textOn(accent), fontFamily: 'ReadexPro_600SemiBold' }]}>
                  {t(opensSheet ? 'resourceActionOpen' : 'resourceActionPrint')}
                </Text>
              </View>
            ) : (
              <View style={[styles.actionLink, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Text style={[styles.actionLinkText, { color: ACCENT, fontFamily: 'ReadexPro_600SemiBold' }]}>{actionLabel}</Text>
                <Ionicons name={isVideo ? forwardIcon : 'open-outline'} size={16} color={ACCENT} />
              </View>
            )}
          </View>
        </View>
      ) : (
        <>
          {visual ? (
            cover(false)
          ) : showThumb ? (
            <Image
              source={{ uri: effectiveThumb }}
              style={styles.thumb}
              contentFit="cover"
              accessibilityElementsHidden
              onError={() => setThumbFailed(true)}
            />
          ) : isBook ? null : (
            <View style={[styles.thumb, styles.thumbFallback, { backgroundColor: colors.muted }]}>
              <Ionicons name={KIND_ICON[item.kind]} size={24} color={readableOn(accent, colors.muted, 3)} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            {titleText}
            {notes}
            {visual && subjectName ? (
              <Text style={[styles.rowNote, { color: ACCENT, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
                {subjectName}
              </Text>
            ) : null}
          </View>
          {printable ? (
            <View style={[styles.actionPill, { backgroundColor: accent, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Ionicons name={opensSheet ? 'eye-outline' : 'print-outline'} size={14} color={textOn(accent)} />
              <Text style={[styles.actionText, { color: textOn(accent), fontFamily: 'ReadexPro_600SemiBold' }]}>
                {t(opensSheet ? 'resourceActionOpen' : 'resourceActionPrint')}
              </Text>
            </View>
          ) : item.url ? (
            <Ionicons
              name={isVideo ? forwardIcon : 'open-outline'}
              size={20}
              color={isVideo ? ACCENT : colors.mutedForeground}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          ) : null}
        </>
      )}
    </Pressable>
  );
}

/**
 * `asTab`: rendered as the «المكتبة» tab (see `(tabs)/curriculum.tsx`) — no
 * back arrow, and room under the list for the tab bar. Without it this is
 * the same screen pushed from the Tools card and the chat «+» menu.
 */
export function LibraryScreen({ asTab = false }: { asTab?: boolean }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const { user } = useAuth();
  // Cards per row come from the width of the content track, measured below:
  // the window width ignores the desktop sidebar and CONTENT_MAX_WIDTH. Until
  // the first measurement, assume the window (capped) so nothing jumps much.
  const windowWidth = useWindowDimensions().width;
  const [trackWidth, setTrackWidth] = useState(0);
  const cols: Cols = libraryColumns(trackWidth || Math.min(windowWidth, CONTENT_MAX_WIDTH));
  const isTeacher = isTeacherRole(user?.role);
  // «اختباراتي» is a student's way back to their exams; the tile says how many
  // are waiting. Best-effort: a failed count shows the plain description, and
  // the screen behind the tile reports its own errors.
  const isStudent = isStudentRole(user?.role);
  // A parent gets the same tile as «نتائج أبنائي», without the waiting count:
  // nothing on it is theirs to start.
  const isParent = user?.role === 'parent';
  const [waitingExams, setWaitingExams] = useState<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!isStudent) return;
      let cancelled = false;
      getMyExams()
        .then(list => { if (!cancelled) setWaitingExams(actionableCount(list)); })
        .catch(() => { if (!cancelled) setWaitingExams(null); });
      return () => { cancelled = true; };
    }, [isStudent]),
  );
  const isStaff = user?.role === 'system_admin';
  // `lessonId` comes from a finished material's «من المكتبة لهذا الدرس»: the
  // library opens on that lesson (and its subject) rather than the whole grade.
  const { gradeId, lessonId: lessonParam } = useLocalSearchParams<{ gradeId?: string; gradeName?: string; lessonId?: string }>();
  // Opened from the Tools card there is no grade param: start on the user's
  // own first grade, the same narrowing the curriculum tab does (teachers pick
  // on /setup-subjects, parents and students on /setup-grade).
  const grades = useMemo(
    () => narrowToSelection(getVisibleGrades(), user?.gradeIds),
    [user?.gradeIds],
  );
  // The chips show grades highest level first, and the default is the first
  // chip — not `grades[0]`, whose catalog order puts Grade 1 before Grade 2.
  const chipGrades = useMemo(() => gradesForChips(grades), [grades]);
  const firstGrade = chipGrades[0]?.id ?? '';
  const [pickedGrade, setGrade] = useState<string>(gradeId || firstGrade);
  // The tab stays mounted while the teacher edits their grades on the profile
  // page, so the initial pick can name a grade they no longer teach — and with
  // one grade left there is no picker to move off it. Fall back to the first
  // grade they do teach; an explicit grade param is still honoured.
  const grade =
    pickedGrade === gradeId || grades.some(g => g.id === pickedGrade) ? pickedGrade : firstGrade;
  // A student has no grade picker of their own, so with no grade param the
  // library opened on the catalog's first grade — Grade 10 for a Grade 9
  // student. Start on the grade their class is in, unless they (or a param)
  // already chose one.
  useEffect(() => {
    if (!isStudent || gradeId) return;
    const initial = firstGrade;
    let cancelled = false;
    void getMyGradeIds().then(ids => {
      const own = preferredGrade(grades, ids);
      if (!cancelled && own) setGrade(prev => (prev === initial ? own.id : prev));
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent, gradeId]);
  const [pickedSubject, setSubjectId] = useState<string | null>(
    () => {
      const lesson = lessonParam ? getLessonById(lessonParam) : undefined;
      return lesson ? getBookForLesson(lesson)?.subjectId ?? null : null;
    },
  );
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [pickedLesson, setLessonId] = useState<string | null>(lessonParam || null);
  const [query, setQuery] = useState('');

  const gradeInfo = getVisibleGrades().find(g => g.id === grade);
  const gradeName = gradeInfo ? (lang === 'ar' ? gradeInfo.nameAr : gradeInfo.name) : '';

  const pickGrade = (id: string) => {
    setGrade(id);
    // Lessons and subjects belong to a grade; carrying them over empties the list.
    setSubjectId(null);
    setLessonId(null);
    setShelf(null);
  };

  // Staff uploads for this grade. Refetched on focus so an item added on the
  // upload screen is there on the way back. `useFocusEffect` alone: it also
  // re-runs when `grade` changes, and a second `useEffect` fetched everything
  // twice. The rows are kept with the grade they belong to, so a grade still
  // loading reads as loading, and a failed load is said — an unreachable
  // server used to look exactly like an empty library.
  // «أعد المحاولة» bumps `reloadKey` rather than calling the loader itself, so
  // the focus effect owns every request and cancels it: a retry fired by hand
  // could answer after the teacher had moved to another grade and overwrite
  // that grade's rows. A failure is kept with its grade for the same reason,
  // and so the notice does not flash on the next grade before it loads.
  const [uploaded, setUploaded] = useState<{ gradeId: string; rows: LibraryItem[] } | null>(null);
  const [failedGrade, setFailedGrade] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loadUploaded = useCallback(() => {
    let live = true;
    void listLibraryChecked(grade).then(rows => {
      if (!live) return;
      if (rows) {
        setUploaded({ gradeId: grade, rows });
        setFailedGrade(null);
      } else setFailedGrade(grade);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reloadKey re-runs the load on purpose
  }, [grade, reloadKey]);
  useFocusEffect(loadUploaded);
  const retryUploads = () => {
    setFailedGrade(null);
    setReloadKey(k => k + 1);
  };
  const haveUploads = uploaded?.gradeId === grade;
  const uploadedRows = useMemo(() => (haveUploads && uploaded ? uploaded.rows : []), [haveUploads, uploaded]);
  // A refocus that fails while this grade's rows are already on screen keeps
  // them and says nothing; only a grade with nothing loaded reports the failure.
  const uploadsFailed = !haveUploads && failedGrade === grade;
  const uploadsLoading = !haveUploads && !uploadsFailed;

  const premadeReady = usePremadeReady();
  const allItems = useMemo(
    () =>
      buildResourceCatalog({
        uploaded: uploadedRows,
        premade: premadeOrEmpty(premadeReady, allPremade).filter(sheet => sheet.gradeId === grade),
        qr: qrResourcesForGrade(grade),
      }),
    [grade, uploadedRows, premadeReady],
  );

  const inGrade = useMemo(() => filterResources(allItems, { gradeId: grade }), [allItems, grade]);

  // The grade's subjects, narrowed to what this teacher teaches.
  const gradeSubjectsAll = useMemo(() => getSubjectsForGrade(grade), [grade]);
  const gradeSubjects = useMemo(
    () =>
      isTeacher
        ? narrowSubjectsForGrade(gradeSubjectsAll, grade, user?.teachingAssignments, user?.subjectIds)
        : gradeSubjectsAll,
    [grade, gradeSubjectsAll, isTeacher, user?.teachingAssignments, user?.subjectIds],
  );

  // Chips only for subjects with a subject-specific row: a chip that re-shows
  // just the gradeless rows is a filter that does nothing.
  const subjects = useMemo(() => {
    const withRows = new Set(inGrade.map(i => i.subjectId).filter(Boolean));
    return gradeSubjects.filter(s => withRows.has(s.id));
  }, [inGrade, gradeSubjects]);

  // «All subjects» means all of the teacher's subjects, not every subject in
  // the grade: the chips above were narrowed but the results were not.
  const scopeSubjectIds = useMemo(
    () => (isTeacher ? scopedSubjectIds(gradeSubjects, gradeSubjectsAll) : undefined),
    [isTeacher, gradeSubjects, gradeSubjectsAll],
  );

  // What was picked may no longer be offered (grades edited on the profile page
  // while this tab stayed mounted): fall back to «all» instead of filtering to
  // nothing with no chip lit.
  const subjectId = keepIfPresent(subjects, pickedSubject);

  const items = useMemo(
    () => filterResources(inGrade, { subjectId: subjectId ?? undefined, subjectIds: scopeSubjectIds }),
    [inGrade, subjectId, scopeSubjectIds],
  );

  /**
   * Lessons that actually have something attached, so no chip empties the
   * list. Labelled with the lesson's own title from the KB, falling back to
   * the row's title when the KB doesn't know the id.
   */
  const lessons = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of items) {
      if (item.lessonId && !seen.has(item.lessonId)) {
        const lesson = getLessonById(item.lessonId);
        seen.set(item.lessonId, lesson ? (lang === 'ar' ? lesson.titleAr : lesson.titleEn) : item.titleAr);
      }
    }
    return [...seen.entries()];
  }, [items, lang]);

  // The Arabic row is `row-reverse`, whose start is its RIGHT end, but a
  // horizontal scroller opens at scroll offset 0 — the left — so «كل الدروس»
  // sat out of sight on the right with a long scroll back to it. Jump to the
  // far end when the set of chips changes (not on a tap, so choosing a chip
  // never undoes a scroll). The timer is for web, where the content-size event
  // can fire before the scroller has a width to scroll within. Same fix as the
  // FAQ's chip row.
  const lessonScroller = useRef<ScrollView>(null);
  const scrolledFor = useRef('');
  const lessonKey = lessons.map(([id]) => id).join('|');
  const scrollLessonsToStart = useCallback(() => {
    lessonScroller.current?.scrollToEnd({ animated: false });
  }, []);
  useEffect(() => {
    if (!isRTL || lessons.length < 2) return;
    scrolledFor.current = lessonKey;
    const id = setTimeout(scrollLessonsToStart, 60);
    return () => clearTimeout(id);
  }, [isRTL, lessonKey, lessons.length, scrollLessonsToStart]);

  const lessonId = keepIfPresent(
    lessons.map(([id]) => ({ id })),
    pickedLesson,
  );

  // Search narrows on top of the chips, like every other filter here. It also
  // matches a row's lesson title and subject name, in both languages: a teacher
  // types the lesson they are preparing, and a sheet filed under it rarely
  // repeats that in its own title.
  // Built once per list, not per keystroke: `getLessonById` walks the whole KB.
  const searchText = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const item of items) {
      const lesson = item.lessonId ? getLessonById(item.lessonId) : undefined;
      const subject = item.subjectId ? gradeSubjectsAll.find(s => s.id === item.subjectId) : undefined;
      byKey.set(item.key, `${lesson ? `${lesson.titleAr} ${lesson.titleEn}` : ''} ${subject ? `${subject.nameAr} ${subject.name}` : ''}`);
    }
    return byKey;
  }, [items, gradeSubjectsAll]);
  const searchExtra = useCallback((item: ResourceItem) => searchText.get(item.key) ?? '', [searchText]);
  const shown = useMemo(
    () => filterResources(items, { lessonId: lessonId ?? undefined, query, alsoMatch: searchExtra }),
    [items, lessonId, query, searchExtra],
  );

  const shelves = useMemo(() => groupIntoShelves(shown), [shown]);
  // A filter can empty the open shelf; fall back to the overview rather than a blank list.
  const openShelf = shelf ? shelves.find(g => g.shelf === shelf) ?? null : null;
  const total = shown.length;
  // As a tab, the lesson bar (or the slim bell header) above already pays for
  // the status bar; pushed as its own route, nothing does.
  const heroTop = asTab ? 12 : insets.top + 12;
  // Pushed as its own route, the teal band is what sits under the status bar.
  useLightStatusBar(!asTab);

  type FrontTile = {
    key: string;
    icon: React.ComponentProps<typeof Ionicons>['name'];
    glyph?: GlyphId;
    title: string;
    desc: string;
    descStrong?: boolean;
    look: TileLook;
    motif: MotifId;
    motifOpacity: number;
    go: () => void;
  };
  // The curriculum itself (the books, by grade, subject, unit and lesson) is
  // the first tile. It opens the browser rather than a shelf, so it is not in
  // `shelves`.
  const englishLevel = gradeInfo && (ENGLISH_HUB_GRADES as readonly number[]).includes(gradeInfo.level) ? gradeInfo.level : null;
  const front: FrontTile[] = [
    {
      key: 'curriculum', icon: 'book', title: t('curriculumTitle'), desc: t('libraryCurriculumDesc'), ...BRAND_TILE,
      go: () => router.push({ pathname: '/curriculum/browse' as never, params: { gradeId: grade } }),
    },
    // The books' figures, filed grade → subject → lesson. Opens at the grade
    // folders, not at this grade, so the whole tree is one tap away.
    {
      key: 'book-images', icon: 'images', title: t('bookImagesTitle'), desc: t('bookImagesDesc'), ...BRAND_TILE,
      go: () => router.push('/curriculum/book-images' as never),
    },
    ...(englishLevel !== null
      ? [{
          key: 'english', icon: 'headset' as const, title: t('hubTitle'), desc: t('hubListenDesc'), ...cornerTile('english'),
          go: () => router.push({ pathname: '/curriculum/english' as never, params: { grade: String(englishLevel) } }),
        }]
      : []),
    {
      key: 'lab', icon: 'flask-outline', title: t('labEntryTitle'), desc: t('labEntryHint'), ...cornerTile('lab'),
      go: () => router.push('/curriculum/lab' as never),
    },
    {
      key: 'math', icon: 'calculator-outline', title: t('mathEntryTitle'), desc: t('mathEntryHint'), ...cornerTile('math'),
      go: () => router.push('/curriculum/math' as never),
    },
    ...(quranCornerVisible(QURAN_CORNER_RELEASED, __DEV__)
      ? [{
          key: 'quran', icon: 'book-outline' as const, title: t('quranTitle'), desc: t('quranEntryHint'), ...cornerTile('quran'),
          go: () => router.push('/curriculum/quran' as never),
        }]
      : []),
    // The games hub, whole: it has its own subject and grade chips. For a student this is the way in —
    // the tools grid that also opens it is a teacher's.
    {
      key: 'play', icon: 'game-controller-outline', title: t('playHubTitle'), desc: t('playEntryHint'), ...cornerTile('play'),
      go: () => router.push('/play' as never),
    },
    // «ركن المهارات»: routines a teacher runs in class, so the tile is a teacher's.
    // The route itself is open to every role by the /curriculum prefix (nothing in it is private).
    ...(isTeacher
      ? [{
          key: 'skills', icon: 'bulb-outline' as const, title: t('skillsTitle'), desc: t('skillsEntryHint'), ...cornerTile('skills'),
          go: () => router.push('/curriculum/skills' as never),
        }]
      : []),
    {
      key: 'arts', icon: 'musical-notes-outline' as const, title: t('artsTitle'), desc: t('artsEntryHint'), ...cornerTile('arts'),
      go: () => router.push('/curriculum/arts' as never),
    },
    {
      key: 'arabic', icon: 'text-outline' as const, title: t('arabicTitle'), desc: t('arabicEntryHint'), ...cornerTile('arabic'),
      go: () => router.push('/curriculum/arabic' as never),
    },
    {
      key: 'islamic', icon: 'book-outline' as const, title: t('islamicTitle'), desc: t('islamicEntryHint'), ...cornerTile('islamic'),
      go: () => router.push('/curriculum/islamic' as never),
    },
    // The teaching strategies guide is written for teachers, and its route is closed to everyone else.
    ...(isTeacher
      ? [{
          key: 'strategies', icon: CONCEPTS['teaching-strategies'].icon, title: t('strategiesTileTitle'), desc: t('strategiesEntryHint'), ...BRAND_TILE,
          go: () => router.push('/teaching-strategies' as never),
        }]
      : []),
    // A grade's own game pages (public/lessons/), also opened from their lessons.
    ...Object.entries(LESSON_GAME_PAGES)
      .filter(([, page]) => page.gradeId === grade)
      .map(([id, page]) => ({
        key: id, icon: page.icon, title: t(page.titleKey), desc: t(page.descKey), ...BRAND_TILE,
        go: () => void Linking.openURL((Platform.OS === 'web' ? '' : PROD_ORIGIN) + page.path),
      })),
    // «ملخصات الدروس»: a student's revision pass over a lesson that has an approved explanation.
    // The API route is student-only, so the tile is too (a parent's account would be refused).
    ...(isStudent
      ? [{
          key: 'summaries', icon: 'albums-outline' as const, title: t('summariesTileTitle'), desc: t('summariesTileDesc'), ...BRAND_TILE,
          go: () => router.push({ pathname: '/curriculum/summaries' as never, params: { gradeId: grade } }),
        }]
      : []),
    ...(isStudent || isParent
      ? [{
          key: 'exams',
          icon: 'document-text' as const,
          title: t(isParent ? 'childResultsTitle' : 'myExamsTitle'),
          desc: isParent ? t('childResultsTileDesc') : waitingExams ? t('myExamsTileCount', waitingExams) : t('myExamsTileDesc'),
          descStrong: !!waitingExams,
          ...BRAND_TILE,
          go: () => router.push('/my-exams' as never),
        }]
      : []),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Band color={ACCENT_FILL} motif="leaf" style={[styles.hero, { paddingTop: heroTop }]}>
        {asTab ? null : (
          <BackButton color="#fff" style={[styles.backBtn, { alignSelf: isRTL ? 'flex-end' : 'flex-start' }]} />
        )}
        {/* Title block and the staff button share a row: the band used to
            stack title, meta and button, and cost ~165px to say three things. */}
        <View style={[styles.heroRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={[styles.heroTitle, { fontFamily: 'ReadexPro_700Bold', textAlign: isRTL ? 'right' : 'left' }]}>
              {t('resourcesTitle')}
            </Text>
            <Text style={[styles.heroMeta, { fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
              {gradeName ? `${gradeName} · ` : ''}
              {t('resourcesCount', total)}
            </Text>
          </View>
          {isStaff ? (
            <Pressable
              onPress={() => router.push({ pathname: '/admin/library' as never, params: { gradeId: grade } })}
              accessibilityRole="button"
              style={[styles.addBtn, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <Ionicons name="add-circle-outline" size={20} color={ACCENT_FILL} />
              <Text style={[styles.addBtnText, { color: ACCENT_FILL, fontFamily: 'ReadexPro_600SemiBold' }]}>
                {t('libraryAddResource')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </Band>

      <ScrollView
        contentContainerStyle={{ paddingBottom: asTab ? 120 : 48, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        showsVerticalScrollIndicator={false}
      >
        <View onLayout={e => setTrackWidth(Math.round(e.nativeEvent.layout.width))}>
        <Text
          style={[
            styles.intro,
            { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' },
          ]}
        >
          {t('resourcesIntro')}
        </Text>

        <View
          style={[
            styles.search,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderRadius: colors.radius,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
          ]}
        >
          <Ionicons name="search" size={20} color={colors.mutedForeground} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('resourcesSearchPlaceholder')}
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel={t('resourcesSearchPlaceholder')}
            returnKeyType="search"
            autoCorrect={false}
            style={[
              styles.searchInput,
              {
                color: colors.foreground,
                fontFamily: 'Almarai_400Regular',
                textAlign: isRTL ? 'right' : 'left',
                writingDirection: isRTL ? 'rtl' : 'ltr',
              },
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
            ]}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel={t('resourcesSearchClear')}
              hitSlop={10}
            >
              <Ionicons name="close-circle" size={20} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>

        {grades.length > 1 ? (
          <ChipRow
            isRTL={isRTL}
            options={chipGrades.map(g => ({ id: g.id, label: lang === 'ar' ? g.nameAr : g.name }))}
            active={grade}
            onPick={id => id && pickGrade(id)}
          />
        ) : null}

        {subjects.length > 1 ? (
          <ChipRow
            isRTL={isRTL}
            options={[
              { id: null, label: t('resourcesAllSubjects') },
              ...subjects.map(s => ({ id: s.id, label: lang === 'ar' ? s.nameAr : s.name })),
            ]}
            active={subjectId}
            onPick={id => {
              setSubjectId(id);
              setLessonId(null);
            }}
          />
        ) : null}

        {lessons.length > 1 ? (
          <ScrollView
            ref={lessonScroller}
            horizontal
            showsHorizontalScrollIndicator={false}
            onContentSizeChange={() => {
              if (isRTL && scrolledFor.current !== lessonKey) {
                scrolledFor.current = lessonKey;
                scrollLessonsToStart();
              }
            }}
            // minWidth fills the track so row-reverse packs the chips against
            // the right edge; without it a short list hugs the left in RTL.
            contentContainerStyle={[styles.chipRow, isRTL && { flexDirection: 'row-reverse', minWidth: '100%' }]}
          >
            {/* The KB id is what is held in state; the title is only shown. */}
            {[null, ...lessons.map(([id]) => id)].map(id => (
              <FilterChip
                key={id ?? 'all-lessons'}
                label={id === null ? t('resourcesAllLessons') : (lessons.find(([l]) => l === id)?.[1] ?? id)}
                on={id === lessonId}
                maxWidth={220}
                onPress={() => setLessonId(id)}
              />
            ))}
          </ScrollView>
        ) : null}

        {shelves.length > 0 ? (
          <ShelfTabs
            shelves={shelves}
            active={openShelf ? openShelf.shelf : null}
            total={total}
            onPick={setShelf}
          />
        ) : null}

        {uploadsFailed ? (
          <View
            accessibilityRole="alert"
            style={[styles.notice, { backgroundColor: colors.muted, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          >
            <Ionicons name="cloud-offline-outline" size={20} color={colors.mutedForeground} />
            <Text style={[styles.noticeText, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
              {t('libraryLoadFailed')}
            </Text>
            <Pressable
              onPress={() => { Haptics.selectionAsync(); retryUploads(); }}
              accessibilityRole="button"
              hitSlop={8}
              style={styles.noticeBtn}
            >
              <Text style={[styles.viewAllText, { color: ACCENT, fontFamily: 'ReadexPro_600SemiBold' }]}>{t('retry')}</Text>
            </Pressable>
          </View>
        ) : null}

        {openShelf ? (
          // The tab above already names the shelf and counts it, so the list
          // starts straight away: there is no separate shelf page to get out of.
          <View style={styles.section}>
            <View style={[styles.rows, cols > 1 && styles.rowsGrid, cols > 1 && isRTL && { flexDirection: 'row-reverse' }]}>
              {openShelf.items.map(item => (
                <ResourceRow key={item.key} item={item} accent={SHELF_COLOR[openShelf.shelf]} gradeId={grade} cols={cols} />
              ))}
            </View>
          </View>
        ) : (
          <>
          <View style={[styles.tiles, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {front.map((tile, i) => (
              <LibraryTile
                key={tile.key}
                index={i}
                icon={tile.icon}
                glyph={tile.glyph}
                title={tile.title}
                desc={tile.desc}
                descStrong={tile.descStrong}
                look={tile.look}
                motif={tile.motif}
                motifOpacity={tile.motifOpacity}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  tile.go();
                }}
              />
            ))}
          </View>
          {/* The overview: every shelf, a preview of each, and a way into it.
              This replaces the grid of shelf tiles, which led to a page of its
              own and a «back» button to get out of it. */}
          {shelves.map(({ shelf: id, items: rows }) => {
            const preview = rows.slice(0, previewCount(cols, isVisualKind(id)));
            return (
              <View key={id} style={styles.section}>
                <View style={[styles.shelfHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.shelfTitleRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Ionicons name={SHELF_ICON[id]} size={20} color={readableOn(SHELF_COLOR[id], colors.card, 3)} />
                    <Text style={[styles.sectionTitle, { paddingHorizontal: 0, color: colors.foreground, fontFamily: 'ReadexPro_700Bold' }]}>
                      {t(SHELF_LABEL[id])} · {rows.length}
                    </Text>
                  </View>
                  {rows.length > preview.length ? (
                    <Pressable
                      onPress={() => { Haptics.selectionAsync(); setShelf(id); }}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('libraryViewAll')}: ${t(SHELF_LABEL[id])}`}
                      hitSlop={8}
                      style={[styles.viewAll, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                    >
                      <Text style={[styles.viewAllText, { color: ACCENT, fontFamily: 'ReadexPro_600SemiBold' }]}>
                        {t('libraryViewAll')}
                      </Text>
                      <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={16} color={ACCENT} />
                    </Pressable>
                  ) : null}
                </View>
                {preview.length > 0 ? (
                  <View style={[styles.rows, cols > 1 && styles.rowsGrid, cols > 1 && isRTL && { flexDirection: 'row-reverse' }]}>
                    {preview.map(item => (
                      <ResourceRow key={item.key} item={item} accent={SHELF_COLOR[id]} gradeId={grade} cols={cols} />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
          {shelves.length === 0 && uploadsLoading ? (
            // Uploads still on their way: «nothing here» would be said, then taken back.
            <View style={styles.empty}>
              <ActivityIndicator color={ACCENT} />
            </View>
          ) : shelves.length === 0 && !uploadsFailed ? (
            <View style={styles.empty}>
              <Ionicons name="library-outline" size={40} color={colors.mutedForeground} />
              <Text
                style={[styles.emptyText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}
              >
                {query.trim() ? t('resourcesSearchEmpty', query.trim()) : t('resourcesEmpty')}
              </Text>
            </View>
          ) : null}
          </>
        )}
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * One filter chip. At least 44px tall (the touch minimum — they were ~31px),
 * with the same hover, focus and press states as a card.
 */
function FilterChip({
  label,
  on,
  onPress,
  maxWidth,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  maxWidth?: number;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      aria-selected={on}
      style={state => [
        styles.chip,
        { backgroundColor: on ? ACCENT : colors.muted },
        interactionStyle(state as PressState, on ? ACCENT : 'transparent'),
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.chipText,
          {
            maxWidth,
            color: on ? palette.primaryForeground : colors.mutedForeground,
            fontFamily: on ? 'ReadexPro_600SemiBold' : 'Almarai_400Regular',
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Filter chips that wrap onto further lines instead of scrolling sideways: a
 * clipped row hides options, and a grade or subject list is short enough that
 * wrapping costs one extra line at most. `null` is the "all" chip.
 */
function ChipRow({
  options,
  active,
  onPick,
  isRTL,
}: {
  options: Array<{ id: string | null; label: string }>;
  active: string | null;
  onPick: (id: string | null) => void;
  isRTL: boolean;
}) {
  return (
    <View style={[styles.chipRow, styles.chipRowWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      {options.map(o => (
        <FilterChip key={o.id ?? 'all'} label={o.label} on={o.id === active} onPress={() => onPick(o.id)} />
      ))}
    </View>
  );
}

/**
 * The shelves as tabs, each with its count, above the results. The first tab
 * is the overview. Wraps rather than scrolls, like the chips.
 */
function ShelfTabs({
  shelves,
  active,
  total,
  onPick,
}: {
  shelves: Array<{ shelf: Shelf; items: ResourceItem[] }>;
  active: Shelf | null;
  total: number;
  onPick: (shelf: Shelf | null) => void;
}) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const num = (n: number) => (lang === 'ar' ? n.toLocaleString('ar-EG') : String(n));
  const tab = (id: Shelf | null, label: string, count: number, icon?: React.ComponentProps<typeof Ionicons>['name'], iconColor?: string) => {
    const on = id === active;
    return (
      <Pressable
        key={id ?? 'all'}
        onPress={() => {
          Haptics.selectionAsync();
          onPick(id);
        }}
        accessibilityRole="tab"
        aria-selected={on}
        accessibilityLabel={`${label}, ${count}`}
        style={state => [
          styles.tab,
          {
            backgroundColor: on ? ACCENT : colors.card,
            flexDirection: isRTL ? 'row-reverse' : 'row',
          },
          interactionStyle(state as PressState, on ? ACCENT : colors.border),
        ]}
      >
        {icon ? <Ionicons name={icon} size={20} color={on ? palette.primaryForeground : iconColor} /> : null}
        <Text
          style={[
            styles.tabText,
            { color: on ? palette.primaryForeground : colors.foreground, fontFamily: on ? 'ReadexPro_600SemiBold' : 'Almarai_400Regular' },
          ]}
        >
          {label}
        </Text>
        <View style={[styles.tabCount, { backgroundColor: on ? 'rgba(255,255,255,0.22)' : colors.muted }]}>
          <Text style={[styles.countText, { color: on ? palette.primaryForeground : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold' }]}>
            {num(count)}
          </Text>
        </View>
      </Pressable>
    );
  };
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.chipRow, styles.chipRowWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      {tab(null, t('libraryTabAll'), total)}
      {shelves.map(({ shelf: id, items }) => tab(id, t(SHELF_LABEL[id]), items.length, SHELF_ICON[id], readableOn(SHELF_COLOR[id], colors.card, 3)))}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 16, gap: 4 },
  heroRow: { alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  backBtn: { padding: 4 },
  heroTitle: { color: '#fff', fontSize: 24, lineHeight: 34 },
  heroMeta: { color: 'rgba(255,255,255,0.95)', fontSize: TYPE.body, lineHeight: 24 },
  addBtn: {
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fff',
    borderRadius: 22,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: 'center',
  },
  addBtnText: { fontSize: 14 },
  intro: { fontSize: TYPE.body, lineHeight: 23, paddingHorizontal: 20, paddingTop: 14 },
  search: { alignItems: 'center', gap: 10, borderWidth: 1, marginHorizontal: 20, marginTop: 12, paddingHorizontal: 14, minHeight: 48 },
  searchInput: { flex: 1, fontSize: TYPE.body, paddingVertical: 10 },
  chipRow: { gap: 8, paddingHorizontal: 20, paddingVertical: 8 },
  chipRowWrap: { flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
  },
  chipText: { fontSize: 14 },
  tab: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
  },
  tabText: { fontSize: 14 },
  tabCount: { paddingHorizontal: 8, paddingVertical: 1, borderRadius: 10 },
  viewAll: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  viewAllText: { fontSize: 14 },
  section: { paddingTop: 14, gap: 10 },
  tiles: { flexWrap: 'wrap', gap: 12, paddingHorizontal: 20, paddingTop: 14 },
  shelfHeader: { alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 20, flexWrap: 'wrap' },
  shelfTitleRow: { alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: TYPE.bodyLg, paddingHorizontal: 20 },
  countText: { fontSize: TYPE.dense },
  rows: { gap: 10, paddingHorizontal: 20 },
  rowsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  row: { alignItems: 'center', gap: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 12 },
  // The card: a 16:9 cover over the text, nothing between the cover and the edge.
  card: { flexDirection: 'column', alignItems: 'stretch', gap: 0, padding: 0, overflow: 'hidden' },
  cardBody: { padding: 14, gap: 4 },
  cardFooter: { alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10 },
  coverLarge: { width: '100%', aspectRatio: 16 / 9, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  coverSmall: { width: 112, height: 63, borderRadius: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 },
  playBadge: { alignItems: 'center', justifyContent: 'center' },
  playBadgeLarge: { width: 48, height: 48, borderRadius: 24 },
  playBadgeSmall: { width: 30, height: 30, borderRadius: 15 },
  subjectChip: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, flexShrink: 1 },
  subjectText: { fontSize: TYPE.caption },
  actionLink: { alignItems: 'center', gap: 6 },
  actionLinkText: { fontSize: 14 },
  thumb: { width: 64, height: 48, borderRadius: 6, flexShrink: 0 },
  thumbFallback: { alignItems: 'center', justifyContent: 'center' },
  actionPill: {
    alignItems: 'center',
    gap: 6,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  actionText: { fontSize: TYPE.caption },
  rowTitle: { fontSize: 16, lineHeight: 25 },
  bookHeadline: { alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  pagePill: { paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999 },
  pageText: { fontSize: TYPE.dense },
  rowNote: { fontSize: 14, lineHeight: 22, marginTop: 2 },
  empty: { alignItems: 'center', gap: 10, paddingTop: 48, paddingHorizontal: 40 },
  notice: { alignItems: 'center', gap: 10, marginHorizontal: 20, marginTop: 12, paddingHorizontal: 14, paddingVertical: 10 },
  noticeText: { flex: 1, fontSize: 14, lineHeight: 22 },
  noticeBtn: { minHeight: 44, justifyContent: 'center' },
  emptyText: { fontSize: TYPE.body, textAlign: 'center', lineHeight: 23 },
});

export default LibraryScreen;
