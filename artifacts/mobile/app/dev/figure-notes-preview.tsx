/**
 * THROWAWAY PREVIEW — never merge this branch.
 *
 * Opens the real presenter (`ai-tools/classroom/presentation`) on a Grade 10
 * physics deck built offline from the curriculum, with every DRAFT figure note
 * treated as approved IN MEMORY ONLY. `notes.json` is not touched: a note that
 * is still `draft` there stays hidden everywhere else in the app.
 *
 * Why it exists: no note is approved yet, so no real deck shows one. This lets
 * the figure explanations, the teacher notes and the PDF/PowerPoint exports be
 * looked at before the physics teacher has reviewed anything.
 *
 * No sign-in, no API: `/dev/*` is exempt from the sign-in redirects
 * (`_layout.tsx`), and the deck is built on the device by `buildLessonDeck` /
 * `buildRevisionDeck`. Dev only: it renders nothing in a production build
 * unless `EXPO_PUBLIC_FIGURE_NOTES_PREVIEW=1`.
 *
 * Run: `pnpm run dev:mobile:web`, then open `/dev/figure-notes-preview`.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import PresentationScreen from '../ai-tools/classroom/presentation';
import { figuresForLesson } from '@/services/bookFigures';
import { bookFigureUri } from '@/services/bookFigureUri';
import { NOTES_FILES, figureNoteReader } from '@/services/bookFigureNotes';
import { setPendingClassroomActivity } from '@/services/classroomStore';
import { KB_LESSONS } from '@/services/knowledgeBase';
import { buildLessonDeck, buildRevisionDeck } from '@/services/lessonSlides';
import { revisionUnitsFromLessons } from '@/services/revisionScope';

/** Every drafted note read as approved; a `skip` stays a skip. Memory only. */
const PREVIEW_READER = figureNoteReader(
  NOTES_FILES.map(file => ({
    sourceId: file.sourceId,
    notes: Object.fromEntries(
      Object.entries(file.notes).map(([key, entry]) => [
        key,
        entry.status === 'skip' ? entry : { ...entry, status: 'approved' as const },
      ]),
    ),
  })),
);

const LESSONS = KB_LESSONS.filter(l => l.id.startsWith('kbl-phys-s') && figuresForLesson(l.id).length > 0);

/** `kbl-phys-s1-nccd-u1_l2` → unit `s1-u1`, its lessons in book order. */
const UNITS = (() => {
  const by = new Map<string, string[]>();
  for (const l of LESSONS) {
    const m = /^kbl-phys-(s\d)-nccd-(u\d+)_l\d+$/.exec(l.id);
    if (!m) continue;
    const key = `${m[1]}-${m[2]}`;
    by.set(key, [...(by.get(key) ?? []), l.id]);
  }
  return [...by].map(([key, ids]) => ({ key, ids }));
})();

type Choice = { kind: 'lesson' | 'unit'; id: string; isAr: boolean };

function buildDeck(choice: Choice) {
  const { isAr } = choice;
  const subject = isAr ? 'الفيزياء' : 'Physics';
  const grade = isAr ? 'الصف العاشر' : 'Grade 10';
  if (choice.kind === 'lesson') {
    const lesson = LESSONS.find(l => l.id === choice.id)!;
    return buildLessonDeck(isAr ? lesson.titleAr : lesson.titleEn, isAr, {
      lesson, figureUri: bookFigureUri, figureNote: PREVIEW_READER, subject, grade,
    });
  }
  const ids = UNITS.find(u => u.key === choice.id)!.ids;
  return buildRevisionDeck(isAr, {
    units: revisionUnitsFromLessons(ids, isAr ? 'ar' : 'en'),
    phrase: isAr ? 'مراجعة الوحدة' : 'Unit revision',
    plan: null, figureUri: bookFigureUri, figureNote: PREVIEW_READER, subject, grade,
  });
}

export default function FigureNotesPreview() {
  const [isAr, setIsAr] = useState(true);
  const [choice, setChoice] = useState<Choice | null>(null);
  const open = (kind: Choice['kind'], id: string) => {
    const c = { kind, id, isAr };
    // The presenter reads this store once, on mount — set it before it mounts.
    setPendingClassroomActivity(buildDeck(c));
    setChoice(c);
  };
  const rows = useMemo(() => LESSONS.map(l => ({ l, n: figuresForLesson(l.id).length })), []);

  if (!__DEV__ && process.env.EXPO_PUBLIC_FIGURE_NOTES_PREVIEW !== '1') {
    return <View style={styles.page}><Text style={styles.note}>Not available in this build.</Text></View>;
  }
  if (choice) {
    return (
      <View style={{ flex: 1 }}>
        <PresentationScreen key={`${choice.kind}-${choice.id}-${choice.isAr}`} />
        <Pressable style={styles.back} onPress={() => setChoice(null)} accessibilityRole="button">
          <Text style={styles.backText}>{choice.isAr ? '← الدروس' : '← Lessons'}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Figure notes preview</Text>
      <Text style={styles.note}>
        Grade 10 physics decks built offline. Every drafted figure note is shown as if approved; nothing is saved, and
        the real notes files are untouched. Three drafts still carry the «[تحقّق]» marker in their teacher note.
      </Text>
      <View style={styles.row}>
        <Pressable style={[styles.chip, isAr && styles.chipOn]} onPress={() => setIsAr(true)}><Text style={[styles.chipText, isAr && styles.chipTextOn]}>العربية</Text></Pressable>
        <Pressable style={[styles.chip, !isAr && styles.chipOn]} onPress={() => setIsAr(false)}><Text style={[styles.chipText, !isAr && styles.chipTextOn]}>English</Text></Pressable>
      </View>
      <Text style={styles.h2}>Lesson decks</Text>
      {rows.map(({ l, n }) => (
        <Pressable key={l.id} style={styles.card} onPress={() => open('lesson', l.id)} accessibilityRole="button">
          <Text style={styles.cardTitle}>{isAr ? l.titleAr : l.titleEn}</Text>
          <Text style={styles.cardMeta}>{l.id} · {n} figures</Text>
        </Pressable>
      ))}
      <Text style={styles.h2}>Unit revision decks (a figure beside the text)</Text>
      {UNITS.map(u => (
        <Pressable key={u.key} style={styles.card} onPress={() => open('unit', u.key)} accessibilityRole="button">
          <Text style={styles.cardTitle}>{u.key}</Text>
          <Text style={styles.cardMeta}>{u.ids.length} lessons</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 20, gap: 10, maxWidth: 720, width: '100%', alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '700', color: '#081B3A' },
  h2: { fontSize: 17, fontWeight: '700', color: '#081B3A', marginTop: 12 },
  note: { fontSize: 14, color: '#475569', lineHeight: 21 },
  row: { flexDirection: 'row', gap: 8 },
  chip: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  chipOn: { backgroundColor: '#081B3A', borderColor: '#081B3A' },
  chipText: { fontSize: 15, color: '#081B3A' },
  chipTextOn: { color: '#FFFFFF' },
  card: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 14, backgroundColor: '#F8FAFC' },
  cardTitle: { fontSize: 16, fontWeight: '600', color: '#081B3A' },
  cardMeta: { fontSize: 13, color: '#64748B', marginTop: 2 },
  back: { position: 'absolute', top: 10, left: 10, backgroundColor: '#081B3AE6', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  backText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});
