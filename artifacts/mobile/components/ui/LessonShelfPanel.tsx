import { TYPE } from '@/constants/theme';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { ExternalResource, ExternalResourceKind } from '@workspace/curriculum';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { isTeacherRole, useAuth } from '@/context/AuthContext';
import { openExternal } from '@/services/externalLinks';
import {
  askAboutResourceHandoff,
  buildLessonShelf,
  externalUsePolicy,
  type ShelfGroup,
} from '@/services/lessonShelf';
import { displayTitle, kindLabel, type SupportResource } from '@/services/mathSupportResources';
import type { TranslationKey } from '@/services/i18n';
import { IQRA_CHAT_ENABLED } from '@/services/features';

const EXTERNAL_KIND_KEY: Record<ExternalResourceKind, TranslationKey> = {
  text: 'extKindText',
  audio: 'extKindAudio',
  image: 'extKindImage',
  simulation: 'extKindSimulation',
  video: 'extKindVideo',
};

type Props = {
  lessonId: string;
  /** The subject colour the rest of the lesson page is themed with. */
  accent: string;
};

/**
 * What the library holds for this lesson.
 *
 * The rest of the lesson page is what the curriculum says. This is what is on
 * file: eight worksheets and two question banks on الدائرة, by name, by author.
 * Until the two source catalogs were merged the app could not have drawn this
 * — every past paper and every practice sheet shared one `quiz` type, so
 * "three worksheets and two past papers" was not a sentence the data could say.
 *
 * **It does not claim to hand over the PDFs.** They are gitignored and not
 * shipped, so the only honest action on a row is to take it to chat, which
 * already grounds its reply on these titles. Saying so once, under the header,
 * is better than a download button that fails.
 *
 * That reasoning is also why the bank half is teacher-only. Its rows push
 * `/(tabs)/iqra`, which is not on the non-teacher allowlist — so a student who
 * tapped one was bounced by the root guard all the way out to `/notifications`,
 * losing the lesson they were reading. A guard on the row would have left a
 * list that looks tappable and does nothing; the whole half is dead weight for
 * someone who cannot reach chat and cannot be handed the file either.
 */
