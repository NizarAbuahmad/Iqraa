import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  DECK_DISPLAY_TYPE as D, DEFAULT_DECK_THEME, diagramTint, resolveDeckTheme, slideTypeAccent, TIMER_AMBER, TIMER_GREEN, type DeckTheme,
} from '@/services/deckTheme';
import {
  ALWAYS, arrowHead, DIAGRAM_FONT, DIAGRAM_H, DIAGRAM_W, diagramGeometry, isDiagram, type DiagramLayout, type DiagramShape,
} from '@/services/diagramGeometry';
import { NATIVE_DRIVER } from '@/constants/animation';
import { useLanguage } from '@/context/LanguageContext';
import { ActivitySlide, ClassroomActivity } from '@/services/ai/AIService';
import { getPendingClassroomActivity, clearClassroomActivity } from '@/services/classroomStore';
import {
  calcTimerPct, canFullscreen, describeKeyTarget, isFullscreen, keyboardAction, onFullscreenChange,
  canTogglePause, slideIsRTL, tickTimer, timerColor, timerSecondsForSlide, timerShouldTick, toggleFullscreen,
} from '@/services/presentationUtils';
import { openExternal } from '@/services/externalLinks';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { DECK_ICON_SHAPES, iconForGlyph, isSectionIconName, type DeckIconName } from '@/services/deckIcons';
import { chartGeometry, plotGeometry, seriesColor, visualForSlide } from '@/services/deckVisuals';
// Shared with both exports so the projected slide and the exported one cannot
// disagree about what a bullet, an equation or a section glyph is.
import { answerLines, isBulletLine, looksLikeEquation, splitEmoji, stripBullet, workingSteps } from '@/services/deckText';
import { asPhotoHero, resolveSlideLayout } from '@/services/slideLayout';
import { openGeogebraWithCommands } from '@/services/geogebra';
import { youtubeEmbedUrl } from '@/services/classMedia';
import {
  createGame, hasGameScores, podium, resetScores, setAwards, toggleAward, toggleNobody, type GameState,
} from '@/services/classGame';
import { AwardRow, PodiumView, ScoreStrip, ScoreboardView } from '@/components/classroom/GameBoard';
import { trackEvent } from '@/services/analytics';
import { firstInk, trackClassPenUsed } from '@/services/classUsage';
import { buildGameDeckFromSlides, canPlayAsGame } from '@/services/classDeck';
import { createLiveGame } from '@/services/liveGameApi';
import { LIVE_DEFAULT_SECONDS, LIVE_MIN_QUESTIONS, deckLang, liveQuestionsFromDeck } from '@/services/liveGame';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { toArabicDigits } from '@/services/labFormat';
import { playGameCue, type GameCue } from '@/services/gameSounds';
import { MathText } from '@/components/classroom/MathText';
import { VerifiedBadge } from '@/components/classroom/VerifiedBadge';
import { FigureView } from '@/components/ui/FigureView';
import { resolveFigure } from '@workspace/figure';
import { ImageViewerModal } from '@/components/ui/ImageViewer';
import { PEN_COLORS, PenCanvas, PenPalette, type Stroke } from '@/components/classroom/PenLayer';
import { bindOperators, hasRenderableMath, isolateForeignRuns } from '@/services/mathRender';
import { creditSegments, type PhotoCredit } from '@/services/photoCredit';
import { splitFigureCaption } from '@/services/figureCaption';
import { pacedBeats, pacedNext, revealThreshold } from '@/services/pacedReveal';
import { hasOwnRevealBlock } from '@/services/slideAnswer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { goBack } from '@/services/navigation';
import { confirm } from '@/services/confirm';


/** The deck's theme, for every slide component below the screen. */
const ThemeContext = createContext<DeckTheme>(DEFAULT_DECK_THEME);

/**
 * «One point at a time» (`services/pacedReveal.ts`): a `Reveal` whose index is
 * below `threshold` is shown. The default shows everything, as before.
 */
const PaceContext = createContext<{ threshold: number; paced: boolean }>({ threshold: Infinity, paced: false });
/** The teacher's choice, kept on the device. */
const PACED_REVEAL_KEY = '@iqra_paced_reveal_v1';

/** Open a media URL outside the app (native fallback — no WebView dep). */
async function openExternalMedia(url: string): Promise<void> {
  if (!url) return;
  // `externalLinks.ts` exists because this dance had already been written
  // twice and drifted; its header records that "a third copy was about to
  // land, so it moved here instead". This was the fourth. What stays local is
  // the swallow: mid-presentation there is nothing useful to say, and an
  // unhandled rejection would surface over the projected slide.
  try {
    await openExternal(url);
  } catch {
    // ignore — nothing to project
  }
}

// The deck palette and slideTypeAccent live in services/deckTheme.ts — the PDF
// and the PPTX import the same values, so the three renderings cannot drift.

// Projector fullscreen (web only — a native app is already fullscreen) now
// lives in services/presentationUtils.ts.

