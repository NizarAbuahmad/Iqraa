/**
 * «مدرستي» — a teacher joins their school with its code, waits for a manager's
 * approval, and can leave (spec 2026-12-04-school-manager-design.md §2, §4). The
 * disclosure is shown BEFORE the code is entered: it is the teacher's informed
 * consent, not decoration.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useMySchool } from '@/hooks/useMySchool';
import { askToJoin, leaveSchool, withdrawJoin } from '@/services/school';
import { cleanSchoolCode, isCompleteSchoolCode } from '@/services/schoolCodeInput';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { BackButton } from '@/components/ui/BackButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { SPACE, TYPE } from '@/constants/theme';
import { ICON } from '@/constants/icons';

const SEES_AR = 'سيرى مدير المدرسة: عدد ما تنشره من امتحانات وواجبات، والمواد التي وصلت لطلابك، وما ترسله له للمراجعة. ويستطيع أن يكتب لك تقييمًا داخليًا تحتفظ به المدرسة، ولا تراه أنت إلا بعد اعتماده.';
const NOT_AR = 'لن يرى: أسماء طلابك أو علاماتهم، ولا مسوداتك.';
const SEES_EN = 'Your school manager will see: how many exams and homework you publish, the materials that reached your students, and what you send for review. They can also write an internal appraisal of you, which the school keeps; you see it only once it is finalised.';
const NOT_EN = "They won't see: your students' names or marks, or your drafts.";

export default function MySchoolScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isRTL, lang } = useLanguage();
  const ar = lang === 'ar';
  const { data, loading, error: loadError, reload } = useMySchool();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);

  const align = isRTL ? 'right' : 'left';
  const body = { color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align } as const;
  const caption = { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: align } as const;

  const run = async (fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await reload();
      return true;
    } catch (e) {
      setError(schoolErrorMessage(e, lang));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const disclosure = (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
        <Ionicons name="eye-outline" size={ICON.lg} color={colors.primary} />
        <Text style={[body, { flex: 1 }]}>{ar ? SEES_AR : SEES_EN}</Text>
      </View>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
        <Ionicons name="eye-off-outline" size={ICON.lg} color={colors.mutedForeground} />
        <Text style={[body, { flex: 1 }]}>{ar ? NOT_AR : NOT_EN}</Text>
      </View>
    </View>
  );

  const button = (label: string, onPress: () => void, opts: { disabled?: boolean; danger?: boolean } = {}) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={busy || opts.disabled}
      style={[
        styles.button,
        {
          borderRadius: colors.radius,
          backgroundColor: opts.danger ? 'transparent' : colors.primary,
          borderColor: opts.danger ? colors.destructive : colors.primary,
          opacity: busy || opts.disabled ? 0.5 : 1,
        },
      ]}
    >
      <Text style={{ color: opts.danger ? colors.destructive : colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
        {label}
      </Text>
    </Pressable>
  );

  let content: React.ReactNode;
  if (loading && !data) {
    content = <ActivityIndicator color={colors.primary} />;
  } else if (!data && loadError) {
    content = (
      <>
        <Text style={[body, { color: colors.destructive }]}>{schoolErrorMessage(loadError, lang)}</Text>
        {button(ar ? 'إعادة المحاولة' : 'Try again', () => void reload())}
      </>
    );
  } else if (data?.school) {
    content = (
      <>
        <Text style={[body, { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg }]}>{data.school.name}</Text>
        {disclosure}
        {/* No unread count: there is no device-local «seen» marker for reviews, and a server one needs a migration. */}
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={ar ? 'ملاحظات المدير' : 'Manager notes'}
          onPress={() => router.push('/manager-notes' as any)}
          style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', minHeight: 44 }]}
        >
          <Text style={[body, { flex: 1 }]}>{ar ? 'ملاحظات المدير' : 'Manager notes'}</Text>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />
        </PressableScale>
        {data.managesSchoolIds.includes(data.school.id) &&
          button(ar ? 'إدارة المدرسة' : 'Manage school', () => router.push('/manage-school' as any))}
        {confirmLeave ? (
          <>
            <Text style={caption}>
              {ar
                ? 'ستبقى المراجعات التي أُرسلت سابقًا والتقييمات التي كتبها المدير عنك لدى المدرسة. هل تريد المغادرة؟'
                : 'Reviews already sent and appraisals the manager wrote about you stay with the school. Leave?'}
            </Text>
            {button(
              ar ? 'نعم، غادر المدرسة' : 'Yes, leave the school',
              () => void run(leaveSchool).then(ok => ok && setConfirmLeave(false)),
              { danger: true },
            )}
            {button(ar ? 'تراجع' : 'Cancel', () => setConfirmLeave(false))}
          </>
        ) : (
          button(ar ? 'مغادرة المدرسة' : 'Leave school', () => setConfirmLeave(true), { danger: true })
        )}
      </>
    );
  } else if (data?.pending) {
    content = (
      <>
        <Text style={[body, { fontFamily: 'ReadexPro_600SemiBold' }]}>{data.pending.schoolName}</Text>
        <Text style={body}>{ar ? 'بانتظار موافقة المدير.' : 'Waiting for the school manager to approve.'}</Text>
        {disclosure}
        {button(ar ? 'إلغاء الطلب' : 'Cancel request', () => void run(withdrawJoin), { danger: true })}
      </>
    );
  } else {
    content = (
      <>
        <Text style={body}>
          {ar ? 'اطلب رمز المدرسة من مديرك، ثم أدخله هنا.' : 'Ask your school manager for the school code, then enter it here.'}
        </Text>
        {disclosure}
        <TextInput
          value={code}
          onChangeText={v => setCode(cleanSchoolCode(v))}
          placeholder={ar ? 'رمز المدرسة' : 'School code'}
          placeholderTextColor={colors.mutedForeground}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel={ar ? 'رمز المدرسة' : 'School code'}
          style={[styles.input, { borderColor: colors.border, borderRadius: colors.radius, color: colors.foreground }]}
        />
        {button(ar ? 'انضم إلى مدرستك' : 'Join your school', () => void run(() => askToJoin(code)).then(ok => ok && setCode('')), {
          disabled: !isCompleteSchoolCode(code),
        })}
      </>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 48, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}>
        <View style={{ paddingTop: insets.top + 20, paddingHorizontal: 20, gap: 8 }}>
          <BackButton color={colors.foreground} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start' }} />
          <Text style={[body, { fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title }]}>{ar ? 'مدرستي' : 'My school'}</Text>
        </View>
        <View style={{ margin: 20, gap: SPACE.md }}>
          {content}
          {!!error && <Text style={[body, { color: colors.destructive }]}>{error}</Text>}
          {!!loadError && !!data && <Text style={[body, { color: colors.destructive }]}>{schoolErrorMessage(loadError, lang)}</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACE.md, borderWidth: 1, gap: SPACE.md },
  button: { paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1.5, alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: SPACE.md, fontSize: TYPE.title, letterSpacing: 4, textAlign: 'center', fontFamily: 'ReadexPro_600SemiBold' },
});