export function LessonShelfPanel({ lessonId, accent }: Props) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const { user } = useAuth();
  // Its rows' only action is «اسأل إقرأ», so while the chat is off
  // (`IQRA_CHAT_ENABLED`) a teacher sees what a student sees.
  const showBank = isTeacherRole(user?.role) && IQRA_CHAT_ENABLED;
  const [showSemester, setShowSemester] = useState(false);

  const shelf = useMemo(
    () => buildLessonShelf(lessonId, lang as 'ar' | 'en'),
    [lessonId, lang],
  );

  if (!shelf) return null;

  // Named so the toggle and the header add up on screen: the pill counts the
  // whole shelf, the unit heading counts what is listed, and this counts what
  // is behind the fold. 11 + 24 = 35, visibly.
  const semesterCount = shelf.semester.reduce((n, g) => n + g.items.length, 0);

  // What the pill and the empty state may claim. For a student the bank is not
  // rendered, so counting it would promise 35 files on a shelf showing one.
  const bankTotal = showBank ? shelf.total : 0;

  // The hand-off carries the lesson AND the tapped document, because chat pins
  // retrieval on both. Passing only the message left the reply to be grounded
  // by keyword search, which is how tapping a worksheet on this lesson could
  // come back answering about the lesson chat happened to have selected.
  const ask = (r: SupportResource) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: '/(tabs)/iqra',
      params: {
        ...askAboutResourceHandoff(r, shelf, lang as 'ar' | 'en'),
        subjectColor: accent,
        // Per tap, so asking about the same file twice is not a no-op.
        askId: String(Date.now()),
      },
    } as any);
  };

  const row = (r: SupportResource) => (
    <Pressable
      key={r.id}
      onPress={() => ask(r)}
      accessibilityRole="button"
      accessibilityLabel={`${displayTitle(r)} — ${t('shelfAsk')}`}
      style={[
        styles.row,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderRadius: colors.radius,
          flexDirection: isRTL ? 'row-reverse' : 'row',
        },
      ]}
    >
      <View style={[styles.kindPill, { backgroundColor: accent + '15', borderColor: accent + '30' }]}>
        <Text style={[styles.kindText, { color: accent, fontFamily: 'ReadexPro_500Medium' }]}>
          {kindLabel(r.kind, lang as 'ar' | 'en')}
        </Text>
      </View>
      <View style={styles.rowBody}>
        <Text
          numberOfLines={2}
          style={[styles.rowTitle, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}
        >
          {displayTitle(r)}
        </Text>
        {r.authorAr ? (
          <Text
            numberOfLines={1}
            style={[styles.rowAuthor, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}
          >
            {lang === 'ar' ? `أ. ${r.authorAr}` : r.authorAr}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.mutedForeground} />
    </Pressable>
  );

  const groups = (list: ShelfGroup[]) =>
    list.map(g => <View key={g.kind} style={styles.group}>{g.items.map(row)}</View>);

  /**
   * A curated third-party resource.
   *
   * Different from a bank row in the one way that matters: this opens. Bank
   * documents are gitignored PDFs the app cannot hand over, so their only
   * honest action is to take the title to chat; these are links under licences
   * that permit them being followed.
   *
   * The credit renders on every row rather than being summarised into a count
   * the way `referenceOnly` is. Every licence represented here requires
   * attribution wherever the material appears, and a count cannot satisfy
   * that — it has to be the actual string, next to the actual thing.
   */
  const externalRow = (r: ExternalResource) => {
    const policy = externalUsePolicy(r);
    return (
      <Pressable
        key={r.id}
        onPress={() => { void openExternal(r.sourceUrl); }}
        accessibilityRole="link"
        accessibilityLabel={`${lang === 'ar' ? r.titleAr : r.titleEn} — ${r.attribution}`}
        style={[
          styles.row,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderRadius: colors.radius,
            flexDirection: isRTL ? 'row-reverse' : 'row',
          },
        ]}
      >
        <View style={[styles.kindPill, { backgroundColor: accent + '15', borderColor: accent + '30' }]}>
          <Text style={[styles.kindText, { color: accent, fontFamily: 'ReadexPro_500Medium' }]}>
            {t(EXTERNAL_KIND_KEY[r.kind])}
          </Text>
        </View>
        <View style={styles.rowBody}>
          <Text
            numberOfLines={2}
            style={[styles.rowTitle, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}
          >
            {lang === 'ar' ? r.titleAr : r.titleEn}
          </Text>
          <Text
            numberOfLines={2}
            style={[styles.rowAuthor, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}
          >
            {r.attribution}
          </Text>
          {/* Says what a teacher may do with it, because "openly licensed"
              covers both "reprint this in a worksheet" and "show it, never
              copy it", and the difference is the teacher's to respect. */}
          {policy !== 'quotable' ? (
            <Text
              style={[styles.rowAuthor, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}
            >
              {t(policy === 'link-only' ? 'shelfLinkOnly' : policy === 'embed-only' ? 'shelfEmbedOnly' : 'shelfNoReprint')}
            </Text>
          ) : null}
        </View>
        <Ionicons name="open-outline" size={16} color={colors.mutedForeground} />
      </Pressable>
    );
  };

  return (
    <View style={styles.section}>
      <View style={[styles.sectionHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Ionicons name="library-outline" size={16} color={accent} />
        <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold' }]}>
          {t('shelfTitle')}
        </Text>
        {bankTotal > 0 ? (
          <View style={[styles.countPill, { backgroundColor: accent + '15' }]}>
            <Text style={[styles.countText, { color: accent, fontFamily: 'ReadexPro_600SemiBold' }]}>
              {t('shelfCount', bankTotal)}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={[styles.sectionBody, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {/* External resources are counted separately from `total`, so the
            empty state has to ask about both — a lesson whose only material is
            a curated public-domain passage is not an empty shelf. */}
        {bankTotal === 0 && shelf.external.length === 0 ? (
          <Text style={[styles.note, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
            {t('shelfEmpty')}
          </Text>
        ) : (
          <>
            {shelf.external.length > 0 ? (
              <>
                <Text style={[styles.groupLabel, { color: accent, fontFamily: 'ReadexPro_600SemiBold', textAlign: isRTL ? 'right' : 'left' }]}>
                  {t('shelfExternal', shelf.external.length)}
                </Text>
                <View style={styles.group}>{shelf.external.map(externalRow)}</View>
              </>
            ) : null}

            {/* Both notes are about the bank: "we hold these but cannot hand
                you the PDF", and how many are a named teacher's own work.
                Neither is true of the external list above — those are links
                that do open, under licences that permit it — so a lesson
                carrying only external material must not show either. */}
            {bankTotal > 0 ? (
              <>
                <Text style={[styles.note, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
                  {t('shelfNotInApp')}
                </Text>
                {shelf.referenceOnly > 0 ? (
                  <Text style={[styles.note, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
                    {t('shelfReferenceOnly', shelf.referenceOnly)}
                  </Text>
                ) : null}
              </>
            ) : null}

            {showBank && shelf.unit.length > 0 ? (
              <>
                <Text style={[styles.groupLabel, { color: accent, fontFamily: 'ReadexPro_600SemiBold', textAlign: isRTL ? 'right' : 'left' }]}>
                  {t('shelfUnitScoped', shelf.unit.reduce((n, g) => n + g.items.length, 0))}
                </Text>
                {groups(shelf.unit)}
              </>
            ) : null}

            {/* Semester-wide material is collapsed by default. It is the same
                twenty-odd files on every lesson in the semester — real, but it
                would bury the handful that are about this lesson. */}
            {showBank && shelf.semester.length > 0 ? (
              <>
                <Pressable
                  onPress={() => setShowSemester(v => !v)}
                  accessibilityRole="button"
                  style={[styles.toggle, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                >
                  <Ionicons
                    name={showSemester ? 'chevron-down' : isRTL ? 'chevron-back' : 'chevron-forward'}
                    size={14}
                    color={colors.mutedForeground}
                  />
                  <Text style={[styles.toggleText, { color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium' }]}>
                    {showSemester
                      ? t('shelfHideSemester', semesterCount)
                      : t('shelfShowSemester', semesterCount)}
                  </Text>
                </Pressable>
                {showSemester ? groups(shelf.semester) : null}
              </>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 20 },
  sectionHeader: { alignItems: 'center', gap: 6, marginBottom: 10 },
  sectionTitle: { fontSize: TYPE.body },
  countPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  countText: { fontSize: 11 },
  sectionBody: { padding: 16, borderWidth: 1, borderRadius: 12, gap: 8 },
  note: { fontSize: 13, lineHeight: 20 },
  groupLabel: { fontSize: 13, marginTop: 6 },
  group: { gap: 8 },
  row: { alignItems: 'center', gap: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontSize: TYPE.body, lineHeight: 24 },
  rowAuthor: { fontSize: 11, lineHeight: 18 },
  kindPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
  kindText: { fontSize: 11 },
  toggle: { alignItems: 'center', gap: 6, paddingVertical: 8, marginTop: 4 },
  toggleText: { fontSize: 13 },
});
