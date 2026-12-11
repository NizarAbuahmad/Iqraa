import { TYPE } from '@/constants/theme';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { goBack } from '@/services/navigation';

/**
 * What a student sees on a lesson page that the mastery lock holds shut. One
 * piece, used by the lesson page and the summary screen, so a locked lesson
 * says the same thing wherever a deep link or the back stack lands on it.
 * `awaiting`: the blocking quiz is handed in and waits for the teacher.
 */
export function LessonLockedView({ awaiting }: { awaiting: boolean }) {
  const colors = useColors();
  const { t } = useLanguage();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>
      <Ionicons name="lock-closed" size={40} color={colors.mutedForeground} />
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, textAlign: 'center' }}>
        {t(awaiting ? 'masteryAwaitingTitle' : 'masteryLockedTitle')}
      </Text>
      <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 22, textAlign: 'center' }}>
        {t(awaiting ? 'masteryAwaitingBody' : 'masteryLockedBody')}
      </Text>
      <Pressable
        onPress={() => router.replace('/my-exams' as never)}
        style={{ backgroundColor: colors.primary, paddingHorizontal: 22, paddingVertical: 12, borderRadius: colors.radius }}
      >
        <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
          {t('masteryGoToExams')}
        </Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => goBack()} hitSlop={10}>
        <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption }}>{t('masteryClose')}</Text>
      </Pressable>
    </View>
  );
}
