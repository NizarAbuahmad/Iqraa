/**
 * «ورقة المفردات» — pick today's English words and print a word search or a missing-letters page with its key,
 * for the last five minutes of the lesson. The words come from the hub's book lists
 * (`@workspace/curriculum/englishHub`) or are typed; the page is built on the device (`services/vocabSheet.ts`),
 * no model involved.
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { ENGLISH_HUB_GRADES, ENGLISH_HUB_LESSONS, hubLesson } from '@workspace/curriculum/englishHub';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { SPACE, TYPE } from '@/constants/theme';
import { conceptOf } from '@/constants/icons';
import { ToolHeader } from '@/components/ui/ToolHeader';
import { Button } from '@/components/ui/Button';
import { PickerField } from '@/components/ui/PickerField';
import { ChipGroup } from '@/components/generator/ChipGroup';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { buildVocabSheetHTML } from '@/services/exportHtml';
import { exportAsPDF } from '@/services/share';
import { exportFilename } from '@/services/exportFilename';
import {
  fitsSheet, MAX_SHEET_WORDS, MIN_SHEET_WORDS, parseCustomWords, usableWords, type SheetWord,
} from '@/services/vocabSheet';

/** Grade 7 has no word list yet, so its teacher types the words. */
const GRADES = [...ENGLISH_HUB_GRADES, 7].sort((a, b) => a - b);
/** From this grade the word search also runs diagonally. */
const DIAGONAL_FROM_GRADE = 4;
/** Words ticked when a lesson is opened. */
const PRESELECTED = 8;

const lessonsFor = (grade: number) => ENGLISH_HUB_LESSONS.filter(l => l.grade === grade && !l.grammarOnly);
const firstWords = (lessonId: string | undefined) =>
  new Set((hubLesson(lessonId ?? '')?.words ?? []).map(w => w.en).filter(fitsSheet).slice(0, PRESELECTED));
/** Unicode first-strong isolate: an English title keeps its own order inside an Arabic line. */
const isolate = (s: string) => `${String.fromCodePoint(0x2068)}${s}${String.fromCodePoint(0x2069)}`;

export default function VocabSheetScreen() {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const topPad = insets.top + (insets.top === 0 ? 16 : 0);
  const params = useLocalSearchParams<{ lessonId?: string }>();
  const accent = conceptOf('vocab-sheet').color;
  const align = isRTL ? 'right' : 'left';

  const carried = hubLesson(params.lessonId ?? '');
  const [grade, setGrade] = useState(carried?.grade ?? GRADES[0]!);
  const [lessonId, setLessonId] = useState(carried?.id ?? lessonsFor(carried?.grade ?? GRADES[0]!)[0]?.id);
  const [picked, setPicked] = useState(() => firstWords(lessonId));
  const [custom, setCustom] = useState('');
  const [kindIdx, setKindIdx] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const lessons = lessonsFor(grade);
  const lesson = lessons.find(l => l.id === lessonId);
  // Unit 0 is a book's opening word list, not a numbered unit.
  const lessonLabels = lessons.map(l => `${l.unitNumber ? `${l.unitNumber}. ` : ''}${lang === 'en' ? l.title : l.titleAr}`);

  const chosen: SheetWord[] = [
    ...(lesson?.words ?? []).filter(w => picked.has(w.en)),
    ...parseCustomWords(custom).map(en => ({ en, ar: '' })),
  ];
  const words = usableWords(chosen);
  const ready = words.length >= MIN_SHEET_WORDS;

  const chooseLesson = (id: string | undefined) => {
    setLessonId(id ?? '');
    setPicked(firstWords(id));
  };

  const print = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const title = lesson ? `${t('toolVocabSheetTitle')} - ${isolate(lesson.title)}` : t('toolVocabSheetTitle');
      const html = buildVocabSheetHTML(
        words,
        { kind: kindIdx === 0 ? 'search' : 'letters', diagonal: grade >= DIAGONAL_FROM_GRADE, seed: 1 },
        title,
        lang !== 'en',
      );
      await exportAsPDF(html, exportFilename(title, '', 'vocabulary'));
    } catch (e) {
      console.warn('Vocabulary sheet export failed', e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: SPACE.page + SPACE.xl, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        keyboardShouldPersistTaps="handled"
      >
        <ToolHeader
          topPad={topPad}
          isRTL={isRTL}
          title={t('toolVocabSheetTitle')}
          subtitle={t('toolVocabSheetDesc')}
          concept="vocab-sheet"
          sourceBadge={false}
        />

        <View style={styles.body}>
          <ChipGroup
            label={t('grade')}
            options={GRADES.map(g => ({ id: String(g), label: String(g) }))}
            selected={new Set([String(grade)])}
            onToggle={id => {
              setGrade(Number(id));
              chooseLesson(lessonsFor(Number(id))[0]?.id);
            }}
            single
            accent={accent}
          />

          {lesson ? (
            <>
              <PickerField
                label={t('vsLesson')}
                value={lessonLabels[lessons.indexOf(lesson)]!}
                options={lessonLabels}
                onChange={i => chooseLesson(lessons[i]!.id)}
                colors={colors}
                isRTL={isRTL}
                accent={accent}
              />
              <ChipGroup
                label={t('vsWords')}
                options={lesson.words.map(w => ({
                  id: w.en,
                  label: w.en,
                  // A phrase too long for the grid would drop off the page unseen.
                  disabled: !fitsSheet(w.en) || (!picked.has(w.en) && words.length >= MAX_SHEET_WORDS),
                }))}
                selected={picked}
                onToggle={en => setPicked(prev => {
                  const next = new Set(prev);
                  if (!next.delete(en)) next.add(en);
                  return next;
                })}
                accent={accent}
              />
            </>
          ) : (
            <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('vsNoList')}</Text>
          )}

          <View>
            <Text style={[styles.label, { color: colors.foreground, textAlign: align }]}>{t('vsOwnWords')}</Text>
            <TextInput
              value={custom}
              onChangeText={setCustom}
              multiline
              autoCapitalize="none"
              accessibilityLabel={t('vsOwnWords')}
              style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.controlBorder, borderRadius: colors.radius }]}
            />
          </View>

          <SegmentedControl label={t('vsKind')} options={[t('vsSearch'), t('vsLetters')]} index={kindIdx} onChange={setKindIdx} accent={accent} />

          {chosen.length > words.length && words.length === MAX_SHEET_WORDS ? (
            <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('vsMax')}</Text>
          ) : null}
          {!ready ? (
            <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('vsNeedMore')}</Text>
          ) : (
            // Latin words inside an Arabic screen: keep their own direction.
            <Text style={[styles.preview, { color: colors.foreground }]}>{words.map(w => w.en).join('  •  ')}</Text>
          )}
          {failed ? (
            <Text style={[styles.note, { color: colors.destructive, textAlign: align }]}>{t('vsPrintFailed')}</Text>
          ) : null}

          <Button label={t('vsPrint')} onPress={print} disabled={!ready} loading={busy} fill={accent} fullWidth />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: SPACE.xl, gap: SPACE.lg },
  label: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption, marginBottom: SPACE.sm },
  input: { borderWidth: 1, minHeight: 96, padding: SPACE.md, textAlign: 'left', writingDirection: 'ltr', textAlignVertical: 'top', fontFamily: 'Almarai_400Regular', fontSize: TYPE.body },
  preview: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 26, textAlign: 'center', writingDirection: 'ltr' },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
});
