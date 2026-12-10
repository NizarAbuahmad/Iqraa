/**
 * The frame of the teacher's «ملاحظات المدير» screens (/manager-notes…): a brand band and
 * a back button, then the content. The teacher's side of reviews; managers use ManagerPage.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLightStatusBar } from '@/hooks/useLightStatusBar';
import { useManagerText } from '@/components/school/ManagerPage';
import { Band } from '@/components/ui/Band';
import { BackButton } from '@/components/ui/BackButton';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { SPACE, TYPE } from '@/constants/theme';

const ON_BAND = '#FFFFFF';

export function TeacherNotesPage({ title, children }: { title: string; children: React.ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isRTL } = useManagerText();
  useLightStatusBar();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: SPACE.hero }}>
        <Band color={colors.hero} motif="leaf" style={{ paddingTop: insets.top + SPACE.xl, paddingHorizontal: SPACE.xl, paddingBottom: SPACE.xl }}>
          <View style={styles.column}>
            <BackButton color={ON_BAND} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start', marginBottom: SPACE.sm }} />
            <Text style={{ color: ON_BAND, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
          </View>
        </Band>
        <View style={[styles.column, { padding: SPACE.xl, gap: SPACE.xl }]}>{children}</View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
});
