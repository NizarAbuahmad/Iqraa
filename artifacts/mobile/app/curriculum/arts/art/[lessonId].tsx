/**
 * One art lesson's activities, one after another. Each activity reports its stars once it is done; the best is kept
 * (`recordArtStars`) and a lower score on a retry never replaces it. «التالي» appears only after the activity is done.
 */
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { activitiesForLesson } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useArtProgress } from '@/hooks/useArtProgress';
import { getLessonById } from '@/services/knowledgeBase';
import type { Stars } from '@/services/music/taps';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { LessonAbout } from '@/components/corners/LessonAbout';
import { ActionButton } from '@/components/music/ActionButton';
import { ColourMixView } from '@/components/art/ColourMixView';
import { PickFigureView } from '@/components/art/PickFigureView';
import { SortView } from '@/components/art/SortView';
import { SPACE, TYPE } from '@/constants/theme';

export default function ArtLessonScreen() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { ready, record, progress } = useArtProgress();
  const activities = useMemo(() => activitiesForLesson(String(lessonId)), [lessonId]);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const kb = getLessonById(String(lessonId));
  const title = kb ? (lang === 'ar' ? kb.titleAr : kb.titleEn) : t('artTitle');
  const back = () => (router.canGoBack() ? router.back() : router.replace('/curriculum/arts' as never));
  const activity = activities[index];
  const finished = index >= activities.length;
  const onDone = (stars: Stars) => {
    if (activity) record(activity.id, stars);
    setDone(true);
  };

  return (
    <CornerFrame title={title} subtitle={t('artTitle')} onBack={back}>
      <View style={{ padding: SPACE.lg, gap: SPACE.lg }}>
        {activities.length === 0 ? (
          <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicEmpty')}</Text>
        ) : !ready ? (
          <ActivityIndicator color={colors.primary} />
        ) : finished || !activity ? (
          <View style={{ gap: SPACE.lg, alignItems: 'center' }}>
            <Ionicons name="checkmark-circle" size={48} color={colors.primary} />
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg }}>{t('musicLessonDone')}</Text>
            <ActionButton label={t('musicBackToLessons')} onPress={back} />
          </View>
        ) : (
          <>
            <LessonAbout lessonId={String(lessonId)} defaultOpen={!activities.some(a => progress.stars[a.id] !== undefined)} />
            <Text style={{ color: colors.mutedForeground, textAlign: 'center', fontSize: TYPE.caption }}>{t('musicActivityN', index + 1, activities.length)}</Text>
            <View key={activity.id}>
              {activity.kind === 'pick-figure' ? <PickFigureView key={activity.id} activity={activity} onDone={onDone} /> : null}
              {activity.kind === 'colour-mix' ? <ColourMixView key={activity.id} activity={activity} onDone={onDone} /> : null}
              {activity.kind === 'sort' ? <SortView key={activity.id} activity={activity} onDone={onDone} /> : null}
            </View>
            {done ? (
              <ActionButton
                label={t('musicNext')}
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
