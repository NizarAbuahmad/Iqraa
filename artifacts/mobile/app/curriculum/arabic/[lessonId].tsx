/**
 * One lesson's activities, one after another. Each activity reports its stars once it is done; the best is kept
 * (`recordStars`) and a lower score on a retry never replaces it. «التالي» appears only after the activity is done.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { activitiesForLesson } from '@workspace/curriculum/arabic';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useArabicProgress } from '@/hooks/useArabicProgress';
import { getLessonById } from '@/services/knowledgeBase';
import { prefetchArabicLesson } from '@/services/arabicAudio';
import type { Stars } from '@/services/music/taps';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { ActionButton } from '@/components/music/ActionButton';
import { LetterFindView } from '@/components/arabic/LetterFindView';
import { PositionView } from '@/components/arabic/PositionView';
import { SyllableView } from '@/components/arabic/SyllableView';
import { WordPickView } from '@/components/arabic/WordPickView';
import { ShaddaView } from '@/components/arabic/ShaddaView';
import { RuleView } from '@/components/arabic/RuleView';
import { TYPE } from '@/constants/theme';

export default function ArabicLessonScreen() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { ready, record } = useArabicProgress();
  const activities = useMemo(() => activitiesForLesson(String(lessonId)), [lessonId]);
  useEffect(() => prefetchArabicLesson(String(lessonId)), [lessonId]);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const kb = getLessonById(String(lessonId));
  const title = kb ? (lang === 'ar' ? kb.titleAr : kb.titleEn) : t('arabicTitle');
  const back = () => (router.canGoBack() ? router.back() : router.replace('/curriculum/arabic' as never));
  const activity = activities[index];
  const finished = index >= activities.length;
  const onDone = (stars: Stars) => {
    if (activity) record(activity.id, stars);
    setDone(true);
  };

  return (
    <CornerFrame title={title} subtitle={t('arabicTitle')} onBack={back}>
      <View style={{ padding: 16, gap: 16 }}>
        {activities.length === 0 ? (
          <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('arabicEmpty')}</Text>
        ) : !ready ? (
          <ActivityIndicator color={colors.primary} />
        ) : finished ? (
          <View style={{ gap: 16, alignItems: 'center' }}>
            <Ionicons name="checkmark-circle" size={48} color={colors.primary} />
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg }}>{t('arabicLessonDone')}</Text>
            <ActionButton label={t('arabicBackToLessons')} onPress={back} />
          </View>
        ) : (
          <>
            <Text style={{ color: colors.mutedForeground, textAlign: 'center', fontSize: TYPE.caption }}>{t('arabicActivityN', index + 1, activities.length)}</Text>
            <View key={activity!.id}>
              {activity!.kind === 'letter-find' ? <LetterFindView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'position' ? <PositionView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'syllable' ? <SyllableView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'word-pick' ? <WordPickView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'shadda-pick' ? <ShaddaView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'rule-pick' ? <RuleView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
            </View>
            {done ? (
              <ActionButton
                label={t('arabicNext')}
                onPress={() => {
                  setIndex(i => i + 1);
                  setDone(false);
                }}
              />
            ) : null}
          </>
        )}
      </View>
    </CornerFrame>
  );
}
