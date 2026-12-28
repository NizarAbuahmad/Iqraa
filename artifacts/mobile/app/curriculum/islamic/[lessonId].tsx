/**
 * One lesson's activities, one after another. Each activity reports its stars once it is done; the best is kept
 * (`recordStars`) and a lower score on a retry never replaces it. «التالي» appears only after the activity is done.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { activitiesForLesson } from '@workspace/curriculum/islamic';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useIslamicProgress } from '@/hooks/useIslamicProgress';
import { getLessonById } from '@/services/knowledgeBase';
import { prefetchIslamicLesson } from '@/services/islamicAudio';
import type { Stars } from '@/services/music/taps';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { ActionButton } from '@/components/music/ActionButton';
import { ClauseLessonView } from '@/components/islamic/ClauseLessonView';
import { LessonClauseView } from '@/components/islamic/LessonClauseView';
import { ClozeView } from '@/components/islamic/ClozeView';
import { OrderView } from '@/components/islamic/OrderView';
import { TYPE } from '@/constants/theme';

export default function IslamicLessonScreen() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { ready, record } = useIslamicProgress();
  const activities = useMemo(() => activitiesForLesson(String(lessonId)), [lessonId]);
  useEffect(() => prefetchIslamicLesson(String(lessonId)), [lessonId]);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const kb = getLessonById(String(lessonId));
  const title = kb ? (lang === 'ar' ? kb.titleAr : kb.titleEn) : t('islamicTitle');
  const back = () => (router.canGoBack() ? router.back() : router.replace('/curriculum/islamic' as never));
  const activity = activities[index];
  // The lesson's title is the answer to «من أي درس هذه الجملة؟», so that question's header stays neutral.
  const headerTitle = activity?.kind === 'clause-lesson' ? t('islamicTitle') : title;
  const finished = index >= activities.length;
  const onDone = (stars: Stars) => {
    if (activity) record(activity.id, stars);
    setDone(true);
  };

  return (
    <CornerFrame title={headerTitle} subtitle={t('islamicTitle')} onBack={back}>
      <View style={{ padding: 16, gap: 16 }}>
        {activities.length === 0 ? (
          <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('islamicEmpty')}</Text>
        ) : !ready ? (
          <ActivityIndicator color={colors.primary} />
        ) : finished ? (
          <View style={{ gap: 16, alignItems: 'center' }}>
            <Ionicons name="checkmark-circle" size={48} color={colors.primary} />
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg }}>{t('islamicLessonDone')}</Text>
            <ActionButton label={t('islamicBackToLessons')} onPress={back} />
          </View>
        ) : (
          <>
            <Text style={{ color: colors.mutedForeground, textAlign: 'center', fontSize: TYPE.caption }}>{t('islamicActivityN', index + 1, activities.length)}</Text>
            <View key={activity!.id}>
              {activity!.kind === 'clause-lesson' ? <ClauseLessonView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'lesson-clause' ? <LessonClauseView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'cloze' ? <ClozeView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'order' ? <OrderView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
            </View>
            {done ? (
              <ActionButton
                label={t('islamicNext')}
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