// ─── Visual block (plot / chart) ──────────────────────────────────────────────
// Draws the same spec the PDF and PPTX draw, via react-native-svg, so the three
// surfaces cannot drift into showing different pictures of the same data.
function VisualView({ slide, rtl = true }: { slide: ActivitySlide; rtl?: boolean }) {
  const T = useContext(ThemeContext);
  const { styles } = sheetsFor(T);
  const visual = visualForSlide(slide);
  if (!visual) return null;

  // A built-in drawing (number line, counters, hundred chart, fact triangle): drawn on its own card by the
  // component every other screen uses. `visualForSlide` has already gated it for this slide's role.
  if (visual.kind === 'figure') {
    return (
      <View style={styles.visualWrap}>
        <FigureView figure={visual.figure} lang={rtl ? 'ar' : 'en'} />
      </View>
    );
  }

  const W = 640;
  const H = 320;

  if (visual.kind === 'chart') {
    // The same geometry the PDF draws. This used to be a private bar loop that
    // ignored `chartType` and drew no labels, so a pie projected as unlabeled
    // bars — a different picture from the one in the exported file.
    const g = chartGeometry(visual, W, H);
    if (!g) return null;
    return (
      <View style={styles.visualWrap}>
        <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}>
          {g.kind === 'pie' ? (
            <>
              {g.slices.map((s, i) => <Path key={i} d={s.d} fill={s.fill} opacity={0.9} />)}
              {g.legend.map((l, i) => (
                <G key={i}>
                  <Rect x={l.x} y={l.y - 13} width={15} height={15} rx={3} fill={l.fill} />
                  <SvgText x={l.x + 22} y={l.y} fontSize={17} fill="#374151">{l.label}</SvgText>
                </G>
              ))}
            </>
          ) : (
            g.bars.map((b, i) => (
              <G key={i}>
                <Rect x={b.x} y={b.y} width={b.w} height={b.h} rx={3} fill={b.fill} />
                <SvgText x={b.labelX} y={b.labelY} fontSize={15} textAnchor="middle" fill="#4B5563">{b.label}</SvgText>
                <SvgText x={b.labelX} y={b.valueY} fontSize={15} fontWeight="bold" textAnchor="middle" fill="#374151">{b.value}</SvgText>
              </G>
            ))
          )}
        </Svg>
      </View>
    );
  }

  const g = plotGeometry(visual, W, H);
  if (!g) return null;
  return (
    <View style={styles.visualWrap}>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}>
        {g.axisX !== null && <Line x1={0} y1={g.axisX} x2={W} y2={g.axisX} stroke="#6B7280" strokeWidth={1} />}
        {g.axisY !== null && <Line x1={g.axisY} y1={0} x2={g.axisY} y2={H} stroke="#6B7280" strokeWidth={1} />}
        {g.series.map((sr, i) => (
          <Polyline
            key={i}
            points={sr.points.map(pt => `${pt.x},${pt.y}`).join(' ')}
            fill="none"
            stroke={seriesColor(i)}
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {/* Which curve is which, when there is more than one — as the PDF does. */}
        {g.series.length > 1 && g.series.map((sr, i) => (
          <SvgText key={`l${i}`} x={12} y={18 + i * 16} fontSize={12} fill={seriesColor(i)}>{sr.label}</SvgText>
        ))}
      </Svg>
    </View>
  );
}

// ─── Graph slide ──────────────────────────────────────────────────────────────
// The curve is drawn from the slide's own commands as react-native-svg — the
// same picture the PDF and PPTX exports draw, so all three surfaces agree.
//
// It used to be a GeoGebra iframe on web. Framing their calculator inside a
// product is not something their licence grants: non-commercial use is limited
// to "personal or individual classroom teaching", and the licence is personal
// to the holder ("must not ... permit any third party to benefit from it").
// Reviewed 2026-09-10 — see STATUS.md.
//
// The button stays, and on web too. Opening geogebra.org in a browser is an
// ordinary visit to a free site by a teacher, and it is the only thing on offer
// when `visualForSlide` refuses a command it cannot plot honestly —
// `Circle(...)`, a trig function — where VisualView renders nothing at all.
function GraphView({ slide, isRTL, t }: { slide: ActivitySlide; isRTL: boolean; t: (k: any, arg?: any) => string }) {
  const T = useContext(ThemeContext);
  const { mediaStyles } = sheetsFor(T);
  const commands = slide.graphCommands ?? [];

  return (
    <View style={mediaStyles.wrap}>
      {commands.length > 0 ? (
        <View style={mediaStyles.cmdRow}>
          {commands.map((c, i) => (
            <View key={i} style={mediaStyles.cmdPill}>
              <Text style={[mediaStyles.cmdText, { fontFamily: 'ReadexPro_700Bold' }]}>{c}</Text>
            </View>
          ))}
        </View>
      ) : (
        // A blank calculator with no explanation reads as a bug mid-lesson.
        <Text
          style={[
            mediaStyles.emptyHint,
            { fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' },
          ]}
        >
          {t('graphEmptyHint')}
        </Text>
      )}

      <VisualView slide={slide} />

      <Pressable
        onPress={() => { void openGeogebraWithCommands(commands); }}
        style={[mediaStyles.openBtn, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
      >
        <Ionicons name="stats-chart" size={20} color="#fff" />
        <Text style={[mediaStyles.openBtnText, { fontFamily: 'ReadexPro_700Bold' }]}>
          {t('openGraph')}
        </Text>
      </Pressable>
    </View>
  );
}

// ─── Media slide (image / YouTube / audio / document) ─────────────────────────
function MediaView({
  slide, isRTL, t, zoomed, setZoomed,
}: {
  slide: ActivitySlide;
  isRTL: boolean;
  t: (k: any, arg?: any) => string;
  /**
   * Owned by the screen, not here. The screen's Escape handler has to know a
   * figure is zoomed: while this lived in local state, Esc closed the zoom
   * (the Modal's own handling) and the same key press then left the deck.
   */
  zoomed: boolean;
  setZoomed: (zoomed: boolean) => void;
}) {
  const T = useContext(ThemeContext);
  const { mediaStyles } = sheetsFor(T);
  const url = slide.mediaUrl ?? '';
  const embed = slide.mediaKind === 'video' ? youtubeEmbedUrl(url) : null;

  return (
    <View style={mediaStyles.wrap}>
      {slide.mediaKind === 'image' ? (
        // Tap to enlarge. A book figure is a diagram with point labels on it,
        // and at slide size «J» or «٣٦٠°» is a few pixels — legible from a
        // laptop, not from the back of a classroom.
        <Pressable
          onPress={() => setZoomed(true)}
          accessibilityRole="button"
          accessibilityLabel={t('enlargeImage')}
        >
          <Image
            source={{ uri: url }}
            style={mediaStyles.image}
            resizeMode="contain"
            accessibilityLabel={slide.mediaCaption || ''}
          />
          <View style={mediaStyles.zoomHint} pointerEvents="none">
            <Ionicons name="expand" size={20} color="#fff" />
          </View>
        </Pressable>
      ) : Platform.OS === 'web' && embed ? (
        <View style={mediaStyles.frame}>
          {React.createElement('iframe', {
            src: embed,
            style: { width: '100%', height: '100%', border: '0', borderRadius: 14 },
            allow: 'accelerometer; clipboard-write; encrypted-media; picture-in-picture; fullscreen',
            allowFullScreen: true,
            title: slide.mediaCaption || 'video',
          })}
        </View>
      ) : slide.mediaKind === 'audio' && Platform.OS === 'web' ? (
        // A native `<audio>` control — unlike the YouTube embed above, there is
        // no player component to fall back to, and browsers already render a
        // usable one for free.
        <View style={mediaStyles.audioFrame}>
          <Ionicons name="musical-notes" size={32} color={T.accent} />
          {React.createElement('audio', {
            src: url,
            controls: true,
            style: { width: '100%' },
          })}
        </View>
      ) : (
        // Also where 'document' lands — no in-app viewer exists for a PDF,
        // native or web, so it gets the same "open externally" treatment as
        // video/audio on native. The icon and label are the one thing that
        // change: a "play" glyph on a document read as a broken player.
        <Pressable
          onPress={() => { void openExternalMedia(url); }}
          style={[mediaStyles.openBtn, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
        >
          <Ionicons name={slide.mediaKind === 'document' ? 'document-text' : 'play-circle'} size={20} color="#fff" />
          <Text style={[mediaStyles.openBtnText, { fontFamily: 'ReadexPro_700Bold' }]}>
            {slide.mediaKind === 'document' ? t('openDocument') : t('openMedia')}
          </Text>
        </Pressable>
      )}

      {/* Full-screen viewer (close + download), shared with the rest of the app.
          The slide stays faintly visible behind it, so it reads as a zoom of
          this figure and not a navigation away from the deck. */}
      <ImageViewerModal
        url={zoomed ? url : null}
        onClose={() => setZoomed(false)}
        caption={slide.mediaCaption ? isolateForeignRuns(slide.mediaCaption) : undefined}
        whiteGround
      />
    </View>
  );
}

// ─── Hero slide (title background + section dividers) ────────────────────────
// Full-bleed instead of the generic badge+content layout SlideView gives every
// other slide type — a pacing break for dividers, a real opener for the title.
// Falls back to a flat accent panel (no Image/gradient) when there's no photo
// to show, e.g. Unsplash unconfigured — never a blank or broken slide.
/**
 * A photo caption. When it is an Unsplash credit, the photographer and
 * "Unsplash" are tappable links to their Unsplash pages (the API guidelines ask
 * for both); otherwise it is the plain text it always was.
 */
function CreditCaption({ caption, credit, style }: { caption: string; credit?: PhotoCredit; style: React.ComponentProps<typeof Text>['style'] }) {
  const segs = creditSegments(caption, credit);
  if (!segs) return <Text style={style}>{isolateForeignRuns(caption)}</Text>;
  return (
    <Text style={style}>
      {segs.map((s, i) => (s.url
        ? (
          <Text
            key={i}
            accessibilityRole="link"
            style={{ textDecorationLine: 'underline' }}
            onPress={() => { void Linking.openURL(s.url!); }}
          >
            {isolateForeignRuns(s.text)}
          </Text>
        )
        : isolateForeignRuns(s.text)))}
    </Text>
  );
}

function HeroSlideView({ slide, accent }: { slide: ActivitySlide; accent: string }) {
  const T = useContext(ThemeContext);
  const { heroStyles } = sheetsFor(T);
  const hasPhoto = !!slide.mediaUrl;
  const body = (
    <View style={heroStyles.textWrap}>
      {isSectionIconName(slide.icon) && (
        <View style={{ marginBottom: 14, opacity: 0.92 }}>
          <DeckIcon name={slide.icon} color="#FFFFFF" size={56} />
        </View>
      )}
      <Text style={[heroStyles.title, { fontFamily: 'ReadexPro_700Bold' }]}>
        {isolateForeignRuns(slide.title)}
      </Text>
      {!!slide.content && (
        <Text style={[heroStyles.subtitle, { fontFamily: 'Almarai_400Regular' }]}>
          {isolateForeignRuns(slide.content)}
        </Text>
      )}
    </View>
  );

  if (!hasPhoto) {
    return <View style={[heroStyles.wrap, { backgroundColor: accent }]}>{body}</View>;
  }

  return (
    <View style={heroStyles.wrap}>
      <Image source={{ uri: slide.mediaUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <LinearGradient
        colors={['rgba(13,13,20,0.35)', 'rgba(13,13,20,0.92)']}
        style={StyleSheet.absoluteFill}
      />
      {body}
      {/* The credit is a licence condition, not decoration. Unsplash requires
          photographer attribution, CC-BY requires it by name, and VOA asks for
          it — and this slide type carried `mediaCaption` for months without
          ever drawing it, so every hero photo shipped uncredited. Media slides
          already render theirs; this is the same line, sized not to compete
          with the title. */}
      {!!slide.mediaCaption && (
        <CreditCaption
          caption={slide.mediaCaption}
          credit={slide.mediaCredit}
          style={[heroStyles.credit, { fontFamily: 'Almarai_400Regular' }]}
        />
      )}
    </View>
  );
}

// ─── Teacher Panel ────────────────────────────────────────────────────────────
function TeacherPanel({
  slide, isRTL, t, onClose,
}: {
  slide: ActivitySlide;
  isRTL: boolean;
  t: (k: any, arg?: any) => string;
  onClose: () => void;
}) {
  const T = useContext(ThemeContext);
  const { panelStyles } = sheetsFor(T);
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(600)).current;

  useEffect(() => {
    Animated.spring(translateY, { toValue: 0, useNativeDriver: NATIVE_DRIVER, damping: 22, stiffness: 200 }).start();
  }, []);

  const close = () => {
    Animated.timing(translateY, { toValue: 600, duration: 220, useNativeDriver: NATIVE_DRIVER }).start(onClose);
  };

  const teacher = slide.teacher;
  if (!teacher) return null;

  const Section = ({ label, content }: { label: string; content: string }) => (
    <View style={panelStyles.section}>
      <Text style={[panelStyles.sectionLabel, { textAlign: isRTL ? 'right' : 'left' }]}>{label}</Text>
      <Text
        style={[
          panelStyles.sectionText,
          { textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' },
        ]}
      >
        {isolateForeignRuns(content)}
      </Text>
    </View>
  );

  return (
    <Animated.View style={[panelStyles.overlay, { transform: [{ translateY }] }]}>
      <View style={[panelStyles.panel, { paddingBottom: insets.bottom + 16 }]}>
        {/* Handle */}
        <View style={panelStyles.handle} />
        {/* Header */}
        <View style={[panelStyles.header, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="school-outline" size={20} color={T.accent} />
          <Text style={[panelStyles.headerText, { fontFamily: 'ReadexPro_700Bold' }]}>{t('teacherPanelTitle')}</Text>
          <Pressable onPress={close} style={panelStyles.closeBtn} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('close')}>
            <Ionicons name="close" size={20} color={T.muted} />
          </Pressable>
        </View>
        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Typed as required, but the prompt's cover and hook blocks carry
              only tips — an unconditional section printed a label over nothing. */}
          {teacher.expectedAnswer ? <Section label={t('expectedAnswerLabel')} content={teacher.expectedAnswer} /> : null}
          {teacher.commonMisconceptions ? <Section label={t('misconceptionsLabel')} content={teacher.commonMisconceptions} /> : null}
          {teacher.teachingTips ? <Section label={t('teachingTipsLabel2')} content={teacher.teachingTips} /> : null}
          {teacher.suggestedQuestions?.length ? (
            <View style={panelStyles.section}>
              <Text style={[panelStyles.sectionLabel, { textAlign: isRTL ? 'right' : 'left' }]}>{t('suggestedQuestionsLabel')}</Text>
              {teacher.suggestedQuestions.map((q, i) => (
                <Text
                  key={i}
                  style={[
                    panelStyles.bulletQ,
                    { textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' },
                  ]}
                >
                  {'• '}
                  {isolateForeignRuns(q)}
                </Text>
              ))}
            </View>
          ) : null}
          {teacher.differentiationTips ? <Section label={t('differentiationLabel')} content={teacher.differentiationTips} /> : null}
        </ScrollView>
      </View>
    </Animated.View>
  );
}

// ─── Question Slide (whole-class ABCD response) ──────────────────────────────
function QuestionOptions({
  slide, isRTL, t, revealed, onToggleReveal,
}: {
  slide: ActivitySlide;
  /** The slide's own direction (`slideIsRTL`), not the app's. */
  isRTL: boolean;
  t: (k: any, arg?: any) => string;
  revealed: boolean;
  onToggleReveal: () => void;
}) {
  const T = useContext(ThemeContext);
  const { qStyles } = sheetsFor(T);
  const options = slide.options ?? [];
  if (options.length === 0) return null;
  // `isRTL` is the slide's direction: an English-subject check's own options
  // can be English regardless of the app's UI language, and calling out "ج"
  // over an English option nobody printed أبجد cards for is not the letter a
  // student reading it in English would say.
  // Response letters — students raise a hand and call out the letter
  // (أ = 1, ب = 2, …). No printed cards — the app never had a way to make them.
  const letters = isRTL ? ['أ', 'ب', 'ج', 'د', 'هـ'] : ['A', 'B', 'C', 'D', 'E'];

  // Two answers under a drawing stack past the bottom of a 720p projector, so they share a row.
  const sideBySide = options.length === 2 && !!visualForSlide(slide);

  return (
    <View style={qStyles.wrap}>
      {/* Routine reminder — projected so students see the rule, not just hear it */}
      <View style={[qStyles.respondBanner, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Ionicons name="hand-left-outline" size={16} color="#1D4ED8" />
        <Text style={[qStyles.respondText, { fontFamily: 'ReadexPro_600SemiBold' }]}>
          {t('allStudentsAnswer')}
        </Text>
      </View>

      <View style={[qStyles.grid, sideBySide && { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {options.map((opt, i) => {
          const isCorrect = revealed && i === slide.correctIndex;
          const isDimmed = revealed && i !== slide.correctIndex;
          return (
            <View
              key={i}
              style={[
                qStyles.option,
                sideBySide && { flex: 1 },
                {
                  borderColor: isCorrect ? TIMER_GREEN : T.border,
                  backgroundColor: isCorrect ? TIMER_GREEN + '18' : T.card,
                  opacity: isDimmed ? 0.4 : 1,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <View style={[qStyles.letterBadge, { backgroundColor: isCorrect ? TIMER_GREEN : '#1D4ED8' + '30' }]}>
                <Text style={[qStyles.letterText, { color: isCorrect ? '#fff' : '#1D4ED8', fontFamily: 'ReadexPro_700Bold' }]}>
                  {letters[i] ?? '•'}
                </Text>
              </View>
              <Text
                style={[
                  qStyles.optionText,
                  {
                    textAlign: isRTL ? 'right' : 'left',
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                    fontFamily: isCorrect ? 'ReadexPro_700Bold' : 'ReadexPro_500Medium',
                  },
                ]}
              >
                {isolateForeignRuns(opt)}
              </Text>
              {isCorrect && <Ionicons name="checkmark-circle" size={24} color={TIMER_GREEN} />}
            </View>
          );
        })}
      </View>

      {/* Reveal control */}
      <Pressable
        onPress={onToggleReveal}
        style={[
          qStyles.revealBtn,
          {
            borderColor: revealed ? T.border : TIMER_GREEN + '60',
            backgroundColor: revealed ? 'transparent' : TIMER_GREEN + '12',
            flexDirection: isRTL ? 'row-reverse' : 'row',
          },
        ]}
      >
        <Ionicons name={revealed ? 'eye-off-outline' : 'checkmark-circle-outline'} size={20} color={revealed ? T.muted : TIMER_GREEN} />
        <Text style={[qStyles.revealBtnText, { color: revealed ? T.muted : TIMER_GREEN, fontFamily: 'ReadexPro_600SemiBold' }]}>
          {revealed ? t('hideAnswer') : t('revealAnswer')}
        </Text>
      </Pressable>

      {/* The trust moment — see VerifiedBadge for what each claim means. */}
      {revealed && slide.verified && (
        <VerifiedBadge
          verifiedBy={slide.verifiedBy}
          computedAnswer={slide.computedAnswer}
          isRTL={isRTL}
          t={t}
        />
      )}
    </View>
  );
}

// ─── Slide Content ────────────────────────────────────────────────────────────
/**
 * A section icon, drawn from `deckIcons.ts` — the table the PDF export draws
 * the same icons from, so the handout and the projector cannot disagree about
 * what a section's picture is. Decorative: the heading beside it carries the
 * meaning, so it is hidden from the accessibility tree.
 */
function DeckIcon({ name, color, size }: { name: DeckIconName; color: string; size: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {DECK_ICON_SHAPES[name].map((s, i) => {
        if (s.t === 'path') return <Path key={i} d={s.d} />;
        if (s.t === 'circle') return <Circle key={i} cx={s.cx} cy={s.cy} r={s.r} />;
        return <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} />;
      })}
    </Svg>
  );
}

/** One line of worked answer — math-aware, the same choice the reveal makes for a single line. */
function WorkingLine({ text, size, bold, isRTL }: { text: string; size: number; bold?: boolean; isRTL: boolean }) {
  const T = useContext(ThemeContext);
  const { styles } = sheetsFor(T);
  const fontFamily = bold ? 'ReadexPro_700Bold' : 'ReadexPro_500Medium';
  return hasRenderableMath(text) ? (
    <MathText text={text} fontSize={size} color={T.text} fontFamily={fontFamily} isRTL={isRTL} />
  ) : (
    <Text
      style={[
        styles.revealText,
        { fontSize: size, fontFamily, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' },
      ]}
    >
      {isolateForeignRuns(text)}
    </Text>
  );
}

/**
 * A worked example's answer as numbered working with the result beneath.
 * `workingSteps` splits the book's `working → … → answer` chain; the caller
 * only renders this when it can, so a plain answer keeps its one line.
 */
function WorkingAnswer({ answer, isRTL }: { answer: string; isRTL: boolean }) {
  const T = useContext(ThemeContext);
  const { styles } = sheetsFor(T);
  const working = workingSteps(answer);
  if (!working) return null;
  return (
    <View style={{ gap: 8 }}>
      {working.steps.map((step, i) => (
        <View key={i} style={[styles.workingRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={[styles.workingNum, { backgroundColor: TIMER_GREEN }]}>
            <Text style={styles.workingNumText}>{i + 1}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <WorkingLine text={step} size={16} isRTL={isRTL} />
          </View>
        </View>
      ))}
      <View style={[styles.workingFinal, { borderTopColor: TIMER_GREEN + '60' }]}>
        <WorkingLine text={working.final} size={18} bold isRTL={isRTL} />
      </View>
    </View>
  );
}


// ─── Structure layouts (services/slideLayout.ts) ─────────────────────────────
// Each takes the already-resolved, already-validated data from `resolveSlideLayout`
// and only draws it. Direction is `row-reverse` here and nowhere in the printed
// exports: React Native has no document direction to inherit.

/** Events along a line — across on a wide screen, down the reading edge on a phone. */
function TimelineView({ events, accent, isRTL }: {
  events: { label: string; text: string }[];
  accent: string;
  isRTL: boolean;
}) {
  const T = useContext(ThemeContext);
  const { slideStyles } = sheetsFor(T);
  const { width } = useWindowDimensions();
  const align = isRTL ? ('right' as const) : ('left' as const);
  const dir = isRTL ? ('rtl' as const) : ('ltr' as const);
  const row = isRTL ? ('row-reverse' as const) : ('row' as const);

  if (width >= 720) {
    return (
      <View style={{ flexDirection: row, alignSelf: 'stretch' }}>
        {events.map((e, i) => (
          <Reveal key={i} index={i} style={slideStyles.tlCol}>
            <View style={{ flexDirection: row, alignItems: 'center' }}>
              <View style={[slideStyles.tlDot, { borderColor: accent, backgroundColor: T.card }]} />
              <View style={[slideStyles.tlLine, { backgroundColor: accent + '55', opacity: i === events.length - 1 ? 0 : 1 }]} />
            </View>
            <Text style={[slideStyles.tlLabel, { color: accent, textAlign: align, writingDirection: dir }]}>
              {isolateForeignRuns(e.label)}
            </Text>
            <Text style={[slideStyles.tlText, { textAlign: align, writingDirection: dir }]}>
              {isolateForeignRuns(e.text)}
            </Text>
          </Reveal>
        ))}
      </View>
    );
  }
  return (
    <View style={{ alignSelf: 'stretch' }}>
      {events.map((e, i) => (
        <Reveal key={i} index={i} style={{ flexDirection: row, gap: 16 }}>
          <View style={{ alignItems: 'center', width: 24 }}>
            <View style={[slideStyles.tlDot, { borderColor: accent, backgroundColor: T.card }]} />
            <View style={[slideStyles.tlVLine, { backgroundColor: accent + '55', opacity: i === events.length - 1 ? 0 : 1 }]} />
          </View>
          <View style={{ flex: 1, paddingBottom: 16 }}>
            <Text style={[slideStyles.tlLabel, { color: accent, textAlign: align, writingDirection: dir }]}>
              {isolateForeignRuns(e.label)}
            </Text>
            <Text style={[slideStyles.tlText, { textAlign: align, writingDirection: dir }]}>
              {isolateForeignRuns(e.text)}
            </Text>
          </View>
        </Reveal>
      ))}
    </View>
  );
}

/** Two to four figures side by side, each a card. */
function StatsRowView({ items, accent, isRTL }: {
  items: { value: string; label: string }[];
  accent: string;
  isRTL: boolean;
}) {
  const T = useContext(ThemeContext);
  const { slideStyles } = sheetsFor(T);
  return (
    <View style={[slideStyles.statsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      {items.map((it, i) => (
        <Reveal key={i} index={i} style={slideStyles.statsCard}>
          <Text style={[slideStyles.statsValue, { color: accent }]}>{isolateForeignRuns(it.value)}</Text>
          <Text style={slideStyles.statsLabel}>{isolateForeignRuns(it.label)}</Text>
        </Reveal>
      ))}
    </View>
  );
}

/**
 * A cycle, tree, Venn or mind map, drawn from `diagramGeometry` — the same
 * positions the PDF and PowerPoint use. Each beat is its own full-size layer
 * (an Svg for its shapes and positioned Text for its labels) inside a `Reveal`,
 * so «نقطة بنقطة» brings a stage or a branch in on the teacher's press; the
 * `ALWAYS` layer (a tree's root, a mind map's centre) is there from the start.
 * Labels are Text, not SVG text, so `isolateForeignRuns` keeps maths and Latin
 * runs whole inside Arabic on the web, as everywhere else in the deck. Each text
 * box is one Text (several Venn items are joined by a line break), centred in
 * its box, which the geometry sized for the longest wrap.
 */
function DiagramView({ layout, accent, isRTL }: { layout: DiagramLayout; accent: string; isRTL: boolean }) {
  const T = useContext(ThemeContext);
  const [w, setW] = useState(0);
  const g = diagramGeometry(layout, DIAGRAM_W, DIAGRAM_H, isRTL);
  const k = w / DIAGRAM_W;
  const fill = (p: 'card' | 'tint' | 'none') => (p === 'none' ? 'none' : p === 'tint' ? diagramTint(T) : T.card);
  const shape = (s: DiagramShape, i: number) => {
    if (s.t === 'box') return <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={10} fill={fill(s.fill)} stroke={s.stroke === 'accent' ? accent : T.border} strokeWidth={2.5} />;
    if (s.t === 'ellipse') return <Ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={fill(s.fill)} stroke={s.stroke === 'accent' ? accent : T.border} strokeWidth={3} />;
    return (
      <G key={i}>
        <Line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={accent} strokeWidth={3} />
        {s.arrow ? <Polygon points={arrowHead(s.x1, s.y1, s.x2, s.y2, 14).map(p => p.join(',')).join(' ')} fill={accent} /> : null}
      </G>
    );
  };
  const layer = (beat: number) => (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg viewBox={`0 0 ${DIAGRAM_W} ${DIAGRAM_H}`} width="100%" height="100%">
        {g.shapes.filter(s => s.beat === beat).map(shape)}
      </Svg>
      {k > 0 && g.texts.filter(t => t.beat === beat).map((t, i) => (
        <View
          key={i}
          style={{ position: 'absolute', left: t.x * k, top: t.y * k, width: t.w * k, height: t.h * k, justifyContent: 'center' }}
        >
          <Text
            style={{
              fontSize: DIAGRAM_FONT[t.size] * k, lineHeight: DIAGRAM_FONT[t.size] * k * 1.25, textAlign: 'center',
              writingDirection: isRTL ? 'rtl' : 'ltr', color: T.text,
              fontFamily: t.bold ? 'ReadexPro_700Bold' : 'Almarai_400Regular',
            }}
          >
            {isolateForeignRuns(t.text)}
          </Text>
        </View>
      ))}
    </View>
  );
  return (
    <View style={{ width: '100%', aspectRatio: DIAGRAM_W / DIAGRAM_H }} onLayout={e => setW(e.nativeEvent.layout.width)}>
      {layer(ALWAYS)}
      {Array.from({ length: g.beats }, (_, b) => (
        <Reveal key={b} index={b} style={StyleSheet.absoluteFill}>{layer(b)}</Reveal>
      ))}
    </View>
  );
}

/**
 * An item that fades in and rises a few pixels, each `index` a beat after the one
 * before — the bullets, cards and boxes of a slide arriving one at a time, which
 * is how a teacher speaks to them, instead of the whole slide appearing at once.
 *
 * It plays on mount, so the slide must be re-mounted per slide (the dispatch keys
 * it by slide index). Skipped entirely when the device asks for reduced motion,
 * and capped at eight beats so a long list is not still arriving a second later.
 * Native-driven (opacity and transform only), so it costs the JS thread nothing.
 *
 * Paced (`PaceContext`), an item waits hidden until the teacher's Next reaches
 * it, then plays at once — no stagger, the press is the beat. It keeps its
 * space while hidden, so the slide does not reflow under the class.
 */
function Reveal({ index, style, children }: { index: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const progress = useRef(new Animated.Value(0)).current;
  const { threshold, paced } = useContext(PaceContext);
  const visible = index < threshold;
  useEffect(() => {
    if (!visible) { progress.setValue(0); return; }
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(reduce => {
        if (cancelled) return;
        if (reduce) { progress.setValue(1); return; }
        Animated.timing(progress, {
          toValue: 1, duration: 320, delay: paced ? 0 : 120 + Math.min(index, 8) * 90, useNativeDriver: NATIVE_DRIVER,
        }).start();
      })
      // If the setting cannot be read, show the item rather than leave it invisible.
      .catch(() => progress.setValue(1));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  return (
    <Animated.View
      style={[style, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * The heading of a slide drawn in one of the structure layouts: the same icon
 * chip and title the ordinary slide has. These branches used to draw a bare
 * title, so the icon the model (or the deck builder) chose showed in the PDF and
 * never in the presenter.
 */
function LayoutHeading({ heading, icon, accent, isRTL }: {
  heading: string;
  icon: DeckIconName | null;
  accent: string;
  isRTL: boolean;
}) {
  const T = useContext(ThemeContext);
  const { slideStyles } = sheetsFor(T);
  return (
    <View style={[slideStyles.headRow, { flexDirection: isRTL ? 'row-reverse' : 'row', marginBottom: 16 }]}>
      {icon ? (
        <View style={[slideStyles.glyphChip, { backgroundColor: accent + '18', borderColor: accent + '33' }]}>
          <DeckIcon name={icon} color={accent} size={24} />
        </View>
      ) : null}
      <Text
        style={[
          slideStyles.title,
          { color: accent, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr', fontFamily: 'ReadexPro_700Bold' },
        ]}
      >
        {isolateForeignRuns(heading)}
      </Text>
    </View>
  );
}

/** Short key terms as large cards that fill the slide, two or three to a row. */
function ConceptsView({ items, accent, isRTL }: {
  items: string[];
  accent: string;
  isRTL: boolean;
}) {
  const T = useContext(ThemeContext);
  const { slideStyles } = sheetsFor(T);
  return (
    <View style={[slideStyles.conceptsGrid, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      {items.map((it, i) => (
        <Reveal key={i} index={i} style={slideStyles.conceptCard}>
          <View style={[slideStyles.conceptBar, { backgroundColor: accent }]} />
          <Text style={[slideStyles.conceptText, { writingDirection: isRTL ? 'rtl' : 'ltr' }]}>{isolateForeignRuns(it)}</Text>
        </Reveal>
      ))}
    </View>
  );
}

/** A grid: accent header row, banded body, first column on the reading edge. */
function TableView({ headers, rows, accent, isRTL }: {
  headers: string[];
  rows: string[][];
  accent: string;
  isRTL: boolean;
}) {
  const T = useContext(ThemeContext);
  const { slideStyles } = sheetsFor(T);
  const align = isRTL ? ('right' as const) : ('left' as const);
  const dir = isRTL ? ('rtl' as const) : ('ltr' as const);
  const row = isRTL ? ('row-reverse' as const) : ('row' as const);
  return (
    <View style={slideStyles.tableWrap}>
      <View style={[slideStyles.tableRow, { flexDirection: row, backgroundColor: accent }]}>
        {headers.map((h, c) => (
          <Text key={c} style={[slideStyles.tableHead, { textAlign: align, writingDirection: dir }]}>
            {isolateForeignRuns(h)}
          </Text>
        ))}
      </View>
      {rows.map((cells, r) => (
        <View
          key={r}
          style={[slideStyles.tableRow, { flexDirection: row, backgroundColor: r % 2 === 0 ? T.card : 'transparent' }]}
        >
          {cells.map((cell, c) => (
            <Text key={c} style={[slideStyles.tableCell, { textAlign: align, writingDirection: dir }]}>
              {isolateForeignRuns(cell)}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Boxes and arrows; a cycle says so under the last box instead of drawing a curve that would collide. */
function FlowView({ nodes, cycle, accent, isRTL, loopLabel }: {
  nodes: string[];
  cycle: boolean;
  accent: string;
  isRTL: boolean;
  loopLabel: string;
}) {
  const T = useContext(ThemeContext);
  const { slideStyles } = sheetsFor(T);
  const dir = isRTL ? ('rtl' as const) : ('ltr' as const);
  return (
    <View style={{ alignSelf: 'stretch' }}>
      <View style={[slideStyles.flowRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {nodes.map((n, i) => (
          <React.Fragment key={i}>
            <Reveal index={i} style={[slideStyles.flowNode, { borderColor: accent }]}>
              <Text style={[slideStyles.flowText, { writingDirection: dir }]}>{isolateForeignRuns(n)}</Text>
            </Reveal>
            {i < nodes.length - 1 && (
              <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={32} color={accent} />
            )}
          </React.Fragment>
        ))}
      </View>
      {cycle && (
        <View style={[slideStyles.flowLoop, { borderColor: accent, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="refresh" size={20} color={accent} />
          <Text style={[slideStyles.flowLoopText, { color: accent, writingDirection: dir }]}>{loopLabel}</Text>
        </View>
      )}
    </View>
  );
}


/**
 * `isRTL` is the slide's own direction (`slideIsRTL`, computed once by the
 * screen), not the app's — an English-subject check reads left-to-right even
 * in the Arabic app. See `slideIsRTL` for why.
 */

function SlideView({ slide, isRTL, onZoomSide }: { slide: ActivitySlide; isRTL: boolean; onZoomSide?: (url: string) => void }) {
  const T = useContext(ThemeContext);
  const { slideStyles } = sheetsFor(T);
  // Only for the teacher-led cue below. `isRTL` stays the prop: it follows
  // the slide's own payload, not the app's UI language.
  const { t } = useLanguage();
  const accent = slideTypeAccent(slide.type, T);
  const align = isRTL ? ('right' as const) : ('left' as const);
  // Alignment is not direction. Every body line here is model-written prose
  // that can carry an equation, and on web the document is pinned to
  // dir="ltr" even in Arabic (see LanguageContext), so without an explicit
  // writingDirection the paragraph resolves base-LTR and the bidi algorithm
  // reorders the Arabic clauses against the maths. isolateForeignRuns then
  // keeps each Latin/maths run whole inside that paragraph — «f(x) = 2x⁴ -
  // x² + 3» projected as «x⁴f(x) = 2 - x² + 3» is what these two fix.
  const dir = isRTL ? ('rtl' as const) : ('ltr' as const);
  const edge = isRTL ? ('flex-end' as const) : ('flex-start' as const);
  const lines = slide.content.split('\n').map(l => l.trim()).filter(Boolean);
  const [glyph, heading] = splitEmoji(slide.title);
  // The section icon the PDF draws for this glyph, from the same table; null
  // keeps the emoji for the playful glyphs that have no entry.
  const glyphIcon = iconForGlyph(glyph);
  // No emoji in the title → the icon the model chose for this slide, if it is one
  // we can draw. An emoji in the title always wins: a deck built from the book
  // writes its own section markers and must not have a second one stacked on.
  const headIcon: DeckIconName | null = glyph ? glyphIcon : (isSectionIconName(slide.icon) ? slide.icon : null);

  // A slide that asked to be drawn in a particular shape. Sits above the cover
  // check because a deck's first slide can legitimately be a statement, and
  // below the dispatch's hero/divider branch, which still wins. `null` means
  // either no layout was asked for or its data was too thin to draw, and both
  // fall through to the ordinary heading-plus-body grid below.
  const layout = resolveSlideLayout(slide);
  // `photo` never gets here: the dispatch hands it to HeroSlideView.
  if (layout && layout.kind !== 'photo') {
    return (
      <View style={slideStyles.cover}>
        {isDiagram(layout) && <LayoutHeading heading={heading} icon={headIcon} accent={accent} isRTL={isRTL} />}
        {isDiagram(layout) && <DiagramView layout={layout} accent={accent} isRTL={isRTL} />}

        {layout.kind === 'statement' && (
          <>
            <Text style={[slideStyles.coverTitle, { color: accent, textAlign: align, writingDirection: dir }]}>
              {isolateForeignRuns(layout.text)}
            </Text>
            <View style={[slideStyles.rule, { alignSelf: edge, backgroundColor: accent }]} />
            {heading ? (
              <Text style={[slideStyles.coverSub, { textAlign: align, writingDirection: dir }]}>
                {isolateForeignRuns(heading)}
              </Text>
            ) : null}
          </>
        )}

        {layout.kind === 'stat' && (
          <>
            <Text style={[slideStyles.statValue, { color: accent, textAlign: align }]}>
              {isolateForeignRuns(layout.value)}
            </Text>
            <View style={[slideStyles.rule, { alignSelf: edge, backgroundColor: accent }]} />
            <Text style={[slideStyles.statLabel, { textAlign: align, writingDirection: dir }]}>
              {isolateForeignRuns(layout.label)}
            </Text>
            {layout.source ? (
              <Text style={[slideStyles.statSource, { textAlign: align, writingDirection: dir }]}>
                {isolateForeignRuns(layout.source)}
              </Text>
            ) : null}
          </>
        )}

        {layout.kind === 'compare' && (
          <>
            <LayoutHeading heading={heading} icon={headIcon} accent={accent} isRTL={isRTL} />
            <View style={[slideStyles.compareRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {([[layout.leftTitle, layout.left], [layout.rightTitle, layout.right]] as const).map(
                ([colTitle, items], col) => (
                  <Reveal key={col} index={col} style={[slideStyles.compareCol, { borderColor: col === 0 ? accent : T.border }]}>
                    <Text style={[slideStyles.compareHead, {
                      color: col === 0 ? accent : T.muted, textAlign: align, writingDirection: dir,
                    }]}>
                      {isolateForeignRuns(colTitle)}
                    </Text>
                    {items.map((item, i) => (
                      <Text
                        key={i}
                        style={[slideStyles.compareItem, { textAlign: align, writingDirection: dir }]}
                      >
                        {isolateForeignRuns(item)}
                      </Text>
                    ))}
                  </Reveal>
                ),
              )}
            </View>
          </>
        )}

        {layout.kind === 'steps' && (
          <>
            <LayoutHeading heading={heading} icon={headIcon} accent={accent} isRTL={isRTL} />
            <View style={{ gap: 14, alignSelf: 'stretch' }}>
              {layout.steps.map((step, i) => (
                <Reveal
                  key={i}
                  index={i}
                  style={[slideStyles.stepRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                >
                  <View style={[slideStyles.stepNum, { backgroundColor: accent }]}>
                    <Text style={slideStyles.stepNumText}>{i + 1}</Text>
                  </View>
                  <Text style={[slideStyles.stepText, { textAlign: align, writingDirection: dir }]}>
                    {isolateForeignRuns(step)}
                  </Text>
                </Reveal>
              ))}
            </View>
          </>
        )}

        {layout.kind === 'timeline' && (
          <>
            <LayoutHeading heading={heading} icon={headIcon} accent={accent} isRTL={isRTL} />
            <TimelineView events={layout.events} accent={accent} isRTL={isRTL} />
          </>
        )}

        {layout.kind === 'stats' && (
          <>
            <LayoutHeading heading={heading} icon={headIcon} accent={accent} isRTL={isRTL} />
            <StatsRowView items={layout.items} accent={accent} isRTL={isRTL} />
          </>
        )}

        {layout.kind === 'table' && (
          <>
            <LayoutHeading heading={heading} icon={headIcon} accent={accent} isRTL={isRTL} />
            <TableView headers={layout.headers} rows={layout.rows} accent={accent} isRTL={isRTL} />
          </>
        )}

        {layout.kind === 'flow' && (
          <>
            <LayoutHeading heading={heading} icon={headIcon} accent={accent} isRTL={isRTL} />
            <FlowView
              nodes={layout.nodes}
              cycle={layout.cycle}
              accent={accent}
              isRTL={isRTL}
              loopLabel={t('deckFlowLoop')}
            />
          </>
        )}

        {layout.kind === 'concepts' && (
          <>
            <LayoutHeading heading={heading} icon={headIcon} accent={accent} isRTL={isRTL} />
            <ConceptsView items={layout.items} accent={accent} isRTL={isRTL} />
          </>
        )}

        {layout.kind === 'quote' && (
          <>
            <Text style={[slideStyles.quoteMark, { color: accent, textAlign: align }]}>{'“'}</Text>
            <Text style={[slideStyles.quoteText, { textAlign: align, writingDirection: dir }]}>
              {isolateForeignRuns(layout.text)}
            </Text>
            {layout.by ? (
              <Text style={[slideStyles.quoteBy, { color: accent, textAlign: align, writingDirection: dir }]}>
                {isolateForeignRuns(`— ${layout.by}`)}
              </Text>
            ) : null}
            {heading ? (
              <Text style={[slideStyles.coverSub, { textAlign: align, writingDirection: dir }]}>
                {isolateForeignRuns(heading)}
              </Text>
            ) : null}
          </>
        )}
      </View>
    );
  }

  // Slide 1 is the deck's cover: the title *is* the slide, so it gets a display
  // treatment instead of the heading-plus-body grid every other slide uses.
  // (A first slide carrying a photo goes to HeroSlideView instead and never
  // reaches here.) Without this every slide in the deck looks identical, which
  // is the actual complaint about the old renderer.
  if (slide.slideNumber === 1 && slide.type === 'intro') {
    return (
      <View style={slideStyles.cover}>
        <Text
          style={[
            slideStyles.coverTitle,
            { textAlign: align, writingDirection: dir, fontFamily: 'ReadexPro_700Bold' },
          ]}
        >
          {isolateForeignRuns(heading)}
        </Text>
        <View style={[slideStyles.rule, { alignSelf: edge }]} />
        {lines.map((line, i) => (
          <Text
            key={i}
            style={[
              slideStyles.coverSub,
              { textAlign: align, writingDirection: dir, fontFamily: 'Almarai_400Regular' },
            ]}
          >
            {isolateForeignRuns(line)}
          </Text>
        ))}
      </View>
    );
  }

  return (
    <View style={slideStyles.container}>
      {/* Heading — on the reading edge, not centred. A centred pill gives the
          eye no starting point in a room reading right-to-left. */}
      <View style={[slideStyles.headRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {(!!glyph || !!headIcon) && (
          <View style={[slideStyles.glyphChip, { backgroundColor: accent + '18', borderColor: accent + '33' }]}>
            {headIcon ? (
              <DeckIcon name={headIcon} color={accent} size={24} />
            ) : (
              <Text style={slideStyles.glyph}>{glyph}</Text>
            )}
          </View>
        )}
        <Text
          style={[
            slideStyles.title,
            { color: accent, textAlign: align, writingDirection: dir, fontFamily: 'ReadexPro_700Bold' },
          ]}
        >
          {isolateForeignRuns(heading)}
        </Text>
      </View>
      <View style={[slideStyles.rule, { alignSelf: edge }]} />

      {/* Body. Bullets become cards and equations become a boxed formula: the
          content already carries that structure as "• " prefixes and maths
          glyphs, it was just being flattened into identical paragraphs. */}
      <View style={slide.sideImageUrl
        ? [slideStyles.splitRow, { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const }]
        : undefined}>
      <View style={[slideStyles.body, slide.sideImageUrl ? slideStyles.splitText : null]}>
        {lines.map((line, i) => {
          const isBullet = isBulletLine(line);
          const text = isBullet ? stripBullet(line) : line;
          const isEquation = looksLikeEquation(line);

          if (isBullet) {
            return (
              <Reveal key={i} index={i} style={[slideStyles.card, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <View style={[slideStyles.cardBar, { backgroundColor: accent }]} />
                <Text
                  style={[
                    slideStyles.cardText,
                    { textAlign: align, writingDirection: dir, fontFamily: 'Almarai_400Regular' },
                  ]}
                >
                  {bindOperators(isolateForeignRuns(text))}
                </Text>
              </Reveal>
            );
          }

          // Structured math layout (stacked fractions, raised exponents, real
          // radicals) only when the parser actually found a construct. It keeps
          // its own renderer — the box around it is the only thing that changed.
          if (isEquation && hasRenderableMath(text)) {
            return (
              <View key={i} style={slideStyles.formulaBox}>
                <MathText
                  text={text}
                  fontSize={30}
                  color={T.text}
                  fontFamily="ReadexPro_700Bold"
                  isRTL={isRTL}
                  centered
                />
              </View>
            );
          }

          if (isEquation) {
            return (
              <View key={i} style={slideStyles.formulaBox}>
                {/* The parser found no fraction/radical/caret to lay out, but
                    the line still reads as an equation — often Arabic prose
                    wrapped around one, which is exactly the case that
                    scrambled. Isolation keeps the equation whole; the isolate
                    itself carries the run left-to-right inside it. */}
                <Text
                  style={[
                    slideStyles.formula,
                    { writingDirection: dir, fontFamily: 'ReadexPro_700Bold' },
                  ]}
                >
                  {bindOperators(isolateForeignRuns(text))}
                </Text>
              </View>
            );
          }

          return (
            <Text
              key={i}
              style={[
                slideStyles.bodyLine,
                {
                  // Media slides centre their content: the image/player below is
                  // itself centred and width-capped, so a margin-aligned caption
                  // floats away from the thing it describes.
                  textAlign: slide.type === 'media' ? 'center' : align,
                  writingDirection: dir,
                  fontFamily: 'Almarai_400Regular',
                },
              ]}
            >
              {bindOperators(isolateForeignRuns(text))}
            </Text>
          );
        })}

        {/* Guided and independent practice project one line on purpose: the
            plan's text for them is the teacher's own facilitation script and
            must not be read off the wall (see the practice block in
            lessonSlides.ts). The cost is a slide that is almost entirely
            empty, which mid-lesson reads as a bug rather than a choice — the
            same failure `graphEmptyHint` exists to prevent one slide type
            over. This says the substance is one tap away.

            Presenter-only: the HTML and PPTX exports have no teacher-notes
            button, so this cue would point at nothing there. */}
        {slide.teacherLed && !!slide.teacher && (
          <Text
            style={[
              slideStyles.teacherLedHint,
              { textAlign: align, writingDirection: dir, fontFamily: 'Almarai_400Regular' },
            ]}
          >
            {t('teacherLedHint')}
          </Text>
        )}
      </View>
      {/* The book's own diagram of this rule, beside it rather than a click
          later. React Native has no document direction to inherit, so
          `row-reverse` IS correct here — the opposite of the rule the printed
          exports live by, and the reason that rule is written down twice in
          exportHtml.ts. */}
      {slide.sideImageUrl && (
        <View style={slideStyles.splitFig}>
          <Pressable
            onPress={() => onZoomSide?.(slide.sideImageUrl!)}
            style={{ width: '100%' }}
            accessibilityRole="button"
            accessibilityLabel={t('enlargeImage')}
          >
            <Image
              source={{ uri: slide.sideImageUrl }}
              style={slideStyles.splitImg}
              resizeMode="contain"
              accessibilityLabel={slide.sideImageCaption}
            />
          </Pressable>
          {/* An approved figure note reads at body size above the small citation
              (splitFigureCaption); a caption with no note is drawn as before. */}
          {!!slide.sideImageCaption && splitFigureCaption(slide.sideImageCaption).note && (
            <Text style={[slideStyles.splitNote, { fontFamily: 'Almarai_400Regular' }]}>
              {isolateForeignRuns(splitFigureCaption(slide.sideImageCaption).note!)}
            </Text>
          )}
          {!!slide.sideImageCaption && (
            <CreditCaption
              caption={splitFigureCaption(slide.sideImageCaption).citation}
              credit={slide.sideImageCredit}
              style={[slideStyles.splitCaption, { fontFamily: 'Almarai_400Regular' }]}
            />
          )}
        </View>
      )}
      </View>

      {/* Unlock code badge */}
      {slide.unlockCode && slide.type === 'reveal' && (
        <View style={slideStyles.codeBadge}>
          <Ionicons name="key-outline" size={32} color={TIMER_GREEN} />
          <Text style={[slideStyles.codeValue, { fontFamily: 'ReadexPro_700Bold' }]}>{slide.unlockCode}</Text>
        </View>
      )}
    </View>
  );
}

// ─── Main Presentation Screen ─────────────────────────────────────────────────
export default function PresentationScreen() {
  const { t, isRTL, lang } = useLanguage();
  // This screen was built for a projector. On a phone the bottom bar has to
  // fit Prev + two action buttons + Next across ~360dp, and it cannot: the
  // labelled action buttons need roughly twice the space that is left over,
  // so they overflowed and overlapped rather than shrinking. Below the break
  // the actions go icon-only and the nav buttons narrow.
  const { width: viewportW } = useWindowDimensions();
  // 600, not 480. Worked out rather than guessed: the labelled bar needs
  // ~246dp for the two action buttons and only has (width - 252). At 480dp
  // that is 208dp — still short, so a 480 break would have shown labels that
  // do not fit. Tablets (768dp+) keep the labels, every phone drops to icons.
  const compactBar = viewportW < 600;
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();

  const [activity, setActivity] = useState<ClassroomActivity | null>(null);
  // The deck carries its look (or its subject's); until it loads, the brand's.
  const T = resolveDeckTheme(activity);
  const { styles } = sheetsFor(T);
  // Non-null only for Class Challenge decks (`activity.game` present). Kept
  // here rather than in a store because a game is one run of one deck: leaving
  // the presentation ends it, and resuming a half-scored game the teacher has
  // already walked away from would be worse than starting clean.
  const [game, setGame] = useState<GameState | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [hintVisible, setHintVisible] = useState(false);
  const [answerVisible, setAnswerVisible] = useState(false);
  const [teacherPanelOpen, setTeacherPanelOpen] = useState(false);
  const [timerSec, setTimerSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  /**
   * Holds the countdown where it is. `timerRunning` stays true while paused —
   * the interval is what is disarmed, not the slide's timer — so resuming
   * continues from `timerSec` rather than from the slide's full time.
   */
  const [timerPaused, setTimerPaused] = useState(false);
  /** Counts (re)starts, so a restart on an already-running clock still re-arms the interval. */
  const [timerRun, setTimerRun] = useState(0);
  const [timerTotal, setTimerTotal] = useState(0);
  const [celebrationVisible, setCelebrationVisible] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  /** The media slide's enlarged figure — here so the key handler can see it. */
  const [zoomed, setZoomed] = useState(false);
  // A split slide's side figure; lifted here so Esc closes it before leaving the deck.
  const [sideZoom, setSideZoom] = useState<string | null>(null);
  // «One point at a time»: how many of this slide's points are out. Off by
  // default — one press, one slide, as teachers know it — and remembered.
  const [paced, setPaced] = useState(false);
  const [shown, setShown] = useState(0);
  // A phone's bar has no room for the toggle (see `compactBar`), so a choice
  // remembered from a laptop must not pace a phone with no way to turn it off.
  const pacing = paced && !compactBar;
  useEffect(() => {
    AsyncStorage.getItem(PACED_REVEAL_KEY).then(v => { if (v === '1') setPaced(true); }).catch(() => {});
  }, []);
  const togglePaced = () => {
    const on = !paced;
    setPaced(on);
    AsyncStorage.setItem(PACED_REVEAL_KEY, on ? '1' : '0').catch(() => {});
    // Switching it on mid-slide must not hide what the class is already reading.
    setShown(Infinity);
  };
  // Ink is kept per slide so stepping back shows what was drawn there.
  const [penOn, setPenOn] = useState(false);
  const [penColor, setPenColor] = useState(PEN_COLORS[0]!);
  const [ink, setInk] = useState<Record<number, Stroke[]>>({});
  const penReported = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const celebrationAnim = useRef(new Animated.Value(0)).current;
  const celebrationScale = useRef(new Animated.Value(0.5)).current;
  const celebrationExit = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Slide fade animation
  const fadeAnim = useRef(new Animated.Value(1)).current;

  // Load activity on mount — redirect back to hub if store is empty
  useEffect(() => {
    const a = getPendingClassroomActivity();
    if (a) {
      setActivity(a);
      if (a.game) setGame(createGame(a.game.teamCount, a.game.questionCount, a.game.isAr ?? lang === 'ar'));
      initSlide(a.slides[0]);
    } else {
      router.replace({
        pathname: '/ai-tools/classroom',
        params: { noActivity: '1' },
      } as any);
    }
  }, []);

  // Hide status bar while in presentation mode. Only the status bar follows
  // focus: the whiteboard and the book page are pushed OVER this screen, which
  // blurs it, and tearing the timer down on blur froze a running countdown for
  // good — the tick effect never re-ran on return. Timer and pending-activity
  // cleanup is unmount-only, just below.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setHidden(true, 'fade');
      return () => {
        StatusBar.setHidden(false, 'fade');
      };
    }, []),
  );

  useEffect(() => () => {
    clearIntervalIfRunning();
    clearClassroomActivity();
  }, []);

  const clearIntervalIfRunning = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const initSlide = (slide: ActivitySlide) => {
    setShown(0);
    setHintVisible(false);
    setAnswerVisible(false);
    setTeacherPanelOpen(false);
    setZoomed(false);
    setSideZoom(null);
    // Not `slide.durationSeconds` — an intro, a reveal or a summary is read to
    // the class, so a duration on one is model noise rather than a task to time.
    const seconds = timerSecondsForSlide(slide);
    if (seconds > 0) {
      clearIntervalIfRunning();
      setTimerSec(seconds);
      setTimerTotal(seconds);
      setTimerRunning(true);
      setTimerPaused(false);
      setTimerRun(n => n + 1);
    } else {
      clearIntervalIfRunning();
      setTimerSec(0);
      setTimerTotal(0);
      setTimerRunning(false);
      setTimerPaused(false);
    }
  };

  // Timer tick. `timerRun` is part of the key: moving from one timed slide
  // straight to the next (every Class Challenge question is timed) cleared
  // the interval and set `timerRunning` to the `true` it already was, so this
  // effect never re-ran and the new slide's clock sat at its full time.
  // Restart-while-running did the same. Bumping the run counter restarts the
  // interval even when the flag does not change.
  //
  // A pause disarms the interval and leaves `timerSec` alone; resuming re-arms it
  // from the same second. A new slide or a restart clears the pause.
  useEffect(() => {
    if (timerShouldTick({ running: timerRunning, paused: timerPaused, sec: timerSec })) {
      timerRef.current = setInterval(() => {
        setTimerSec(s => {
          const next = tickTimer(s);
          if (next === 0) {
            clearIntervalIfRunning();
            setTimerRunning(false);
          }
          return next;
        });
      }, 1000);
    }
    return clearIntervalIfRunning;
  }, [timerRunning, timerRun, timerPaused]);

  const showCelebration = () => {
    setCelebrationVisible(true);
    celebrationAnim.setValue(0);
    celebrationScale.setValue(0.5);
    Animated.parallel([
      Animated.spring(celebrationAnim,  { toValue: 1, useNativeDriver: NATIVE_DRIVER, damping: 14, stiffness: 180 }),
      Animated.spring(celebrationScale, { toValue: 1, useNativeDriver: NATIVE_DRIVER, damping: 14, stiffness: 180 }),
    ]).start();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Held in a ref so leaving the slide can cancel it — see the effect below.
    celebrationExit.current = setTimeout(() => {
      Animated.timing(celebrationAnim, { toValue: 0, duration: 400, useNativeDriver: NATIVE_DRIVER }).start(() => {
        setCelebrationVisible(false);
      });
    }, 2800);
  };

  /**
   * The celebration belongs to the slide that earned it.
   *
   * It used to be fired imperatively from both navigation paths — `goToSlide`
   * and the keyboard handler — each scheduling a fire-and-forget 2.8s
   * timeout with nothing cancelling it. Advance before it faded and the
   * overlay rode along onto the next slide: «أحسنتم! اكتمل النشاط» sitting
   * on top of the exit ticket.
   *
   * That was harmless while the summary was the last slide, because there was
   * nowhere to advance to. Putting the exit ticket after the summary made
   * passing through that 2.8s window the normal case. Driving the overlay off
   * the current slide instead of off the transition means it cannot outlive
   * the slide it belongs to, and it removes the duplicated trigger.
   */
  useEffect(() => {
    const current = activity?.slides[slideIndex];
    const closesARun = current?.type === 'summary' || current?.type === 'podium';
    if (!closesARun) {
      setCelebrationVisible(false);
      return;
    }
    const enter = setTimeout(showCelebration, 350);
    return () => {
      clearTimeout(enter);
      if (celebrationExit.current) clearTimeout(celebrationExit.current);
      setCelebrationVisible(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slideIndex, activity]);

  const goToSlide = (idx: number) => {
    if (!activity || idx < 0 || idx >= activity.slides.length) return;
    const nextSlide = activity.slides[idx];
    // Back to a slide already seen: whole. The same slide again (its own dot):
    // as it was, not hidden back to its title.
    const restore = idx < slideIndex ? Infinity : idx === slideIndex ? shown : null;
    Animated.timing(fadeAnim, { toValue: 0, duration: 140, useNativeDriver: NATIVE_DRIVER }).start(() => {
      setSlideIndex(idx);
      initSlide(nextSlide);
      if (restore !== null) setShown(restore);
      Animated.timing(fadeAnim, { toValue: 1, duration: 180, useNativeDriver: NATIVE_DRIVER }).start();
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  /** The points Next still has to show on this slide; [] unless paced. */
  const slideHere = activity?.slides[slideIndex];
  const beatsHere = pacing && slideHere ? pacedBeats(slideHere) : [];
  /** Next: this slide's next point while one is hidden, else the next slide. */
  const stepForward = () => {
    const next = pacedNext(beatsHere, shown);
    if (next === 'advance') goToSlide(slideIndex + 1);
    else setShown(next);
  };

  /** «Play as Class Challenge»: this deck's own choice questions become a team game, from slide 1. */
  const [teamPickerOpen, setTeamPickerOpen] = useState(false);
  // Game sound cues; the mute button only shows in a game.
  const [muted, setMuted] = useState(false);
  const cue = (c: GameCue) => { if (game && !muted) playGameCue(c); };
  // The deck, slide and ink the game replaced — so a stray tap mid-lesson is one tap to undo.
  const [deckBeforeGame, setDeckBeforeGame] = useState<{ deck: ClassroomActivity; slideIndex: number; ink: Record<number, Stroke[]> } | null>(null);
  const backToDeck = async () => {
    if (!deckBeforeGame) return;
    // Same guard as leaving: scores already given would be lost.
    if (hasGameScores(game) && !(await confirm({
      title: t('gameExitTitle'),
      message: t('gameExitMsg'),
      confirmLabel: t('playAsGameBack'),
      cancelLabel: t('cancel'),
      destructive: true,
    }))) return;
    setActivity(deckBeforeGame.deck);
    setGame(null);
    setInk(deckBeforeGame.ink);
    setSlideIndex(deckBeforeGame.slideIndex);
    initSlide(deckBeforeGame.deck.slides[deckBeforeGame.slideIndex]!);
    setDeckBeforeGame(null);
  };
  // «العب مباشرة على الأجهزة»: the same questions, played by students on their own
  // devices with a code; this deck stays open here and the host screen takes over.
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveError, setLiveError] = useState('');
  const startLiveGame = async () => {
    if (!activity || liveBusy) return;
    const questions = liveQuestionsFromDeck(activity);
    if (questions.length < LIVE_MIN_QUESTIONS) return;
    setLiveBusy(true);
    setLiveError('');
    try {
      const { id } = await createLiveGame({
        title: (activity.lesson || activity.activityName).slice(0, 100),
        lang: deckLang(questions),
        seconds: LIVE_DEFAULT_SECONDS,
        questions,
      });
      setTeamPickerOpen(false);
      router.push(`/ai-tools/classroom/live-host?id=${encodeURIComponent(id)}` as never);
    } catch {
      setLiveError(t('livePlayLiveFailed'));
    } finally {
      setLiveBusy(false);
    }
  };
  const startGameFromDeck = (teams: number) => {
    if (!activity) return;
    const isAr = lang === 'ar';
    const gameDeck = buildGameDeckFromSlides(activity, teams, isAr);
    setDeckBeforeGame({ deck: activity, slideIndex, ink });
    setTeamPickerOpen(false);
    setActivity(gameDeck);
    setGame(createGame(gameDeck.game!.teamCount, gameDeck.game!.questionCount, isAr));
    setInk({});
    setSlideIndex(0);
    initSlide(gameDeck.slides[0]!);
    trackEvent('game_started', { game: 'class-challenge', from: 'deck', teams, total: gameDeck.game!.questionCount });
  };

  // The browser can leave fullscreen without us (Esc, F11), so read the state
  // back rather than tracking our own toggles — under both the standard and
  // the webkit-prefixed API, which `toggleFullscreen` already drove.
  useEffect(() => {
    if (!canFullscreen) return;
    const sync = () => setFullscreen(isFullscreen());
    sync();
    return onFullscreenChange(sync);
  }, []);

  // Time's up on a game question: everyone stops thinking and hands go up.
  useEffect(() => {
    if (timerTotal > 0 && timerSec === 0 && activity?.slides[slideIndex]?.type === 'question') cue('timeup');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerSec]);

  // One analytics event when a Class Challenge reaches its podium — once per
  // game, not again when the teacher steps back off the podium and returns.
  const onPodium = !!game && activity?.slides[slideIndex]?.type === 'podium';
  const podiumTracked = useRef<GameState | null>(null);
  useEffect(() => {
    if (!onPodium || !game || podiumTracked.current === game) return;
    podiumTracked.current = game;
    cue('podium');
    const top = podium(game)[0]?.[0];
    trackEvent('game_finished', {
      game: 'class-challenge',
      teams: game.teams.length,
      total: game.questionCount,
      ...(top && { score: top.score }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onPodium]);

  // Keyboard + presentation-clicker control (web/projector). A teacher runs
  // the class from the front of the room, not from the laptop: clickers send
  // PageDown/PageUp or arrows, and Space is the universal "advance". Which key
  // means what — and which to leave to the browser, a focused control or an
  // open modal — is `keyboardAction`'s call, tested in presentation.test.ts.
  //
  // Stepping goes through `goToSlide`, the same path as the buttons. It used to
  // go through a setState updater that ran `initSlide` and a haptic from inside
  // itself — side effects React may run twice — and skipped the fade.
  // No deps on purpose: re-subscribing each render keeps `slideIndex` fresh.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      // `defaultPrevented`: the whiteboard handles Escape on this same event and
      // pops itself first, which would make this screen look focused here.
      if (e.defaultPrevented || !navigation.isFocused()) return;
      const action = keyboardAction(
        {
          key: e.key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey,
          ...describeKeyTarget(e.target),
        },
        { isRTL, fullscreen: isFullscreen(), modalOpen: zoomed || !!sideZoom },
      );
      if (!action) return;
      e.preventDefault();
      if (action === 'next') stepForward();
      else if (action === 'prev') goToSlide(slideIndex - 1);
      else if (action === 'togglePause') togglePauseTimer();
      else if (action === 'toggleFullscreen' || action === 'exitFullscreen') toggleFullscreen();
      else void exitPresentation();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /**
   * Leave the deck. A Class Challenge's scores live only in this screen's
   * state, so a stray Esc or a tap on ✕ mid-game threw the whole ledger away
   * with no way back — ask first once anything has been awarded.
   */
  const exitPresentation = async () => {
    if (hasGameScores(game)) {
      const leave = await confirm({
        title: t('gameExitTitle'),
        message: t('gameExitMsg'),
        confirmLabel: t('gameExitConfirm'),
        cancelLabel: t('cancel'),
        destructive: true,
      });
      if (!leave) return;
    }
    goBack();
  };

  const restartTimer = () => {
    if (!activity) return;
    const seconds = timerSecondsForSlide(activity.slides[slideIndex]);
    if (seconds > 0) {
      clearIntervalIfRunning();
      setTimerSec(seconds);
      setTimerTotal(seconds);
      setTimerRunning(true);
      setTimerPaused(false);
      setTimerRun(n => n + 1);
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  /** Hold or resume the countdown mid-question. No-op once the time is up. */
  const togglePauseTimer = () => {
    if (!canTogglePause({ running: timerRunning, sec: timerSec })) return;
    setTimerPaused(p => !p);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  // While redirecting (activity is null), render nothing
  if (!activity) return null;

  const slide = activity.slides[slideIndex];
  const totalSlides = activity.slides.length;
  const isFirst = slideIndex === 0;
  // A `photo` slide is drawn by the cover/section-break component, which already
  // carries the photo's credit line.
  const photoHero = asPhotoHero(slide);
  const isLast = slideIndex === totalSlides - 1;
  // A hidden point on this slide keeps Next live even on the last slide.
  const pointPending = pacedNext(beatsHere, shown) !== 'advance';
  const atEnd = isLast && !pointPending;
  const hasTimer = timerTotal > 0;
  const timerPct = calcTimerPct(timerSec, timerTotal);
  const tColor = timerColor(timerPct);
  const hasTeacherNotes = !!slide.teacher;
  // The slide's own reading direction, for every block that shows its
  // content — the body, the options, and the hint and answer beneath them.
  const slideRTL = slideIsRTL(slide, isRTL);
  // Re-gated: a saved deck is not trusted to hold a drawable figure.
  const answerFigure = resolveFigure(slide?.answerFigure);
  const slideInk = ink[slideIndex] ?? [];
  const setSlideInk = (next: Stroke[]) => {
    if (firstInk(penReported.current, next.length > 0)) {
      penReported.current = true;
      trackClassPenUsed('slides');
    }
    setInk(all => ({ ...all, [slideIndex]: next }));
  };

  // Format timer MM:SS
  const mm = Math.floor(timerSec / 60).toString().padStart(2, '0');
  const ss = (timerSec % 60).toString().padStart(2, '0');

  return (
    <ThemeContext.Provider value={T}>
    <View style={styles.container}>
      <StatusBar hidden />

      {/* Soft background shapes. First in the tree so they sit behind
          everything, and non-interactive so they never eat a tap. */}
      <View pointerEvents="none" style={[styles.blob, styles.blobTop]} />
      <View pointerEvents="none" style={[styles.blob, styles.blobBottom]} />

      {/* ── Top Bar ── */}
      <View style={[styles.topBar, { paddingTop: insets.top + 8, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {/* Exit */}
        <Pressable onPress={() => { void exitPresentation(); }} style={styles.exitBtn} hitSlop={12}>
          <Ionicons name="close" size={24} color={T.muted} />
        </Pressable>

        {/* Fullscreen — the projector's own control, so the teacher never has
            to go hunting for F11 in front of the class. */}
        {canFullscreen && (
          <Pressable onPress={toggleFullscreen} style={styles.exitBtn} hitSlop={12}>
            <Ionicons
              name={fullscreen ? 'contract-outline' : 'expand-outline'}
              size={20}
              color={T.muted}
            />
          </Pressable>
        )}

        {/* Game sound on/off — a quiet school or an exam next door. */}
        {game && (
          <Pressable
            onPress={() => setMuted(m => !m)}
            style={styles.exitBtn}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={muted ? t('gameSoundOn') : t('gameSoundOff')}
          >
            <Ionicons name={muted ? 'volume-mute-outline' : 'volume-high-outline'} size={20} color={T.muted} />
          </Pressable>
        )}

        {/* Back from a game started here to the slides it replaced. */}
        {game && deckBeforeGame && (
          <Pressable
            onPress={() => { void backToDeck(); }}
            style={styles.exitBtn}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('playAsGameBack')}
          >
            <Ionicons name="albums-outline" size={20} color={T.muted} />
          </Pressable>
        )}

        {/* Turn this deck's own questions into a team game. */}
        {canPlayAsGame(activity) && (
          <Pressable
            onPress={() => setTeamPickerOpen(o => !o)}
            style={styles.exitBtn}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('playAsGame')}
          >
            <Ionicons name="trophy-outline" size={20} color={teamPickerOpen ? T.primary : T.muted} />
          </Pressable>
        )}

        {/* Progress dots — each wrapped in a real touch target (the bare 6px
            dots were unhittable, which stranded teachers on slide 1). */}
        <View style={[styles.progressRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          {activity.slides.map((s, i) => (
            <Pressable key={i} onPress={() => goToSlide(i)} hitSlop={8} style={styles.dotTarget}>
              <View style={[
                styles.dot,
                {
                  width: i === slideIndex ? 20 : 8,
                  height: i === slideIndex ? 8 : 8,
                  backgroundColor: i === slideIndex ? slideTypeAccent(s.type, T) : (i < slideIndex ? T.border + 'aa' : T.border),
                },
              ]} />
            </Pressable>
          ))}
        </View>

        {/* Position + what this slide is — orientation at a glance */}
        <View style={styles.counterBox}>
          <Text style={[styles.counterText, { fontFamily: 'ReadexPro_700Bold' }]}>
            {slideIndex + 1}/{totalSlides}
          </Text>
        </View>

        {/* Timer */}
        {hasTimer ? (
          // The clock is the pause control on every screen size: a phone's bottom
          // bar has no room for another icon, and tapping the clock you are
          // watching is where a hand goes. P does the same from the keyboard.
          <Pressable
            onPress={togglePauseTimer}
            disabled={!canTogglePause({ running: timerRunning, sec: timerSec })}
            hitSlop={10}
            style={[styles.timerBox, { borderColor: tColor + '44', backgroundColor: tColor + '15', opacity: timerPaused ? 0.6 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel={timerPaused ? t('resumeTimer') : t('pauseTimer')}
          >
            <Ionicons name={timerPaused ? 'pause-circle-outline' : 'timer-outline'} size={14} color={tColor} />
            <Text style={[styles.timerText, { color: tColor, fontFamily: 'ReadexPro_700Bold' }]}>{mm}:{ss}</Text>
          </Pressable>
        ) : (
          <View style={{ width: 76 }} />
        )}
      </View>

      {/* ── Timer Bar ── */}
      {hasTimer && (
        <View style={styles.timerBarTrack}>
          <View style={[styles.timerBarFill, { width: `${timerPct * 100}%` as any, backgroundColor: tColor }]} />
        </View>
      )}

      {/* ── Team count for «play as Class Challenge» ── */}
      {teamPickerOpen && canPlayAsGame(activity) && (
        <View style={[styles.teamPicker, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Text style={[styles.teamPickerLabel, { fontFamily: 'ReadexPro_600SemiBold' }]}>{t('playAsGameTeams')}</Text>
          {[2, 3, 4, 5, 6].map(n => (
            <Pressable
              key={n}
              onPress={() => startGameFromDeck(n)}
              style={styles.teamChip}
              accessibilityRole="button"
              accessibilityLabel={t('playAsGameTeamsN', n)}
            >
              <Text style={[styles.teamChipText, { fontFamily: 'ReadexPro_700Bold' }]}>{lang === 'ar' ? toArabicDigits(String(n)) : String(n)}</Text>
            </Pressable>
          ))}
          {/* Or: every student on their own device, with a code. */}
          <Pressable
            onPress={() => void startLiveGame()}
            disabled={liveBusy}
            style={[styles.liveBtn, { flexDirection: isRTL ? 'row-reverse' : 'row', opacity: liveBusy ? 0.6 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel={t('livePlayLive')}
          >
            <Ionicons name="radio-outline" size={20} color={T.primary} />
            <Text style={[styles.liveBtnText, { fontFamily: 'ReadexPro_700Bold' }]}>{liveBusy ? t('livePlayLiveBusy') : t('livePlayLive')}</Text>
          </Pressable>
          {!!liveError && <Text style={[styles.liveError, { fontFamily: 'ReadexPro_600SemiBold' }]}>{liveError}</Text>}
        </View>
      )}

      {/* ── Live scoreboard (Class Challenge only) ── */}
      {game && <ScoreStrip state={game} isRTL={isRTL} isAr={lang === 'ar'} />}

      {/* ── Slide Content ── */}
      <Animated.View style={[styles.slideArea, { opacity: fadeAnim }]}>
        <ScrollView
          contentContainerStyle={[styles.slideScroll, { paddingTop: hasTimer ? 8 : 16 }]}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {slide.type === 'divider' || (isFirst && slide.mediaUrl)
            ? <HeroSlideView slide={slide} accent={slideTypeAccent(slide.type, T)} />
            : photoHero
              ? <HeroSlideView slide={photoHero} accent={slideTypeAccent(slide.type, T)} />
              // Keyed per slide so its entrance motion replays — by a string the
              // pen layer below cannot share. Both sat in this ScrollView as
              // `key={slideIndex}`, and two siblings with one key made React keep
              // every slide it had shown: slide 3 drew slides 2 and 3 stacked.
              : (
                <PaceContext.Provider value={{ threshold: pacing ? revealThreshold(beatsHere, shown) : Infinity, paced: pacing }}>
                  <SlideView key={`slide-${slideIndex}`} slide={slide} isRTL={slideRTL} onZoomSide={setSideZoom} />
                </PaceContext.Provider>
              )}
          <ImageViewerModal
            url={sideZoom}
            onClose={() => setSideZoom(null)}
            caption={slide.sideImageCaption}
            whiteGround
          />

          {/* Graph and media (image / YouTube) slides */}
          {slide.type === 'graph' && <GraphView slide={slide} isRTL={isRTL} t={t} />}
          {/* An explicit visual — a finance chart, a stats bar. Graph slides are
              excluded because GraphView draws the same VisualView itself, under
              the command pills; rendering it here too would double the plot. */}
          {slide.type !== 'graph' && (!slide.visualOnReveal || answerVisible) && <VisualView slide={slide} rtl={slideRTL} />}
          {slide.type === 'media' && (
            <MediaView slide={slide} isRTL={isRTL} t={t} zoomed={zoomed} setZoomed={setZoomed} />
          )}

          {/* Whole-class ABCD options (question slides own their reveal) */}
          {slide.type === 'question' && (
            <QuestionOptions
              slide={slide}
              isRTL={slideRTL}
              t={t}
              revealed={answerVisible}
              onToggleReveal={() => {
                setAnswerVisible(v => !v);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              }}
            />
          )}

          {/* Award control — after the reveal only, so the class cannot read
              "who got it right?" as a signal while still deciding. */}
          {game && slide.type === 'question' && slide.questionIndex !== undefined && answerVisible && (
            <AwardRow
              state={game}
              questionIndex={slide.questionIndex}
              isRTL={isRTL}
              onToggle={teamId => {
                // A chime for an award given, not for one taken back.
                if (!(game.awards[slide.questionIndex!] ?? []).includes(teamId)) cue('correct');
                setGame(g => (g ? toggleAward(g, slide.questionIndex!, teamId) : g));
              }}
              onAll={() => {
                const everyone = game.teams.every(team => (game.awards[slide.questionIndex!] ?? []).includes(team.id));
                if (!everyone) cue('correct');
                setGame(g => (g ? setAwards(g, slide.questionIndex!, everyone ? [] : g.teams.map(team => team.id)) : g));
              }}
              onNobody={() => setGame(g => (g ? toggleNobody(g, slide.questionIndex!) : g))}
              labels={{ prompt: t('gameWhoScored'), all: t('gameAwardAll'), nobody: t('gameAwardNobody') }}
            />
          )}

          {/* Standings break */}
          {game && slide.type === 'scoreboard' && (
            <ScoreboardView
              state={game}
              isRTL={isRTL}
              isAr={lang === 'ar'}
              labels={{ points: t('gamePoints'), streak: (n: number) => t('gameStreak', n) }}
            />
          )}

          {/* Final podium */}
          {game && slide.type === 'podium' && (
            <PodiumView
              groups={podium(game)}
              isRTL={isRTL}
              isAr={lang === 'ar'}
              labels={{ points: t('gamePoints'), empty: t('gameNoScores'), playAgain: t('gamePlayAgain') }}
              onPlayAgain={() => {
                setGame(g => (g ? resetScores(g) : g));
                // Jump back to the first question rather than slide 0: the
                // rules slide has already been read to this class once.
                const firstQuestion = activity.slides.findIndex(s => s.type === 'question');
                goToSlide(firstQuestion >= 0 ? firstQuestion : 0);
              }}
            />
          )}

          {/* Hint */}
          {slide.hint && (
            <View style={styles.revealSection}>
              <Pressable
                onPress={() => { setHintVisible(v => !v); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
                style={[styles.revealBtn, { borderColor: TIMER_AMBER + '60', backgroundColor: TIMER_AMBER + '12', flexDirection: isRTL ? 'row-reverse' : 'row' }]}
              >
                <Ionicons name="bulb-outline" size={16} color={TIMER_AMBER} />
                <Text style={[styles.revealBtnText, { color: TIMER_AMBER, fontFamily: 'ReadexPro_600SemiBold' }]}>
                  {hintVisible ? t('hideHint') : t('revealHint')}
                </Text>
              </Pressable>
              {/* The button is app chrome and follows the app; the hint is the
                  slide's own text and follows the slide (`slideRTL`). On the
                  app's direction, an English slide's hint sat right-aligned
                  under its left-aligned question. */}
              {hintVisible && (
                <View style={[styles.revealContent, { borderColor: TIMER_AMBER + '40', backgroundColor: TIMER_AMBER + '10' }]}>
                  <Text
                    style={[
                      styles.revealText,
                      {
                        textAlign: slideRTL ? 'right' : 'left',
                        writingDirection: slideRTL ? 'rtl' : 'ltr',
                        fontFamily: 'Almarai_400Regular',
                      },
                    ]}
                  >
                    {isolateForeignRuns(slide.hint)}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* Answer (a question with choices reveals through its option grid instead) */}
          {slide.answer && hasOwnRevealBlock(slide) && (
            <View style={styles.revealSection}>
              <Pressable
                onPress={() => { setAnswerVisible(v => !v); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); }}
                style={[styles.revealBtn, { borderColor: TIMER_GREEN + '60', backgroundColor: TIMER_GREEN + '12', flexDirection: isRTL ? 'row-reverse' : 'row' }]}
              >
                <Ionicons name="checkmark-circle" size={16} color={TIMER_GREEN} />
                <Text style={[styles.revealBtnText, { color: TIMER_GREEN, fontFamily: 'ReadexPro_600SemiBold' }]}>
                  {answerVisible ? t('hideAnswer') : t('revealAnswer')}
                </Text>
              </Pressable>
              {/* Same split as the hint: chrome above, the slide's text here. */}
              {answerVisible && (
                <View style={[styles.revealContent, { borderColor: TIMER_GREEN + '40', backgroundColor: TIMER_GREEN + '10' }]}>
                  {answerFigure && <FigureView figure={answerFigure} lang={slideRTL ? 'ar' : 'en'} />}
                  {workingSteps(slide.answer) ? (
                    <WorkingAnswer answer={slide.answer} isRTL={slideRTL} />
                  ) : hasRenderableMath(slide.answer) && answerLines(slide.answer).length > 1 ? (
                    // A multi-line answer (an order's steps, a spot-the-error's
                    // correction): MathText lays one string out as ONE row, so
                    // each line gets its own — maths where it has some, plain
                    // text where it has none.
                    <View style={{ gap: 6 }}>
                      {answerLines(slide.answer).map((line, i) => (
                        hasRenderableMath(line) ? (
                          <MathText
                            key={i}
                            text={line}
                            fontSize={18}
                            color={T.text}
                            fontFamily="ReadexPro_700Bold"
                            isRTL={slideRTL}
                          />
                        ) : (
                          <Text
                            key={i}
                            style={[
                              styles.revealText,
                              {
                                textAlign: slideRTL ? 'right' : 'left',
                                writingDirection: slideRTL ? 'rtl' : 'ltr',
                                fontFamily: 'ReadexPro_700Bold',
                              },
                            ]}
                          >
                            {isolateForeignRuns(line)}
                          </Text>
                        )
                      ))}
                    </View>
                  ) : hasRenderableMath(slide.answer) ? (
                    <MathText
                      text={slide.answer}
                      fontSize={18}
                      color={T.text}
                      fontFamily="ReadexPro_700Bold"
                      isRTL={slideRTL}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.revealText,
                        {
                          textAlign: slideRTL ? 'right' : 'left',
                          writingDirection: slideRTL ? 'rtl' : 'ltr',
                          fontFamily: 'ReadexPro_700Bold',
                        },
                      ]}
                    >
                      {isolateForeignRuns(slide.answer)}
                    </Text>
                  )}
                  {/* Same trust moment as question slides — one component. */}
                  {slide.verified && (
                    <VerifiedBadge
                      verifiedBy={slide.verifiedBy}
                      computedAnswer={slide.computedAnswer}
                      isRTL={slideRTL}
                      t={t}
                      inline
                    />
                  )}
                </View>
              )}
            </View>
          )}

          {/* Last child, absolute over the whole content: ink scrolls with the
              slide it marks. While the pen is on it takes every touch, so the
              slide cannot scroll — turning the pen off gives scrolling back. */}
          <PenCanvas key={`ink-${slideIndex}`} strokes={slideInk} color={penColor} active={penOn} onChange={setSlideInk} />
        </ScrollView>
        {penOn && (
          <PenPalette
            color={penColor}
            onColor={setPenColor}
            canUndo={slideInk.length > 0}
            onUndo={() => setSlideInk(slideInk.slice(0, -1))}
            onClear={() => setSlideInk([])}
            labels={{ undo: t('penUndo'), clear: t('penClear'), colors: [t('penRed'), t('penTeal'), t('penBlack')] }}
          />
        )}
      </Animated.View>

      {/* ── Bottom Controls ── */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 10, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {/* Prev — labelled: an unlabelled chevron in an RTL layout is a
            coin-flip for which way is "forward". */}
        <Pressable
          onPress={() => goToSlide(slideIndex - 1)}
          disabled={isFirst}
          style={[
            styles.navBtnWide,
            compactBar && styles.navBtnCompact,
            { opacity: isFirst ? 0.3 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('prevSlide')}
        >
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={20} color={T.text} />
          <Text numberOfLines={1} style={[styles.navLabel, { color: T.text, fontFamily: 'ReadexPro_500Medium' }]}>
            {t('prevSlide')}
          </Text>
        </Pressable>

        {/* Action row */}
        <View style={[styles.actionRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          {/* Not on a phone: its bar is budgeted for two icon buttons (see
              `compactBar`), and «النقطة التالية» would not fit the Next button. */}
          {!compactBar && (
            <Pressable
              onPress={togglePaced}
              style={[styles.actionBtn, paced && { borderColor: T.accent + '50', backgroundColor: T.accent + '12' }]}
              hitSlop={8}
              accessibilityRole="button"
              aria-selected={paced}
              accessibilityLabel={t('pacedReveal')}
            >
              <Ionicons name={paced ? 'list' : 'list-outline'} size={20} color={paced ? T.accent : T.muted} />
              <Text numberOfLines={1} style={[styles.actionLabel, paced && { color: T.accent }, { fontFamily: 'Almarai_400Regular' }]}>
                {t('pacedReveal')}
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => setPenOn(v => !v)}
            style={[styles.actionBtn, penOn && { borderColor: T.accent + '50', backgroundColor: T.accent + '12' }]}
            hitSlop={8}
            accessibilityRole="button"
            aria-selected={penOn}
            accessibilityLabel={t('penTool')}
          >
            <Ionicons name={penOn ? 'brush' : 'brush-outline'} size={20} color={penOn ? T.accent : T.muted} />
            {compactBar ? null : (
              <Text numberOfLines={1} style={[styles.actionLabel, penOn && { color: T.accent }, { fontFamily: 'Almarai_400Regular' }]}>
                {t('penTool')}
              </Text>
            )}
          </Pressable>
          <Pressable
            onPress={() => router.push({
              pathname: '/ai-tools/whiteboard',
              params: { topic: activity?.lesson ?? '', subject: activity?.subject ?? '', grade: activity?.grade ?? '', from: 'presentation' },
            } as never)}
            style={styles.actionBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('whiteboardTool')}
          >
            <Ionicons name="easel-outline" size={20} color={T.muted} />
            {compactBar ? null : (
              <Text numberOfLines={1} style={[styles.actionLabel, { fontFamily: 'Almarai_400Regular' }]}>
                {t('whiteboardTool')}
              </Text>
            )}
          </Pressable>
          {hasTimer && !compactBar && canTogglePause({ running: timerRunning, sec: timerSec }) && (
            <Pressable
              onPress={togglePauseTimer}
              style={[styles.actionBtn, timerPaused && { borderColor: T.accent + '50', backgroundColor: T.accent + '12' }]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={timerPaused ? t('resumeTimer') : t('pauseTimer')}
              aria-selected={timerPaused}
            >
              <Ionicons name={timerPaused ? 'play-outline' : 'pause-outline'} size={20} color={timerPaused ? T.accent : T.muted} />
              <Text numberOfLines={1} style={[styles.actionLabel, timerPaused && { color: T.accent }, { fontFamily: 'Almarai_400Regular' }]}>
                {timerPaused ? t('resumeTimer') : t('pauseTimer')}
              </Text>
            </Pressable>
          )}
          {hasTimer && (
            <Pressable
              onPress={restartTimer}
              style={styles.actionBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('restartTimer')}
            >
              <Ionicons name="refresh-outline" size={20} color={T.muted} />
              {compactBar ? null : (
                <Text numberOfLines={1} style={[styles.actionLabel, { fontFamily: 'Almarai_400Regular' }]}>
                  {t('restartTimer')}
                </Text>
              )}
            </Pressable>
          )}
          {hasTeacherNotes && (
            <Pressable
              onPress={() => setTeacherPanelOpen(true)}
              style={[styles.actionBtn, { borderColor: T.accent + '50', backgroundColor: T.accent + '12' }]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('teacherPanelTitle')}
            >
              <Ionicons name="school-outline" size={20} color={T.accent} />
              {compactBar ? null : (
                <Text numberOfLines={1} style={[styles.actionLabel, { color: T.accent, fontFamily: 'ReadexPro_500Medium' }]}>
                  {t('teacherPanelTitle')}
                </Text>
              )}
            </Pressable>
          )}
        </View>

        {/* Next — on a paced slide, the next point first */}
        <Pressable
          onPress={stepForward}
          disabled={atEnd}
          style={[
            styles.navBtnWide,
            compactBar && styles.navBtnCompact,
            {
              opacity: atEnd ? 0.3 : 1,
              backgroundColor: atEnd ? 'transparent' : T.accent,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={pointPending ? t('nextPoint') : t('nextSlide')}
        >
          <Text numberOfLines={1} style={[styles.navLabel, { color: atEnd ? T.muted : '#fff', fontFamily: 'ReadexPro_700Bold' }]}>
            {pointPending ? t('nextPoint') : t('nextSlide')}
          </Text>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={atEnd ? T.muted : '#fff'} />
        </Pressable>
      </View>

      {/* ── Teacher Panel ── */}
      {teacherPanelOpen && slide.teacher && (
        <TeacherPanel slide={slide} isRTL={isRTL} t={t} onClose={() => setTeacherPanelOpen(false)} />
      )}

      {/* ── Celebration Overlay ── */}
      {celebrationVisible && (
        <Animated.View
          style={[
            styles.celebrationOverlay,
            { opacity: celebrationAnim, pointerEvents: 'none' },
          ]}
        >
          <Animated.View style={[styles.celebrationCard, { transform: [{ scale: celebrationScale }] }]}>
            <Text style={styles.celebrationEmoji}>🎉</Text>
            <Text style={[styles.celebrationTitle, { fontFamily: 'ReadexPro_700Bold' }]}>
              {t('activityComplete' as any)}
            </Text>
          </Animated.View>
        </Animated.View>
      )}
    </View>
    </ThemeContext.Provider>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const makeStyles = (T: DeckTheme) => StyleSheet.create({
  visualWrap: { width: '100%', maxWidth: 900, alignSelf: 'center', marginTop: 12 },
  container: { flex: 1, backgroundColor: T.bg },
  celebrationOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 20, pointerEvents: 'none' },
  celebrationCard: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 24, paddingHorizontal: 40, paddingVertical: 32, borderWidth: 1, borderColor: TIMER_GREEN + '60', gap: 12 },
  celebrationEmoji: { fontSize: 64 },
  celebrationTitle: { fontSize: 22, color: T.text, textAlign: 'center', lineHeight: 30 },
  topBar: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
  exitBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: T.card, borderWidth: 1, borderColor: T.border },
  progressRow: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 12 },
  dot: { height: 6, borderRadius: 3 },
  timerBox: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  timerText: { fontSize: 14 },
  timerBarTrack: { height: 3, backgroundColor: T.border, marginHorizontal: 0 },
  timerBarFill: { height: 3 },
  slideArea: { flex: 1 },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: T.blob },
  blobTop: { width: 260, height: 260, top: -96, left: -84 },
  blobBottom: { width: 330, height: 330, bottom: -132, right: -116 },
  // flexGrow so the content box is at least the height of the stage: the cover
  // below centres itself inside it instead of hugging the top edge.
  slideScroll: { paddingHorizontal: 24, paddingBottom: 20, flexGrow: 1 },
  revealSection: { marginTop: 12, gap: 8 },
  revealBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 10, borderWidth: 1 },
  revealBtnText: { fontSize: 14 },
  revealContent: { padding: 14, borderRadius: 10, borderWidth: 1 },
  revealText: { fontSize: 14, color: T.text, lineHeight: 22 },
  workingRow: { alignItems: 'center', gap: 10 },
  workingNum: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  workingNumText: { color: '#FFFFFF', fontSize: 13, fontFamily: 'ReadexPro_700Bold' },
  workingFinal: { borderTopWidth: 1, paddingTop: 8 },
  bottomBar: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: T.border, backgroundColor: T.card },
  navBtnWide: { alignItems: 'center', justifyContent: 'center', gap: 6, minWidth: 110, height: 46, borderRadius: 23, paddingHorizontal: 16 },
  // 92 fits «التالي»/«السابق» plus the chevron at 360dp with the two
  // icon-only action buttons still on the same row.
  navBtnCompact: { minWidth: 92, paddingHorizontal: 10 },
  navLabel: { fontSize: 14 },
  dotTarget: { paddingVertical: 10, paddingHorizontal: 2, justifyContent: 'center' },
  counterBox: { minWidth: 54, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: T.card, borderWidth: 1, borderColor: T.border },
  counterText: { fontSize: 13, color: T.text },
  teamPicker: { alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  teamPickerLabel: { fontSize: 14, color: T.text },
  teamChip: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: T.card, borderWidth: 1, borderColor: T.primary },
  teamChipText: { fontSize: TYPE.body, color: T.primary },
  liveBtn: { alignItems: 'center', gap: SPACE.xs, height: 40, paddingHorizontal: SPACE.md, borderRadius: RADIUS.pill, backgroundColor: T.card, borderWidth: 1, borderColor: T.primary },
  liveBtnText: { fontSize: TYPE.label, color: T.primary },
  liveError: { flexBasis: '100%', textAlign: 'center', fontSize: TYPE.caption, color: T.text },
  actionRow: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 10 },
  // flexShrink so an unexpected width narrows these instead of letting them
  // spill over the nav buttons, which is what the overlap on a real phone was.
  actionBtn: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: T.border },
  actionLabel: { fontSize: 12, color: T.muted },
});

const makeSlideStyles = (T: DeckTheme) => StyleSheet.create({
  container: { paddingTop: 8 },
  // Centred vertically. Left top-aligned, a three-line mission sat under the
  // header with two-thirds of the projector empty below it, which reads as a
  // slide that failed to load rather than one that is simply short.
  cover: { flexGrow: 1, justifyContent: 'center', paddingTop: 48, paddingBottom: 32 },
  coverTitle: { fontSize: 40, lineHeight: 62, color: T.accent },
  coverSub: { fontSize: 20, lineHeight: 34, color: T.muted, marginBottom: 6 },
  rule: { width: 64, height: 5, borderRadius: 3, backgroundColor: T.secondary, marginTop: 14, marginBottom: 24 },
  // ─── Layout shapes (services/slideLayout.ts) ────────────────────────────────
  // Sized against the existing display type: `codeValue` is 48pt and is the
  // deck's precedent for a number meant to be read from the back of a room,
  // so a stat goes larger still and its caption sits at cover-subtitle size.
  statValue: { fontSize: 96, lineHeight: 120, fontFamily: 'ReadexPro_700Bold' },
  statLabel: { fontSize: 26, lineHeight: 42, color: T.text, fontFamily: 'ReadexPro_600SemiBold' },
  statSource: { fontSize: TYPE.body, lineHeight: 26, color: T.muted, fontFamily: 'Almarai_400Regular', marginTop: 10 },
  compareRow: { gap: 18, alignSelf: 'stretch' },
  compareCol: {
    flex: 1, borderWidth: 2, borderRadius: 18, padding: 20, gap: 12,
    backgroundColor: T.card,
  },
  compareHead: { fontSize: 24, lineHeight: 36, fontFamily: 'ReadexPro_700Bold' },
  compareItem: { fontSize: 21, lineHeight: 34, color: T.text, fontFamily: 'Almarai_400Regular' },
  stepRow: { alignItems: 'center', gap: 16 },
  stepNum: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontSize: 22, color: '#fff', fontFamily: 'ReadexPro_700Bold' },
  stepText: { flex: 1, fontSize: 22, lineHeight: 36, color: T.text, fontFamily: 'Almarai_400Regular' },
  // Structure layouts. Sizes come from DECK_DISPLAY_TYPE — projector type, not UI type.
  tlCol: { flex: 1, gap: 8 },
  tlDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 5, marginHorizontal: 8 },
  tlLine: { flex: 1, height: 4, borderRadius: 4 },
  tlVLine: { flex: 1, width: 4, minHeight: 24, borderRadius: 4 },
  tlLabel: { fontSize: D.timelineLabel, lineHeight: 34, marginHorizontal: 8, fontFamily: 'ReadexPro_700Bold' },
  tlText: { fontSize: D.timelineText, lineHeight: 30, marginHorizontal: 8, color: T.text, fontFamily: 'Almarai_400Regular' },
  statsRow: { gap: 16, alignSelf: 'stretch', flexWrap: 'wrap' },
  statsCard: {
    flexGrow: 1, flexBasis: 150, alignItems: 'center', gap: 8, padding: 20,
    backgroundColor: T.card, borderRadius: 24, borderWidth: 1, borderColor: T.border,
  },
  statsValue: { fontSize: D.statsValue, lineHeight: 72, fontFamily: 'ReadexPro_700Bold', textAlign: 'center' },
  statsLabel: { fontSize: D.statsLabel, lineHeight: 28, color: T.text, textAlign: 'center', fontFamily: 'Almarai_400Regular' },
  conceptsGrid: { gap: 16, alignSelf: 'stretch', flexWrap: 'wrap' },
  conceptCard: {
    flexGrow: 1, flexBasis: 240, minHeight: 160, justifyContent: 'center', gap: 12, padding: 24,
    backgroundColor: T.card, borderRadius: 24, borderWidth: 1, borderColor: T.border,
  },
  conceptBar: { width: 40, height: 4, borderRadius: 4 },
  conceptText: { fontSize: D.conceptText, lineHeight: 44, color: T.text, fontFamily: 'ReadexPro_600SemiBold' },
  tableWrap: { alignSelf: 'stretch', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: T.border },
  tableRow: { alignItems: 'stretch' },
  tableHead: { flex: 1, padding: 12, fontSize: D.tableHead, lineHeight: 28, color: '#FFFFFF', fontFamily: 'ReadexPro_700Bold' },
  tableCell: { flex: 1, padding: 12, fontSize: D.tableCell, lineHeight: 28, color: T.text, fontFamily: 'Almarai_400Regular' },
  flowRow: { alignSelf: 'stretch', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 12 },
  flowNode: {
    minWidth: 110, maxWidth: 220, padding: 16, alignItems: 'center',
    backgroundColor: T.card, borderRadius: 16, borderWidth: 2,
  },
  flowText: { fontSize: D.flowNode, lineHeight: 30, color: T.text, textAlign: 'center', fontFamily: 'ReadexPro_600SemiBold' },
  flowLoop: { alignSelf: 'center', alignItems: 'center', gap: 8, marginTop: 20, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, borderWidth: 2 },
  flowLoopText: { fontSize: D.flowLoop, fontFamily: 'ReadexPro_600SemiBold' },
  quoteMark: { fontSize: D.quoteMark, lineHeight: D.quoteMark, fontFamily: 'ReadexPro_700Bold' },
  quoteText: { fontSize: D.quoteText, lineHeight: 60, color: T.text, fontFamily: 'ReadexPro_600SemiBold' },
  quoteBy: { fontSize: D.quoteBy, lineHeight: 36, marginTop: 24, fontFamily: 'ReadexPro_600SemiBold' },
  headRow: { alignItems: 'center', gap: 12 },
  glyphChip: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 21 },
  title: { flex: 1, fontSize: 31, lineHeight: 48 },
  body: { gap: 12 },
  // Two columns when the slide carries its own figure; untouched otherwise,
  // so every slide without one renders exactly as before.
  splitRow: { alignItems: 'center', gap: 20 },
  splitText: { flex: 1, minWidth: 0 },
  splitFig: { flex: 0.8, alignItems: 'center', gap: 8 },
  splitImg: { width: '100%', height: 340, borderRadius: 12 },
  splitCaption: { fontSize: 13, color: '#7C6A65', textAlign: 'center' },
  splitNote: { fontSize: TYPE.title, lineHeight: 30, color: T.text, textAlign: 'center', marginBottom: SPACE.xs },
  bodyLine: { fontSize: 21, color: T.text, lineHeight: 36 },
  // Addressed to the teacher, not the class: smaller and muted, so from the
  // back of the room it reads as chrome rather than as part of the lesson.
  teacherLedHint: { fontSize: TYPE.body, color: T.muted, lineHeight: 26, marginTop: 6, opacity: 0.85 },
  card: { alignItems: 'center', gap: 14, backgroundColor: T.card, borderRadius: 14, borderWidth: 1, borderColor: T.border, paddingVertical: 15, paddingHorizontal: 16 },
  cardBar: { width: 5, alignSelf: 'stretch', borderRadius: 3 },
  cardText: { flex: 1, fontSize: 21, color: T.text, lineHeight: 34 },
  formulaBox: { backgroundColor: T.card, borderRadius: 16, borderWidth: 1, borderColor: T.border, paddingVertical: 22, paddingHorizontal: 18, alignItems: 'center' },
  formula: { fontSize: 30, color: T.text, textAlign: 'center', lineHeight: 46 },
  codeBadge: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 28, backgroundColor: TIMER_GREEN + '12', borderRadius: 14, borderWidth: 1, borderColor: TIMER_GREEN + '40', padding: 20 },
  codeValue: { fontSize: 48, color: TIMER_GREEN },
});

const makeHeroStyles = (T: DeckTheme) => StyleSheet.create({
  wrap: { flex: 1, minHeight: 420, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 32 },
  textWrap: { alignItems: 'center', maxWidth: 560 },
  title: { fontSize: 34, color: '#fff', textAlign: 'center', lineHeight: 46 },
  subtitle: { fontSize: 16, color: 'rgba(255,255,255,0.85)', textAlign: 'center', marginTop: 12, lineHeight: 24 },
  credit: {
    position: 'absolute',
    bottom: 10,
    left: 16,
    right: 16,
    fontSize: 11,
    color: 'rgba(255,255,255,0.72)',
    textAlign: 'center',
  },
});

// Graph + media slides: the frame is the star, sized for a projector.
const makeMediaStyles = (T: DeckTheme) => StyleSheet.create({
  wrap: { marginTop: 10, gap: 12 },
  cmdRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  cmdPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#0369A1' + '18',
    borderWidth: 1,
    borderColor: '#0369A1' + '45',
  },
  cmdText: { fontSize: 20, color: T.text },
  emptyHint: { fontSize: 14, color: T.muted, lineHeight: 22 },
  frame: {
    width: '100%',
    // 16:9, not a fixed height: a YouTube embed letterboxes itself inside
    // whatever box it is given, so a fixed 460px on a wide projector left a
    // band of dead black under the video. maxWidth keeps it from growing
    // taller than the slide area on very wide screens.
    maxWidth: 900,
    aspectRatio: 16 / 9,
    alignSelf: 'center',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: T.border,
  },
  image: { width: '100%', height: 460, borderRadius: 14, backgroundColor: T.card },
  audioFrame: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 14,
  },
  zoomHint: {
    position: 'absolute', bottom: 10, right: 10,
    width: 34, height: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.55)',
  },
  openBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: T.accent,
    borderRadius: 14,
    paddingVertical: 18,
  },
  openBtnText: { fontSize: TYPE.bodyLg, color: '#fff' },
});

// Sized for projection: options readable from the back of a classroom.
const makeQStyles = (T: DeckTheme) => StyleSheet.create({
  wrap: { marginTop: 8, gap: 14 },
  respondBanner: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, backgroundColor: '#1D4ED8' + '14', borderWidth: 1, borderColor: '#1D4ED8' + '35', alignSelf: 'center' },
  respondText: { fontSize: 14, color: '#1D4ED8' },
  grid: { gap: 12 },
  option: { alignItems: 'center', gap: 14, borderWidth: 2, borderRadius: 16, paddingVertical: 18, paddingHorizontal: 18 },
  letterBadge: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  letterText: { fontSize: 22 },
  optionText: { flex: 1, fontSize: 22, color: T.text, lineHeight: 32 },
  revealBtn: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 12, borderWidth: 1 },
  revealBtnText: { fontSize: TYPE.body },
});

const makePanelStyles = (T: DeckTheme) => StyleSheet.create({
  overlay: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 10 },
  panel: { backgroundColor: T.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 1, borderColor: T.border, paddingHorizontal: 20, paddingTop: 12, maxHeight: 480 },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: T.border, alignSelf: 'center', marginBottom: 16 },
  header: { alignItems: 'center', gap: 8, marginBottom: 16 },
  headerText: { flex: 1, fontSize: 16, color: T.text },
  closeBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  section: { marginBottom: 16 },
  sectionLabel: { fontSize: 11, color: T.accent, fontFamily: 'ReadexPro_600SemiBold', textTransform: 'uppercase', marginBottom: 6 },
  sectionText: { fontSize: 13, color: T.text, lineHeight: 20 },
  bulletQ: { fontSize: 13, color: T.text, lineHeight: 20, marginBottom: 4 },
});

type Sheets = {
  styles: ReturnType<typeof makeStyles>;
  slideStyles: ReturnType<typeof makeSlideStyles>;
  heroStyles: ReturnType<typeof makeHeroStyles>;
  mediaStyles: ReturnType<typeof makeMediaStyles>;
  qStyles: ReturnType<typeof makeQStyles>;
  panelStyles: ReturnType<typeof makePanelStyles>;
};
const sheetCache = new Map<DeckTheme, Sheets>();
/** The six style sheets for a theme, built once per theme — themes are module constants. */
function sheetsFor(T: DeckTheme): Sheets {
  let sheets = sheetCache.get(T);
  if (!sheets) {
    sheets = {
      styles: makeStyles(T), slideStyles: makeSlideStyles(T), heroStyles: makeHeroStyles(T),
      mediaStyles: makeMediaStyles(T), qStyles: makeQStyles(T), panelStyles: makePanelStyles(T),
    };
    sheetCache.set(T, sheets);
  }
  return sheets;
}
