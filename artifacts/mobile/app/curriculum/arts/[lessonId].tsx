/**
 * One lesson's activities, one after another. Each activity reports its stars
 * once it is done; the best is kept (`recordStars`) and a lower score on a
 * retry never replaces it. «التالي» appears only after the activity is done.
 */
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { activitiesForLesson } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useMusicProgress } from '@/hooks/useMusicProgress';
import { getLessonById } from '@/services/knowledgeBase';
import type { Stars } from '@/services/music/taps';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { ActionButton } from '@/components/music/ActionButton';
import { MeterIdView } from '@/components/music/MeterIdView';
import { RhythmEchoView } from '@/components/music/RhythmEchoView';
import { RhythmReadView } from '@/components/music/RhythmReadView';
import { SoundContrastView } from '@/components/music/SoundContrastView';
import { StaffReadView } from '@/components/music/StaffReadView';
import { StressView } from '@/components/music/StressView';
import { TwoLineView } from '@/components/music/TwoLineView';
import { TYPE } from '@/constants/theme';

export default function MusicLessonScreen() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { progress, ready, record, setLatency, clearLatency } = useMusicProgress();
  const activities = useMemo(() => activitiesForLesson(String(lessonId)), [lessonId]);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const kb = getLessonById(String(lessonId));
  const title = kb ? (lang === 'ar' ? kb.titleAr : kb.titleEn) : t('musicTitle');
  const back = () => (router.canGoBack() ? router.back() : router.replace('/curriculum/arts' as never));
  const activity = activities[index];
  const finished = index >= activities.length;
  const onDone = (stars: Stars) => {
    if (activity) record(activity.id, stars);
    setDone(true);
  };

  return (
    <CornerFrame title={title} subtitle={t('musicTitle')} onBack={back}>
      <View style={{ padding: 16, gap: 16 }}>
        {activities.length === 0 ? (
          <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicEmpty')}</Text>
        ) : !ready ? (
          <ActivityIndicator color={colors.primary} />
        ) : finished ? (
          <View style={{ gap: 16, alignItems: 'center' }}>
            <Ionicons name="checkmark-circle" size={48} color={colors.primary} />
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg }}>{t('musicLessonDone')}</Text>
            <ActionButton label={t('musicBackToLessons')} onPress={back} />
          </View>
        ) : (
          <>
            <Text style={{ color: colors.mutedForeground, textAlign: 'center', fontSize: TYPE.caption }}>{t('musicActivityN', index + 1, activities.length)}</Text>
            <View key={activity!.id}>
              {activity!.kind === 'meter-id' ? <MeterIdView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'rhythm-read' ? <RhythmReadView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'sound-contrast' ? <SoundContrastView key={activity!.id} activity={activity!} demo={index === 0} onDone={onDone} /> : null}
              {activity!.kind === 'staff-read' ? <StaffReadView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'stress-id' ? <StressView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'two-line-read' ? <TwoLineView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'rhythm-echo' ? (
                <RhythmEchoView key={activity!.id} activity={activity!} latencyMs={progress.latencyMs} onCalibrated={setLatency} onRecalibrate={clearLatency} onDone={onDone} />
              ) : null}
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
