import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '@/context/LanguageContext';
import { confirm } from '@/services/confirm';
import { goBack } from '@/services/navigation';
import { DECK_ACCENT, DECK_BG, DECK_CARD_BG } from '@/services/deckTheme';
import { getItem, saveItem, updateItem } from '@/services/workspace';
import { boardFileOf, boardFileVersionOf, docOfFile, isBoardDirty, parseBoard, serializeBoard } from '@/services/boardFile';
import { PenCanvas, type PenCanvasHandle } from '@/components/classroom/PenLayer';
import { SelectionBar } from '@/components/classroom/SelectionBar';
import { BOARD_PEN_COLORS, BOARD_PEN_LABEL_KEYS } from '@/services/penColors';
import { boardScope } from '@/services/boardScope';
import { BoardBackground } from '@/components/classroom/BoardBackground';
import { exportAsPDF } from '@/services/share';
import { shareMaterialLink } from '@/services/materialShareAction';
import { shareSvgAsImage } from '@/services/boardImage';
import type { ShapeKind } from '@/services/boardShapes';
import { NO_INSTRUMENTS, defaultProtractor, defaultRuler, type Instruments } from '@/services/boardInstruments';
import { toArabicDigits } from '@/services/labFormat';
import { exportFilename } from '@/services/exportFilename';
import { buildBoardHTML, buildBoardPageSVG } from '@/services/boardExportHtml';
import { BoardToolbar, type BoardTool } from '@/components/classroom/BoardToolbar';
import { TextLayer } from '@/components/classroom/TextLayer';
import { TextDialog, type TextDialogResult } from '@/components/classroom/TextDialog';
import { BoardSaveDialog } from '@/components/classroom/BoardSaveDialog';
import { SolveDialog } from '@/components/classroom/SolveDialog';
import { GraphDialog } from '@/components/classroom/GraphDialog';
import { MATH_ERROR_KEY } from '@/components/math/mathErrors';
import type { TranslationKey } from '@/services/i18n';
import { graphStrokes, type BoardGraphFailure } from '@/services/boardGraph';
import { SolutionBlock } from '@/components/classroom/SolutionBlock';
import { Toast } from '@/components/ui/Toast';
import type { BoardSolution } from '@workspace/math-verify';
import { remoteAIService as aiService } from '@/services/ai/RemoteAIService';
import { isAbortError } from '@/services/ai/aiProvenance';
import { solveErrorKey } from '@/services/solve';
import {
  firstInk,
  trackWhiteboardDrawn,
  trackWhiteboardExported,
  trackWhiteboardOpened,
  trackWhiteboardSaved,
  trackWhiteboardSolved,
  trackWhiteboardText,
  whiteboardSource,
} from '@/services/classUsage';
import {
  BOARD_DEFAULT_WIDTH,
  EMPTY_DOC,
  MAX_PAGES,
  addPage,
  canRedo,
  canUndo,
  clearBoard,
  commitInk,
  commitStrokes,
  duplicatePage,
  movePage,
  currentPage,
  docHasInk,
  docHasSolution,
  fitCanvas,
  goToPage,
  hasInk,
  localizeDigits,
  removePage,
  redoBoard,
  undoBoard,
  updateCurrent,
  withSolution,
  MAX_TEXTS_PER_PAGE,
  TEXT_SIZES,
  addText,
  docHasText,
  makeText,
  moveText,
  removeText,
  textSizeFor,
  updateText,
  type BoardBackground as BoardBackgroundKind,
  type BoardDoc,
  type TextItem,
} from '@/services/whiteboardModel';
import { NO_PICK, type Pick } from '@/services/boardInk';

type Saved = { id: string; title: string; json: string };

/**
 * The board (سبورة). Opened from the presentation (Back returns to the same
 * slide, which stays mounted underneath) or from «موادي» with `savedId`.
 *
 * The page is a 16:9 stage fitted into the screen. `PenCanvas` measures the
 * stage, so ink is stored as fractions of the stage width and looks the same
 * on every screen; stroke widths scale with the stage (`strokeScale`).
 *
 * Save writes a `'board'` material (`services/boardFile.ts`): the first save
 * asks for a name, later ones update the same material. What counts as
 * unsaved work is "the board no longer serialises to what was saved" — so
 * clearing a page, deleting a page that has ink, and leaving with unsaved
 * changes on ANY page all ask first. Android's hardware back, the close
 * button and (on web) Escape are intercepted; the browser's own back button
 * and closing the tab are not.
 *
 * A page can also carry an AI-solved problem («حلّ مسألة»): the teacher types
 * a problem, the model's steps appear as a block over the page and are revealed
 * one at a time. The solution is saved with the board (file v2) and exported
 * with it; the block takes no touches, so ink passes straight through it.
 *
 * A saved board that fails validation is refused with a message and the
 * screen stays blank; Save then creates a NEW material and never overwrites
 * the unreadable one.
 */
