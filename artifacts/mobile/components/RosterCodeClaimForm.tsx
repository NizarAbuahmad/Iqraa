/**
 * The code `Input` + roster name-chip picker, shared by every screen that
 * claims a roster code (`join-class.tsx`, `claim-required.tsx`). Presentational
 * only — pairs with `hooks/useJoinCodeLookup.ts` for the actual lookup state.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Input } from '@/components/ui/Input';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import type { JoinRosterEntry } from '@/services/roster';
import { normalizeClaimCode, type JoinCodeState } from '@/services/claimCodeGate';
import type { TranslationKey } from '@/services/i18n';

export interface RosterCodeClaimFormProps {
  code: string;
  onChangeCode: (text: string) => void;
  roster: JoinRosterEntry[] | null;
  className: string;
  studentId: string;
  onSelectStudent: (id: string) => void;
  /** What the lookup made of the code — see hooks/useJoinCodeLookup.ts. */
  state: JoinCodeState;
  /** Also picks the hint under the code field: a student has no child's teacher to ask.
   *  A name already claimed by a student account blocks another student — one account per child — but not a second parent. */
  userRole: string | undefined;
  /** The joiner is being asked to confirm `pickedName`; the chips give way to the question. */
  confirming?: boolean;
  pickedName?: string;
  onChangeMind?: () => void;
  colors: any;
  isRTL: boolean;
  t: (key: TranslationKey, ...args: any[]) => string;
}

export function RosterCodeClaimForm({
  code,
  onChangeCode,
  roster,
  className,
  studentId,
  onSelectStudent,
  state,
  userRole,
  confirming,
  pickedName,
  onChangeMind,
  colors,
  isRTL,
  t,
}: RosterCodeClaimFormProps) {
  return (
    <>
      <Input
        label={t('classCode')}
        placeholder={t('classCodePlaceholder')}
        hint={t(userRole === 'student' ? 'classCodeHintStudent' : 'classCodeHint')}
        value={code}
        // Normalised as typed, not just uppercased: a dash or space off the
        // whiteboard counted as a character, so the lookup fired on five real
        // ones — see normalizeClaimCode.
        onChangeText={text => onChangeCode(normalizeClaimCode(text))}
        leftIcon="key-outline"
        autoCapitalize="characters"
        isRTL={isRTL}
      />

      {/*
        Only a whole-class join code needs this: it names no student of its
        own, so the joiner says which name on the roster is theirs. A
        per-student claim code 404s the lookup and this never appears.

        A name is listed even when it cannot be picked, so a parent who finds
        their child greyed out sees that the name is there and has been claimed,
        instead of wondering whether the class code is wrong. `taken` is a
        student account on it (blocks a student), `guardianTaken` a parent
        account (blocks a parent); each kind of account may sit on a name
        alongside the other. A second parent gets in with the child's own code.
      */}
      {confirming && pickedName ? (
        <View style={[styles.notice, { borderColor: colors.primary, backgroundColor: colors.primary + '10', gap: 8 }]}>
          <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 16, textAlign: isRTL ? 'right' : 'left' }}>
            {pickedName}
          </Text>
          <Text style={[styles.noticeText, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
            {t(userRole === 'student' ? 'joinConfirmStudent' : 'joinConfirmParent', pickedName)}
          </Text>
          <Pressable onPress={onChangeMind} hitSlop={8} accessibilityRole="button">
            <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_500Medium', fontSize: 13, textAlign: isRTL ? 'right' : 'left' }}>
              {t('joinConfirmChange')}
            </Text>
          </Pressable>
        </View>
      ) : roster && roster.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Text style={[styles.pickLabel, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: isRTL ? 'right' : 'left' }]}>
            {className ? t('joinPickYourNameFor', className) : t('joinPickYourName')}
          </Text>
          <View style={[styles.nameChips, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {roster.map(entry => {
              // The name is listed either way, so the person looking for their
              // own child can see it exists; whether they may pick it depends on
              // which kind of account is already on it.
              const blocked = userRole === 'student' ? entry.taken : !!entry.guardianTaken;
              const picked = entry.id === studentId;
              return (
                <Pressable
                  key={entry.id}
                  onPress={() => { if (!blocked) onSelectStudent(entry.id); }}
                  disabled={blocked}
                  accessibilityRole="button"
                  aria-selected={picked}
                  aria-disabled={blocked}
                  style={[
                    styles.nameChip,
                    {
                      borderColor: picked ? colors.primary : colors.controlBorder,
                      backgroundColor: picked ? colors.selected : 'transparent',
                      opacity: blocked ? 0.45 : 1,
                    },
                  ]}
                >
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4 }}>
                    {picked ? <Ionicons name="checkmark" size={16} color={colors.primary} /> : null}
                    <Text style={{ color: picked ? colors.primary : colors.foreground, fontFamily: picked ? 'ReadexPro_700Bold' : 'ReadexPro_500Medium', fontSize: 14 }}>
                      {entry.displayName}
                    </Text>
                  </View>
                  {blocked ? (
                    <Text style={{ color: picked ? colors.foreground : colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 10, lineHeight: 16 }}>
                      {t('joinNameTaken')}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/*
        Why there is no picker, when there is no picker. Both of these used to
        render as nothing at all next to an enabled Continue button, so the
        only feedback the joiner got was the server's refusal after pressing
        it — and in the empty-class case that refusal asked them to pick from
        a list that does not exist yet.
      */}
      {state === 'empty-class' ? (
        <View style={[styles.notice, { borderColor: colors.border, backgroundColor: colors.muted }]}>
          <Text style={[styles.noticeText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
            {className ? t('claimEmptyClassFor', className) : t('claimEmptyClass')}
          </Text>
        </View>
      ) : null}

      {/*
        An exam's share code typed where a class code goes. Nothing can be
        claimed with it (Continue stays off); the exam itself is one tap away.
        /take is a public route, so this works for a signed-in student who has
        not claimed a class yet, and for someone with no account at all.
      */}
      {state === 'exam-code' ? (
        <View style={[styles.notice, { borderColor: colors.primary, backgroundColor: colors.primary + '10', gap: 8 }]}>
          <Text style={[styles.noticeText, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
            {t('claimExamCodeNotice')}
          </Text>
          <Pressable
            onPress={() => router.push(`/take/${normalizeClaimCode(code)}` as never)}
            accessibilityRole="button"
            style={[styles.openExam, { backgroundColor: colors.primary }]}
          >
            <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }}>{t('claimExamCodeOpen')}</Text>
          </Pressable>
        </View>
      ) : null}

      {state === 'error' ? (
        <View style={[styles.notice, { borderColor: colors.border, backgroundColor: colors.muted }]}>
          <Text style={[styles.noticeText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
            {t('claimLookupFailed')}
          </Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  notice: { borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 12 },
  noticeText: { fontSize: TYPE.body, lineHeight: 24 },
  openExam: { alignSelf: 'flex-start', paddingHorizontal: SPACE.xl, paddingVertical: SPACE.md, borderRadius: RADIUS.sm, minHeight: SPACE.hero, justifyContent: 'center' },
  pickLabel: { fontSize: 13 },
  nameChips: { flexWrap: 'wrap', gap: 8 },
  nameChip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
});
