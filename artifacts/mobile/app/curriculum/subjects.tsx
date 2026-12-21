import { TYPE } from '@/constants/theme';
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { isTeacherRole, useAuth } from '@/context/AuthContext';
import { openExternal } from '@/services/externalLinks';
import {
  Book,
  getBooksForSubjectGrade,
  getLessonsForUnit,
  getSemesterLabel,
  getUnitsForBook,
} from '@/services/curriculumData';
import { linkedEditionYear } from '@/services/nccdEdition';
import { readableOn } from '@/services/readableColor';
import { BackButton } from '@/components/ui/BackButton';
import { NationalBookBanner } from '@/components/ui/NationalBookBanner';

function DownloadChip({ label, url, icon, color }: {
  label: string; url: string; icon: 'download-outline' | 'school-outline' | 'clipboard-outline'; color: string;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        // `openExternal`, not `Linking.openURL`: on react-native-web the latter
        // replaces the running app in the same tab, so downloading a book threw
        // away wherever the reader was. That file documents the same failure.
        void openExternal(url);
      }}
      style={({ pressed }) => [
        styles.downloadChip,
        { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Ionicons name={icon} size={16} color={color} />
      <Text style={[styles.downloadChipText, { color: colors.foreground, fontFamily: 'Almarai_400Regular' }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function SubjectsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const { user } = useAuth();
  const { gradeId, gradeName, subjectId, subjectName, subjectColor } = useLocalSearchParams<{
    gradeId: string; gradeName: string;
    subjectId: string; subjectName: string; subjectColor: string;
  }>();

  const books: Book[] = getBooksForSubjectGrade(
    subjectId ?? '',
    gradeId ?? '',
    user?.role,
  ).slice().sort((a, b) => (a.semester ?? 99) - (b.semester ?? 99));

  // Math/Chem/Finlit have one book per semester, so "Semester 1" alone tells
  // them apart. English has several different books (different school
  // tracks — Commerce, Agriculture, Hospitality, Industrial — all Ministry of
  // Education books, see `nationalBook.ts`) that all happen to be Semester 1. Showing "Semester 1" on every card there
  // would make four cards read identically. Fall back to the book's own
  // title whenever more than one book on this screen shares a semester.
  const semesterCounts = new Map<number, number>();
  for (const b of books) {
    const s = b.semester ?? -1;
    semesterCounts.set(s, (semesterCounts.get(s) ?? 0) + 1);
  }

  // Subject colours are picked for hue; `colorFill` carries white header text,
  // `color` is text and tints on cards — each adjusted to stay legible.
  const colorFill = readableOn(subjectColor ?? colors.hero, '#FFFFFF');
  const color = readableOn(subjectColor ?? colors.primary, colors.card);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.hero, { backgroundColor: colorFill, paddingTop: insets.top + 12 }]}>
        <BackButton color="#fff" style={[styles.backBtn, { alignSelf: isRTL ? 'flex-end' : 'flex-start' }]} />
        <View style={[styles.heroContent, { alignItems: isRTL ? 'flex-end' : 'flex-start' }]}>
          <Text style={[styles.heroGrade, { color: 'rgba(255,255,255,0.95)', fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
            {t('jordanCurriculum')} · {gradeName}
          </Text>
          <Text style={[styles.heroTitle, { color: '#fff', fontFamily: 'ReadexPro_700Bold', textAlign: isRTL ? 'right' : 'left' }]}>
            {subjectName}
          </Text>
          <Text style={[styles.heroSub, { color: 'rgba(255,255,255,0.95)', fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
            {t('selectSemester')}
          </Text>
          <NationalBookBanner subjectId={subjectId} color="#fff" />
        </View>
      </View>

      <FlatList
        data={books}
        keyExtractor={b => b.id}
        contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 14 }}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="calendar-outline" size={40} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold' }]}>
              {t('noSemesters')}
            </Text>
            <Text style={[styles.emptyText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: 'center' }]}>
              {t('noBooksDesc', subjectName ?? '', gradeName ?? '')}
            </Text>
          </View>
        }
        renderItem={({ item: book }) => {
          // The teacher guide is teacher-only — `catalog.ts` says «Hidden from
          // students» on the field itself. It rendered to everyone on the
          // strength of a comment here claiming `UserRole` has no 'student';
          // it has had one since student accounts went live, and `/curriculum`
          // is on the non-teacher allowlist, so students were being handed the
          // answers-and-notes edition of their own book.
          const guideUrl = isTeacherRole(user?.role) ? book.guidePdfUrl : undefined;
          const units = getUnitsForBook(book.id);
          const lessonCount = units.reduce((n, u) => n + getLessonsForUnit(u.id).length, 0);
          const semesterLabel = getSemesterLabel(book, lang);
          const semesterNum = book.semester;
          const hasSameSemesterSiblings = (semesterCounts.get(book.semester ?? -1) ?? 0) > 1;
          const bookName = lang === 'ar' ? (book.titleAr || book.title) : book.title;
          const cardTitle = hasSameSemesterSiblings ? bookName : semesterLabel;
          const cardMeta = hasSameSemesterSiblings
            ? `${semesterLabel} · ${t('unitsAndLessons', units.length, lessonCount)}`
            : t('unitsAndLessons', units.length, lessonCount);

          return (
            <View style={{ gap: 8 }}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push({
                  pathname: '/curriculum/lessons',
                  params: {
                    bookId: book.id,
                    bookTitle: book.title,
                    bookTitleAr: book.titleAr,
                    subjectColor: color,
                    semesterLabel: cardTitle,
                  },
                });
              }}
              style={({ pressed }) => [
                styles.semesterCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderRadius: colors.radius,
                  opacity: pressed ? 0.85 : 1,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <View style={[styles.semesterBadge, { backgroundColor: colorFill }]}>
                <Text style={[styles.semesterBadgeText, { fontFamily: 'ReadexPro_700Bold' }]}>
                  {semesterNum ?? '•'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.semesterTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: isRTL ? 'right' : 'left' }]}>
                  {cardTitle}
                </Text>
                <Text style={[styles.semesterMeta, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
                  {cardMeta}
                </Text>
              </View>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
            </Pressable>

            {/* The printed book teachers actually hold — NCCD PDFs, or the
                book's own hosted copy when NCCD doesn't publish it (then
                downloadNote replaces the NCCD source line). */}
            {(book.pdfUrl || guideUrl || book.activityPdfUrl) && (
              <View style={{ gap: 4, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
                <View style={[styles.downloadRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {book.pdfUrl && (
                    <DownloadChip label={t('downloadBook')} url={book.pdfUrl} icon="download-outline" color={color} />
                  )}
                  {guideUrl && (
                    <DownloadChip label={t('downloadTeacherGuide')} url={guideUrl} icon="school-outline" color={color} />
                  )}
                  {book.activityPdfUrl && (
                    <DownloadChip label={t('downloadActivityBook')} url={book.activityPdfUrl} icon="clipboard-outline" color={color} />
                  )}
                </View>
                <Text style={[styles.downloadNote, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
                  {(lang === 'ar' ? book.downloadNoteAr : book.downloadNote)
                    ?? book.downloadNote
                    ?? t('downloadSourceNccd', linkedEditionYear(book.pdfUrl ?? guideUrl ?? book.activityPdfUrl))}
                </Text>
              </View>
            )}
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 14 },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  heroContent: { gap: 4 },
  heroGrade: { fontSize: TYPE.body, lineHeight: 24 },
  heroTitle: { fontSize: 28 },
  heroSub: { fontSize: TYPE.body, lineHeight: 24, marginTop: 6 },
  semesterCard: { alignItems: 'center', padding: 18, borderWidth: 1, gap: 14 },
  semesterBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  semesterBadgeText: { fontSize: 20, color: '#fff' },
  semesterTitle: { fontSize: TYPE.bodyLg, marginBottom: 4 },
  semesterMeta: { fontSize: TYPE.body, lineHeight: 24 },
  downloadRow: { gap: 8, flexWrap: 'wrap' },
  downloadChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 7,
    borderWidth: 1, borderRadius: 20,
  },
  downloadChipText: { fontSize: 13, lineHeight: 21 },
  downloadNote: { fontSize: 11, lineHeight: 18, paddingHorizontal: 2 },
  empty: { alignItems: 'center', paddingTop: 60, gap: 10 },
  emptyTitle: { fontSize: 18 },
  emptyText: { fontSize: TYPE.body, lineHeight: 24 },
});