export default function WhiteboardScreen() {
  const { t, isRTL, lang } = useLanguage();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ savedId?: string; topic?: string; subject?: string; grade?: string; gradeIdx?: string; subjectIdx?: string; from?: string }>();
  // What a new board is filed under: the presentation's names, else Today's / the Tools tab's picker positions.
  const scope = useMemo(
    () => boardScope({ subject: params.subject, grade: params.grade, gradeIdx: params.gradeIdx, subjectIdx: params.subjectIdx }),
    [params.subject, params.grade, params.gradeIdx, params.subjectIdx],
  );
  // How the board was reached, fixed at the first render: the usage events below report it.
  const source = useRef(whiteboardSource(params)).current;
  const drawnReported = useRef(false);
  useEffect(() => { trackWhiteboardOpened(source); }, [source]);
  const [doc, setDoc] = useState<BoardDoc>(EMPTY_DOC);
  const [color, setColor] = useState(BOARD_PEN_COLORS[0]!);
  const [width, setWidth] = useState(BOARD_DEFAULT_WIDTH);
  const [tool, setTool] = useState<BoardTool>('pen');
  const [shapeKind, setShapeKind] = useState<ShapeKind>('line');
  // The ruler and protractor laid on the page: tools, not ink, so they are never saved, exported or shared.
  const [instruments, setInstruments] = useState<Instruments>(NO_INSTRUMENTS);
  // The text being typed or edited: a new one at a spot of the page (`index` null), or an existing one.
  const [textDraft, setTextDraft] = useState<null | { seq: number; index: number | null; x: number; y: number; initial: string; color: string; size: number }>(null);
  // Each draft gets the next number, which is the dialog's `key`: it starts fresh for every text.
  const textSeq = useRef(0);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [loading, setLoading] = useState(!!params.savedId);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [askTitle, setAskTitle] = useState(false);
  const [askSolve, setAskSolve] = useState(false);
  const [askGraph, setAskGraph] = useState(false);
  // The select tool's pick, told to us by the canvas, and the handle its selection bar acts through.
  const penRef = useRef<PenCanvasHandle>(null);
  const [picked, setPicked] = useState<Pick>(NO_PICK);
  /** The texts as a picked one is being dragged, so the text layer follows the finger (null when nothing is). */
  const [textPreview, setTextPreview] = useState<readonly TextItem[] | null>(null);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [solveBusy, setSolveBusy] = useState(false);
  const [solveError, setSolveError] = useState<string | null>(null);
  const solveAbort = useRef<AbortController | null>(null);
  // How many steps of each solution are revealed. Transient on purpose (a
  // reopened board shows its solutions fully revealed), keyed by the solution
  // object itself so adding, deleting or reordering pages cannot hand one
  // page's state to another.
  const revealRef = useRef(new WeakMap<BoardSolution, number>());
  const [, bumpReveal] = useReducer((n: number) => n + 1, 0);
  const [saveBusy, setSaveBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [toast, setToast] = useState({ msg: '', visible: false });
  const showToast = useCallback((msg: string) => setToast({ msg, visible: true }), []);
  // The reopen effect reads these through refs so a language change (a new `t`)
  // does not re-fetch the board and overwrite strokes drawn since it loaded.
  const tRef = useRef(t);
  tRef.current = t;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  // Listeners registered once read the document through refs.
  const docRef = useRef(doc);
  docRef.current = doc;
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const askTitleRef = useRef(askTitle);
  askTitleRef.current = askTitle;
  const askSolveRef = useRef(askSolve);
  askSolveRef.current = askSolve;
  const askGraphRef = useRef(askGraph);
  askGraphRef.current = askGraph;
  const askTextRef = useRef(textDraft !== null);
  askTextRef.current = textDraft !== null;

  // One confirm dialog at a time, shared by leave, clear and delete-page: a held
  // Escape key repeats, and each repeat would otherwise stack another dialog.
  const busy = useRef(false);
  const saving = useRef(false);
  const exporting = useRef(false);

  const page = currentPage(doc);
  const stage = fitCanvas(area.w, area.h);
  const dirty = useMemo(() => isBoardDirty(doc, saved?.json ?? null), [doc, saved]);

  const leave = useCallback(async () => {
    if (busy.current || askTitleRef.current || askSolveRef.current || askGraphRef.current || askTextRef.current) return;
    if (!isBoardDirty(docRef.current, savedRef.current?.json ?? null)) {
      goBack();
      return;
    }
    busy.current = true;
    try {
      const ok = await confirm({
        title: t('boardLeaveTitle'),
        message: t('boardLeaveMessage'),
        confirmLabel: t('boardLeaveConfirm'),
        cancelLabel: t('cancel'),
        destructive: true,
      });
      if (ok) goBack();
    } finally {
      busy.current = false;
    }
  }, [t]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      void leave();
      return true;
    });
    return () => sub.remove();
  }, [leave]);

  // Esc is a reflex key on web; without this it would fall through to the
  // presentation's handler and drop the board's ink unasked. While the name
  // dialog is open Escape belongs to the dialog (its Modal closes it).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || askTitleRef.current || askSolveRef.current || askGraphRef.current || askTextRef.current) return;
      e.preventDefault();
      void leave();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [leave]);

  useEffect(() => () => solveAbort.current?.abort(), []);

  // Reopen a saved board. Nothing is drawn until it has loaded, so a stroke
  // can never be overwritten by the load finishing.
  useEffect(() => {
    const id = params.savedId;
    if (!id) return;
    let live = true;
    void getItem(id).then(item => {
      if (!live) return;
      const parsed = item && item.type === 'board' ? parseBoard(item.content) : null;
      if (item && parsed && parsed.ok) {
        const next = docOfFile(parsed.file);
        const r = serializeBoard(next);
        setDoc(next);
        setSaved(r.ok ? { id: item.id, title: item.title, json: r.json } : null);
      } else {
        showToastRef.current(tRef.current('boardOpenFailed'));
      }
      setLoading(false);
    }).catch(() => {
      if (!live) return;
      showToastRef.current(tRef.current('boardOpenFailed'));
      setLoading(false);
    });
    return () => { live = false; };
  }, [params.savedId]);

  const onClear = useCallback(async () => {
    if (busy.current) return;
    if (!hasInk(currentPage(docRef.current).board)) return;
    busy.current = true;
    try {
      const ok = await confirm({
        title: t('boardClearTitle'),
        message: t('boardClearMessage'),
        confirmLabel: t('boardClearConfirm'),
        cancelLabel: t('cancel'),
        destructive: true,
      });
      if (ok) setDoc(d => updateCurrent(d, p => ({ ...p, board: clearBoard(p.board) })));
    } finally {
      busy.current = false;
    }
  }, [t]);

  const onDeletePage = useCallback(async () => {
    if (busy.current) return;
    const d = docRef.current;
    if (d.pages.length <= 1) return;
    // A page holding only a solution has no ink but is still work worth a confirm.
    if (!hasInk(currentPage(d).board) && !currentPage(d).solution) {
      setDoc(x => removePage(x));
      return;
    }
    busy.current = true;
    try {
      const ok = await confirm({
        title: t('boardDeletePageTitle'),
        message: t('boardDeletePageMessage'),
        confirmLabel: t('boardDeletePageConfirm'),
        cancelLabel: t('cancel'),
        destructive: true,
      });
      if (ok) setDoc(x => removePage(x));
    } finally {
      busy.current = false;
    }
  }, [t]);

  const shownOf = useCallback((s: BoardSolution) => revealRef.current.get(s) ?? s.steps.length, []);

  /** Opens the dialog; a page that already has a solution asks before a model call is spent. */
  const onOpenSolve = useCallback(async () => {
    if (busy.current || loading) return;
    if (currentPage(docRef.current).solution) {
      busy.current = true;
      try {
        const ok = await confirm({
          title: t('solveReplaceTitle'),
          message: t('solveReplaceMessage'),
          confirmLabel: t('solveReplaceConfirm'),
          cancelLabel: t('cancel'),
          destructive: true,
        });
        if (!ok) return;
      } finally {
        busy.current = false;
      }
    }
    setSolveError(null);
    setAskSolve(true);
  }, [loading, t]);

  const onSolve = useCallback(async (problem: string) => {
    if (solveAbort.current) return;
    const controller = new AbortController();
    solveAbort.current = controller;
    setSolveBusy(true);
    setSolveError(null);
    try {
      const solved = await aiService.solveProblem(
        { problem, language: lang === 'ar' ? 'arabic' : 'english' },
        { signal: controller.signal },
      );
      // Cancel pressed in the same tick the answer landed: do not commit it.
      if (controller.signal.aborted) return;
      revealRef.current.set(solved, 0);
      setDoc(d => updateCurrent(d, p => withSolution(p, solved)));
      setAskSolve(false);
      trackWhiteboardSolved(true);
    } catch (e) {
      // Cancel is not an error to explain.
      if (!isAbortError(e)) {
        setSolveError(t(solveErrorKey(e)));
        trackWhiteboardSolved(false);
      }
    } finally {
      solveAbort.current = null;
      setSolveBusy(false);
    }
  }, [lang, t]);

  // One curve is ONE history step, however many pieces it breaks into. The page's axes are what it is
  // drawn against, so a blank or grid page is switched to them.
  const onGraph = useCallback((equation: string, mark: boolean) => {
    const r = graphStrokes(equation, { color, width }, { mark, lang });
    if (!r.ok) {
      setGraphError(t(graphErrorKey(r.reason)));
      return;
    }
    // The curve, its dots and their labels are one history step. Labels that would pass the page's text limit are dropped.
    setDoc(d => updateCurrent(d, p => {
      const room = Math.max(0, MAX_TEXTS_PER_PAGE - p.board.texts.length);
      const labels = r.texts.slice(0, room);
      return {
        ...p,
        background: 'axes',
        board: commitInk(p.board, [...p.board.strokes, ...r.strokes], labels.length > 0 ? [...p.board.texts, ...labels] : p.board.texts),
      };
    }));
    setAskGraph(false);
    setGraphError(null);
    setTool('pen');
  }, [color, width, t]);

  const onCancelSolve = useCallback(() => {
    solveAbort.current?.abort();
    setAskSolve(false);
    setSolveError(null);
  }, []);

  const onNextStep = useCallback(() => {
    const s = currentPage(docRef.current).solution;
    if (!s) return;
    revealRef.current.set(s, Math.min(s.steps.length, shownOf(s) + 1));
    bumpReveal();
  }, [shownOf]);

  const onHideAll = useCallback(() => {
    const s = currentPage(docRef.current).solution;
    if (!s) return;
    revealRef.current.set(s, 0);
    bumpReveal();
  }, []);

  /** Removing a solution is not undoable, so it asks once steps are showing. */
  const onDeleteSolution = useCallback(async () => {
    if (busy.current) return;
    const s = currentPage(docRef.current).solution;
    if (!s) return;
    if (shownOf(s) === 0) {
      setDoc(d => updateCurrent(d, p => withSolution(p, null)));
      return;
    }
    busy.current = true;
    try {
      const ok = await confirm({
        title: t('solveDeleteTitle'),
        message: t('solveDeleteMessage'),
        confirmLabel: t('solveDeleteConfirm'),
        cancelLabel: t('cancel'),
        destructive: true,
      });
      if (ok) setDoc(d => updateCurrent(d, p => withSolution(p, null)));
    } finally {
      busy.current = false;
    }
  }, [shownOf, t]);

  /** «السبورة — <the lesson>», else «السبورة <today, Latin digits>». */
  const defaultTitle = useCallback(() => {
    const base = t('whiteboardTool');
    const topic = (params.topic ?? '').trim();
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    // Local parts, not toISOString(): that is the UTC day, so before 03:00 in Jordan it is yesterday.
    const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    return topic ? `${base} — ${topic}` : `${base} ${day}`;
  }, [params.topic, t]);

  const persist = useCallback(async (title: string) => {
    if (saving.current) return;
    const r = serializeBoard(docRef.current);
    const version = boardFileVersionOf(docRef.current); // the lowest that holds it: 1, 2 with a solution, 3 with text
    if (!r.ok) {
      showToast(t('boardTooBig'));
      return;
    }
    // `serializeBoard` does not validate. Refuse to store a string that
    // `parseBoard` would not read back: a board that saves but cannot be
    // reopened loses the teacher's work.
    if (!parseBoard(r.json).ok) {
      showToast(t('boardTooBig'));
      return;
    }
    saving.current = true;
    setSaveBusy(true);
    try {
      let id = savedRef.current?.id ?? null;
      const first = !id;
      // `updateItem` answers false when the material is gone (deleted from
      // «موادي» while the board was open): fall through to creating a new one,
      // which is what pressing Save meant. It is given only what changed, so a
      // lesson id stamped at the first save is kept.
      if (id && (await updateItem(id, { title, content: r.json }))) {
        showToast(t('boardUpdated'));
      } else {
        const created = await saveItem({
          type: 'board',
          title,
          subject: scope.subject,
          grade: scope.grade,
          topic: params.topic ?? '',
          language: lang === 'ar' ? 'ar' : 'en',
          content: r.json,
          formState: { boardVersion: version },
        });
        id = created.id;
        showToast(t('boardSaved'));
      }
      // `r.json` is the snapshot that was written: ink added while the request
      // was in flight leaves the board dirty, as it should.
      setSaved({ id, title, json: r.json });
      trackWhiteboardSaved({
        pages: docRef.current.pages.length,
        first,
        withSolution: docHasSolution(docRef.current),
        withText: docHasText(docRef.current),
      });
    } catch {
      // `saveItem`'s device-storage fallback can throw (quota); nothing was kept.
      showToast(t('boardSaveFailed'));
    } finally {
      saving.current = false;
      setSaveBusy(false);
    }
  }, [lang, params.topic, scope, showToast, t]);

  const onSave = useCallback(() => {
    if (saving.current || loading) return;
    const current = savedRef.current;
    if (current) void persist(current.title);
    else setAskTitle(true);
  }, [loading, persist]);

  // The link shows the SAVED board, so an unsaved or edited one is saved first: asking
  // for the title when there is none yet, and otherwise telling the teacher why nothing opened.
  const onShare = useCallback(async () => {
    if (loading || saving.current) return;
    const current = savedRef.current;
    if (!current) {
      showToast(t('boardShareSaveFirst'));
      setAskTitle(true);
      return;
    }
    if (isBoardDirty(docRef.current, current.json)) {
      showToast(t('boardShareSaveFirst'));
      return;
    }
    const key = await shareMaterialLink(current.id, current.title, lang === 'ar');
    if (key) showToast(t(key));
  }, [lang, loading, showToast, t]);

  // The page on screen as a PNG, from the in-memory document like the PDF, so it needs no save first.
  const onShareImage = useCallback(async () => {
    if (exporting.current || loading) return;
    const svg = buildBoardPageSVG(boardFileOf(docRef.current), docRef.current.current, lang === 'ar', {
      ai: t('solveAiLabel'),
      verified: t('solveVerifiedLabel'),
      unchecked: t('solveUncheckedLabel'),
      understoodAs: t('solveUnderstoodAs'),
    });
    if (!svg) {
      showToast(t('boardExportFailed'));
      return;
    }
    exporting.current = true;
    try {
      const how = await shareSvgAsImage(svg, exportFilename(savedRef.current?.title ?? defaultTitle(), '', 'whiteboard'));
      if (how === 'saved') showToast(t('boardImageSaved'));
    } catch {
      showToast(t('boardExportFailed'));
    } finally {
      exporting.current = false;
    }
  }, [defaultTitle, lang, loading, showToast, t]);

  // From the in-memory document, so a board can be exported before it is saved.
  // `buildBoardHTML` validates what it is given, so a bug in `boardFileOf`
  // cannot put anything unchecked into the markup.
  const onExport = useCallback(async () => {
    if (exporting.current || loading) return;
    const title = savedRef.current?.title ?? defaultTitle();
    const html = buildBoardHTML(boardFileOf(docRef.current), title, lang === 'ar', {
      ai: t('solveAiLabel'),
      verified: t('solveVerifiedLabel'),
      unchecked: t('solveUncheckedLabel'),
      understoodAs: t('solveUnderstoodAs'),
    });
    if (!html) {
      showToast(t('boardExportFailed'));
      return;
    }
    exporting.current = true;
    setExportBusy(true);
    try {
      await exportAsPDF(html, exportFilename(title, '', 'whiteboard'));
      trackWhiteboardExported(docRef.current.pages.length);
    } catch {
      showToast(t('boardExportFailed'));
    } finally {
      exporting.current = false;
      setExportBusy(false);
    }
  }, [defaultTitle, lang, loading, showToast, t]);

  // ---- typed text: the layer reports a tap, this decides what it means, the dialog collects the words.
  const onTapEmpty = useCallback((x: number, y: number) => {
    if (loading || askTextRef.current) return;
    if (currentPage(docRef.current).board.texts.length >= MAX_TEXTS_PER_PAGE) {
      showToast(t('boardTextFull'));
      return;
    }
    setTextDraft({ seq: ++textSeq.current, index: null, x, y, initial: '', color, size: textSizeFor(width) });
  }, [loading, showToast, t, color, width]);

  const onTapText = useCallback((index: number) => {
    if (askTextRef.current) return;
    const item = currentPage(docRef.current).board.texts[index];
    if (item) setTextDraft({ seq: ++textSeq.current, index, x: item.x, y: item.y, initial: item.text, color: item.color, size: item.size });
  }, []);

  const onEraseText = useCallback((index: number) => {
    setDoc(d => updateCurrent(d, p => ({ ...p, board: removeText(p.board, index) })));
  }, []);

  const onMoveText = useCallback((index: number, x: number, y: number) => {
    setDoc(d => updateCurrent(d, p => ({ ...p, board: moveText(p.board, index, x, y) })));
  }, []);

  const onSubmitText = useCallback((r: TextDialogResult) => {
    const draft = textDraft;
    setTextDraft(null);
    if (!draft) return;
    if (draft.index === null) {
      const item = makeText(draft.x, draft.y, r.text, r.color, r.size);
      if (!item) return;
      setDoc(d => updateCurrent(d, p => ({ ...p, board: addText(p.board, item) })));
      trackWhiteboardText({ size: (['small', 'medium', 'large'] as const)[Math.max(0, TEXT_SIZES.indexOf(item.size as (typeof TEXT_SIZES)[number]))]!, rtl: item.rtl });
    } else {
      const index = draft.index;
      setDoc(d => updateCurrent(d, p => ({ ...p, board: updateText(p.board, index, r) })));
    }
  }, [textDraft]);

  const onRemoveText = useCallback(() => {
    const draft = textDraft;
    setTextDraft(null);
    if (draft?.index != null) onEraseText(draft.index);
  }, [textDraft, onEraseText]);

  // The picked strokes' colours (an index from a page that has since changed is skipped).
  const pickedColors = [
    ...picked.strokes.flatMap(i => (page.board.strokes[i] ? [page.board.strokes[i]!.color] : [])),
    ...picked.texts.flatMap(i => (page.board.texts[i] ? [page.board.texts[i]!.color] : [])),
  ];

  const pageLabel = `${localizeDigits(String(doc.current + 1), lang)} / ${localizeDigits(String(doc.pages.length), lang)}`;

  return (
    <View style={styles.container} onLayout={e => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <View style={[styles.stage, { left: stage.offsetX, top: stage.offsetY, width: stage.width, height: stage.height }]}>
        <BoardBackground kind={page.background} lang={lang} scale={stage.scale} />
        {page.solution && (
          <SolutionBlock
            solution={page.solution}
            shown={shownOf(page.solution)}
            scale={stage.scale}
            isRTL={isRTL}
            labels={{ ai: t('solveAiLabel'), verified: t('solveVerifiedLabel'), unchecked: t('solveUncheckedLabel'), understoodAs: t('solveUnderstoodAs') }}
          />
        )}
        {/* Keyed by the current page index: prev / next / add, and deleting the
            LAST page (which moves `current` back), remount the canvas, so an
            in-flight draft and the measured canvas width reset. Deleting a
            middle page keeps `current` unchanged, so no remount — the canvas
            just receives the next page's strokes. */}
        <PenCanvas
          ref={penRef}
          onSelect={setPicked}
          instruments={instruments}
          onInstruments={setInstruments}
          digits={n => (lang === 'ar' ? toArabicDigits(String(n)) : String(n))}
          texts={page.board.texts}
          onTextPreview={setTextPreview}
          onChangeInk={(nextStrokes, nextTexts) => setDoc(d => updateCurrent(d, p => ({ ...p, board: commitInk(p.board, nextStrokes, nextTexts) })))}
          key={doc.current}
          strokes={page.board.strokes}
          color={color}
          width={width}
          strokeScale={stage.scale > 0 ? stage.scale : 1}
          erase={tool === 'erase'}
          shape={tool === 'shape' ? shapeKind : null}
          select={tool === 'select'}
          active={!loading && tool !== 'text'}
          onChange={next => {
            if (firstInk(drawnReported.current, next.length > 0)) {
              drawnReported.current = true;
              trackWhiteboardDrawn(source);
            }
            setDoc(d => updateCurrent(d, p => ({ ...p, board: commitStrokes(p.board, next) })));
          }}
        />
        <TextLayer
          texts={textPreview ?? page.board.texts}
          scale={stage.scale}
          mode={loading ? 'none' : tool === 'text' ? 'text' : tool === 'erase' ? 'erase' : 'none'}
          onTapEmpty={onTapEmpty}
          onTapText={onTapText}
          onMoveText={onMoveText}
          onEraseText={onEraseText}
          labels={{ edit: t('boardTextEditTitle'), erase: t('boardTextRemove') }}
        />
        {loading && (
          <View pointerEvents="none" style={styles.loading}>
            <ActivityIndicator color={DECK_ACCENT} />
          </View>
        )}
      </View>
      {tool === 'select' && pickedColors.length > 0 ? (
        <SelectionBar
          isRTL={isRTL}
          top={insets.top + 64}
          count={picked.strokes.length + picked.texts.length}
          color={pickedColors.every(c => c === pickedColors[0]) ? pickedColors[0]! : null}
          onColor={c => penRef.current?.recolor(c)}
          onDuplicate={() => penRef.current?.duplicate()}
          onRemove={() => penRef.current?.remove()}
          onAlign={m => penRef.current?.align(m)}
          onDistribute={a => penRef.current?.distribute(a)}
          labels={{
            duplicate: t('boardSelDuplicate'),
            remove: t('boardSelRemove'),
            colors: BOARD_PEN_LABEL_KEYS.map(k => t(k)),
            align: {
              left: t('boardSelAlignLeft'),
              centerX: t('boardSelAlignCenterX'),
              right: t('boardSelAlignRight'),
              top: t('boardSelAlignTop'),
              middle: t('boardSelAlignMiddle'),
              bottom: t('boardSelAlignBottom'),
            },
            distributeH: t('boardSelDistributeH'),
            distributeV: t('boardSelDistributeV'),
          }}
        />
      ) : null}
      <BoardToolbar
        isRTL={isRTL}
        topInset={insets.top}
        bottomInset={insets.bottom}
        color={color}
        onColor={setColor}
        width={width}
        onWidth={setWidth}
        tool={tool}
        onTool={setTool}
        shapeKind={shapeKind}
        onShapeKind={setShapeKind}
        rulerOn={!!instruments.ruler}
        onRuler={() => setInstruments(i => ({ ...i, ruler: i.ruler ? null : defaultRuler() }))}
        protractorOn={!!instruments.protractor}
        onProtractor={() => setInstruments(i => ({ ...i, protractor: i.protractor ? null : defaultProtractor() }))}
        canUndo={canUndo(page.board)}
        onUndo={() => setDoc(d => updateCurrent(d, p => ({ ...p, board: undoBoard(p.board) })))}
        canRedo={canRedo(page.board)}
        onRedo={() => setDoc(d => updateCurrent(d, p => ({ ...p, board: redoBoard(p.board) })))}
        hasInk={hasInk(page.board)}
        onClear={onClear}
        background={page.background}
        onBackground={(b: BoardBackgroundKind) => setDoc(d => updateCurrent(d, p => (p.background === b ? p : { ...p, background: b })))}
        onClose={leave}
        pageLabel={pageLabel}
        canPrevPage={doc.current > 0}
        canNextPage={doc.current < doc.pages.length - 1}
        canAddPage={doc.pages.length < MAX_PAGES}
        canDeletePage={doc.pages.length > 1}
        onPrevPage={() => setDoc(d => goToPage(d, d.current - 1))}
        onNextPage={() => setDoc(d => goToPage(d, d.current + 1))}
        onAddPage={() => setDoc(d => addPage(d))}
        onDeletePage={onDeletePage}
        canDuplicatePage={doc.pages.length < MAX_PAGES}
        onDuplicatePage={() => setDoc(d => duplicatePage(d))}
        canMovePageEarlier={doc.current > 0}
        canMovePageLater={doc.current < doc.pages.length - 1}
        onMovePage={by => setDoc(d => movePage(d, by))}
        onSave={onSave}
        canSave={!loading && dirty}
        saveDirty={dirty}
        saveBusy={saveBusy}
        onExport={onExport}
        onShare={onShare}
        onShareImage={Platform.OS === 'web' ? onShareImage : undefined}
        canExport={!loading && (docHasInk(doc) || docHasSolution(doc))}
        exportBusy={exportBusy}
        onSolve={() => void onOpenSolve()}
        onGraph={() => { setGraphError(null); setAskGraph(true); }}
        canSolve={!loading && !solveBusy}
        solution={page.solution ? {
          shown: shownOf(page.solution),
          total: page.solution.steps.length,
          counter: `${localizeDigits(String(shownOf(page.solution)), lang)}/${localizeDigits(String(page.solution.steps.length), lang)}`,
          onNext: onNextStep,
          onHideAll,
          onDelete: () => void onDeleteSolution(),
        } : null}
        labels={{
          close: t('close'),
          pen: t('penTool'),
          eraser: t('boardEraser'),
          text: t('boardTextTool'),
          shapes: t('boardShapesTool'),
          select: t('boardSelectTool'),
          ruler: t('boardRulerTool'),
          protractor: t('boardProtractorTool'),
          graph: t('boardGraphTool'),
          shapeKinds: { line: t('boardShapeLine'), arrow: t('boardShapeArrow'), rect: t('boardShapeRect'), ellipse: t('boardShapeEllipse'), compass: t('boardShapeCompass') },
          undo: t('penUndo'),
          redo: t('penRedo'),
          clear: t('penClear'),
          colors: BOARD_PEN_LABEL_KEYS.map(k => t(k)),
          widths: [t('boardWidthThin'), t('boardWidthMedium'), t('boardWidthThick')],
          textSizes: [t('boardTextSmall'), t('boardTextMedium'), t('boardTextLarge')],
          backgrounds: { blank: t('boardBgBlank'), grid: t('boardBgGrid'), axes: t('boardBgAxes') },
          prevPage: t('boardPrevPage'),
          nextPage: t('boardNextPage'),
          addPage: t('boardAddPage'),
          deletePage: t('boardDeletePage'),
          duplicatePage: t('boardDuplicatePage'),
          movePageEarlier: t('boardMovePageEarlier'),
          movePageLater: t('boardMovePageLater'),
          save: t('boardSave'),
          exportPdf: t('boardExportPdf'),
          shareLink: t('boardShareLink'),
          shareImage: t('boardShareImage'),
          solve: t('boardSolve'),
          solveNext: t('solveNextStep'),
          solveHideAll: t('solveHideAll'),
          solveDelete: t('solveDelete'),
        }}
      />
      <TextDialog
        key={textDraft?.seq ?? 0}
        visible={textDraft !== null}
        isRTL={isRTL}
        editing={textDraft?.index != null}
        initialText={textDraft?.initial ?? ''}
        initialColor={textDraft?.color ?? color}
        initialSize={textDraft?.size ?? textSizeFor(width)}
        labels={{
          addTitle: t('boardTextAddTitle'), editTitle: t('boardTextEditTitle'), fieldLabel: t('boardTextField'),
          placeholder: t('boardTextPlaceholder'), add: t('boardTextAdd'), save: t('save'), remove: t('boardTextRemove'),
          cancel: t('cancel'), tooManyLines: t('boardTextTooManyLines'),
          colors: BOARD_PEN_LABEL_KEYS.map(k => t(k)),
          sizes: [t('boardTextSmall'), t('boardTextMedium'), t('boardTextLarge')],
        }}
        onSubmit={onSubmitText}
        onRemove={onRemoveText}
        onCancel={() => setTextDraft(null)}
      />
      <BoardSaveDialog
        visible={askTitle}
        initialTitle={defaultTitle()}
        isRTL={isRTL}
        labels={{ title: t('boardSaveTitle'), nameLabel: t('boardSaveNameLabel'), save: t('boardSaveConfirm'), cancel: t('cancel') }}
        onSubmit={title => { setAskTitle(false); void persist(title); }}
        onCancel={() => setAskTitle(false)}
      />
      <SolveDialog
        visible={askSolve}
        isRTL={isRTL}
        busy={solveBusy}
        error={solveError}
        labels={{
          title: t('solveTitle'), fieldLabel: t('solveFieldLabel'), placeholder: t('solvePlaceholder'),
          submit: t('solveSubmit'), working: t('solveWorking'), cancel: t('cancel'), hint: t('solveHint'),
        }}
        onSubmit={problem => void onSolve(problem)}
        onCancel={onCancelSolve}
      />
      <GraphDialog
        visible={askGraph}
        isRTL={isRTL}
        error={graphError}
        labels={{
          title: t('boardGraphTitle'), fieldLabel: t('boardGraphField'), placeholder: t('boardGraphPlaceholder'),
          submit: t('boardGraphSubmit'), cancel: t('cancel'), hint: t('boardGraphHint'), mark: t('boardGraphMark'),
        }}
        onSubmit={onGraph}
        onCancel={() => { setAskGraph(false); setGraphError(null); }}
      />
      <Toast visible={toast.visible} message={toast.msg} onHide={() => setToast(s => ({ ...s, visible: false }))} />
    </View>
  );
}

/** The message for a curve that could not be drawn: the grapher's own wording where it has one. */
function graphErrorKey(reason: BoardGraphFailure): TranslationKey {
  if (reason === 'implicit-unsupported') return 'mathGraphUnsupported';
  if (reason === 'bad-vertical') return 'mathGraphBadVertical';
  if (reason === 'nothing-visible') return 'boardGraphNothing';
  return MATH_ERROR_KEY[reason];
}

const styles = StyleSheet.create({
  // The letterbox around the page is the deck's cream; the page itself is white.
  container: { flex: 1, backgroundColor: DECK_BG },
  stage: { position: 'absolute', backgroundColor: DECK_CARD_BG, overflow: 'hidden' },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
