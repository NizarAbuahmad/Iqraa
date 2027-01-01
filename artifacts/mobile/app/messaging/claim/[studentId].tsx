/**
 * Teacher-side: mint a class code for one student, and message any parent
 * already linked to them.
 *
 * Reuses GET /messaging/contacts (services/messaging.ts's getTeacherContacts)
 * rather than a new one-student endpoint — a teacher's own roster is small
 * enough that filtering client-side isn't worth a new backend route.
 */
import { TYPE } from '@/constants/theme';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RosterError, generateClaimCode, getClaimCode, reissueLoginCode, unlinkAccount } from '@/services/roster';
import { getHandoff } from '@/services/handoff';
import { formatLoginCode } from '@/services/loginCode';
import { getTeacherContacts, startThread, type ChatRole } from '@/services/messaging';
import { apiErrorMessage } from '@/services/apiErrorKey';
import { copyToClipboard, shareAsText } from '@/services/share.ts';
import { composeClaimCodeMessage } from '@/services/claimCodeMessage.ts';
import { PROD_ORIGIN } from '@/services/siteOrigin.ts';
import { confirm } from '@/services/confirm.ts';
import { useStudentAccountsEnabled } from '@/services/features';
import { Avatar } from '@/components/ui/Avatar';
import { Toast } from '@/components/ui/Toast';
import { AR_LATIN } from '@/services/dateLabels';
import { BackButton } from '@/components/ui/BackButton';

interface Guardian {
  userId: string;
  firstName: string;
  lastName: string;
  role: ChatRole;
}

interface ClaimCodeData {
  code: { value: string; expiresAt: string } | null;
  guardians: Guardian[];
}

const CLAIM_CODE_STALE_MS = 60_000;
function claimCodeQueryKey(studentId: string) {
  return ['claimCode', studentId] as const;
}

export default function ClaimCodeScreen() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const studentName = getHandoff(`student-name:${studentId}`);
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  // The entry point in classes/[id]/index.tsx is hidden while this is false, but a
  // deep link, a back gesture or a stale history entry can still land here.
  const studentAccounts = useStudentAccountsEnabled();

  const queryClient = useQueryClient();
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [startingUserId, setStartingUserId] = useState<string | null>(null);
  const [unlinkingUserId, setUnlinkingUserId] = useState<string | null>(null);
  const [reissuingUserId, setReissuingUserId] = useState<string | null>(null);
  // The new login code, held on screen only: the server keeps a hash and will
  // never show it again, so this is the one chance to hand it over.
  const [reissued, setReissued] = useState<{ name: string; code: string } | null>(null);

  const {
    data,
    isLoading: loading,
    isError: loadFailed,
    error: loadErrorRaw,
  } = useQuery({
    queryKey: claimCodeQueryKey(studentId),
    queryFn: async (): Promise<ClaimCodeData> => {
      // The code first: without it, re-opening this screen showed an empty
      // card whose only button silently replaced the code already shared.
      const [existing, byStudent] = await Promise.all([
        getClaimCode(studentId),
        getTeacherContacts(),
      ]);
      const code =
        existing.claimCode && existing.claimCodeExpiresAt
          ? { value: existing.claimCode, expiresAt: existing.claimCodeExpiresAt }
          : null;
      const mine = byStudent.find(s => s.studentId === studentId);
      return { code, guardians: mine?.contacts ?? [] };
    },
    // Nothing to fetch when no account can redeem a code — and asking would
    // just 403. The screen renders its own explanation instead.
    enabled: !!studentId && studentAccounts,
    staleTime: CLAIM_CODE_STALE_MS,
  });
  const code = data?.code ?? null;
  const guardians = data?.guardians ?? [];
  const loadError = loadFailed ? apiErrorMessage(loadErrorRaw, 'messagingLoadError', t) : '';

  const handleGenerate = async () => {
    if (!studentId) return;
    // Replacing a live code breaks it for whoever already has it, so say so
    // first. `confirm` rather than Alert.alert: Alert's handlers never fire on
    // react-native web, which is the build teachers are demoed on.
    if (code) {
      const ok = await confirm({
        title: t('messagingRegenerateWarnTitle'),
        message: t('messagingRegenerateWarnBody'),
        confirmLabel: t('messagingRegenerateConfirm'),
        cancelLabel: t('cancel'),
        destructive: true,
      });
      if (!ok) return;
    }
    setGenerating(true);
    try {
      const result = await generateClaimCode(studentId);
      queryClient.setQueryData<ClaimCodeData>(claimCodeQueryKey(studentId), prev => ({
        code: { value: result.claimCode, expiresAt: result.claimCodeExpiresAt },
        guardians: prev?.guardians ?? [],
      }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError(apiErrorMessage(e, 'messagingLoadError', t));
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!code) return;
    await copyToClipboard(code.value);
    setToast(t('messagingCodeCopied'));
  };

  const handleShare = async () => {
    if (!code) return;
    const message = composeClaimCodeMessage(
      {
        studentName: studentName ?? '',
        code: code.value,
        expiresOn: expiresLabel,
        // Always the live site: the parent opens this on their own phone, so the
        // teacher's localhost (or a native build with no window) is never right.
        origin: PROD_ORIGIN,
        fieldLabel: t('classCode'),
      },
      lang === 'ar',
    );
    const outcome = await shareAsText(message, t('messagingClaimCodeTitle'));
    setToast(outcome !== 'copied' ? t('messagingCodeShared') : t('copiedToClipboard'));
  };

  const onUnlink = async (guardian: Guardian) => {
    const ok = await confirm({
      title: `${t('unlinkAccount')} — ${guardian.firstName} ${guardian.lastName}`,
      message: t('unlinkAccountConfirm'),
      confirmLabel: t('unlinkAccount'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok || !studentId) return;
    setUnlinkingUserId(guardian.userId);
    try {
      await unlinkAccount(studentId, guardian.userId);
      queryClient.setQueryData<ClaimCodeData>(claimCodeQueryKey(studentId), prev =>
        prev ? { ...prev, guardians: prev.guardians.filter(g => g.userId !== guardian.userId) } : prev,
      );
    } catch (e) {
      setError(apiErrorMessage(e, 'messagingLoadError', t));
    } finally {
      setUnlinkingUserId(null);
    }
  };

  const onReissue = async (g: Guardian) => {
    const ok = await confirm({
      title: `${t('reissueLoginCode')} — ${g.firstName} ${g.lastName}`,
      message: t('reissueLoginCodeConfirm'),
      confirmLabel: t('reissueLoginCode'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok || !studentId) return;
    setReissuingUserId(g.userId);
    setError('');
    setReissued(null);
    try {
      const { loginCode } = await reissueLoginCode(studentId, g.userId);
      setReissued({ name: `${g.firstName} ${g.lastName}`.trim(), code: formatLoginCode(loginCode) });
    } catch (e) {
      // 409: this account has its own email and password — it can reset itself.
      setError(t(e instanceof RosterError && e.code === 'not_a_code_account' ? 'reissueNotCodeAccount' : 'reissueLoginCodeFailed'));
    } finally {
      setReissuingUserId(null);
    }
  };

  const openGuardian = async (userId: string) => {
    setStartingUserId(userId);
    try {
      const thread = await startThread(userId);
      router.push(`/messaging/${thread.id}`);
    } catch (e) {
      setError(apiErrorMessage(e, 'messagingSendError', t));
    } finally {
      setStartingUserId(null);
    }
  };

  const topPad = insets.top + (insets.top === 0 ? 12 : 0);
  const align = isRTL ? 'right' : 'left';
  const expiresLabel = code ? new Date(code.expiresAt).toLocaleDateString(lang === 'ar' ? AR_LATIN : undefined) : '';
  // An action error (generate/unlink/message) takes priority over a stale
  // load error — it's the more recent thing the teacher is looking at.
  const displayError = error || loadError;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.header, { paddingTop: topPad, backgroundColor: colors.card, borderBottomColor: colors.border, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <BackButton color={colors.foreground} />
        <Text style={[styles.headerTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]} numberOfLines={1}>
          {studentName ?? ''}
        </Text>
      </View>

      <View style={{ padding: 20, gap: 20 }}>
        {!studentAccounts ? (
          /* The entry points to this screen are hidden when the flag is off,
             but the route stays reachable — a bookmark, a typed URL, a stale
             back-stack. Explain rather than offer a button that would 403.
             The server refusal is the boundary; this is only courtesy. */
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
            <Text style={[styles.cardTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}>
              {t('messagingStudentAccountsOffTitle')}
            </Text>
            <Text style={[styles.cardDesc, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
              {t('messagingStudentAccountsOffBody')}
            </Text>
          </View>
        ) : (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
          <Text style={[styles.cardTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}>
            {t('messagingClaimCodeTitle')}
          </Text>
          <Text style={[styles.cardDesc, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
            {t('messagingClaimCodeDesc')}
          </Text>

          {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 12 }} /> : null}

          {!loading && code ? (
            <>
              <View style={[styles.codeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Text style={[styles.codeText, { color: colors.primary, fontFamily: 'ReadexPro_700Bold' }]}>{code.value}</Text>
                <Pressable onPress={handleCopy} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('messagingCopyCode')}>
                  <Ionicons name="copy-outline" size={20} color={colors.mutedForeground} />
                </Pressable>
              </View>
              <Text style={[styles.expiresText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                {t('messagingCodeExpires')}: {expiresLabel}
              </Text>
            </>
          ) : null}

          {!loading && !code ? (
            <Text style={[styles.expiresText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
              {t('messagingNoCodeYet')}
            </Text>
          ) : null}

          {/* Sharing is the primary action once a code exists; minting is the
              rare, destructive one and reads as such. Before this screen knew
              about existing codes, the destructive action was the only one. */}
          {!loading && code ? (
            <Pressable
              onPress={handleShare}
              style={[styles.generateBtn, { backgroundColor: colors.primary, borderRadius: colors.radius }]}
            >
              <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }}>
                {t('messagingShareCode')}
              </Text>
            </Pressable>
          ) : null}

          {!loading ? (
            <Pressable
              onPress={handleGenerate}
              disabled={generating}
              style={
                code
                  ? styles.regenerateBtn
                  : [styles.generateBtn, { backgroundColor: colors.primary, borderRadius: colors.radius }]
              }
            >
              {generating ? (
                <ActivityIndicator color={code ? colors.mutedForeground : colors.primaryForeground} />
              ) : (
                <Text
                  style={
                    code
                      ? { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: 'center' }
                      : { color: colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14 }
                  }
                >
                  {code ? t('messagingRegenerateCode') : t('messagingCreateCode')}
                </Text>
              )}
            </Pressable>
          ) : null}
        </View>
        )}

        {/* Suppressed with the rest: "linked accounts — none yet" implies an
            account could turn up, when nothing in this build can create one. */}
        <View style={studentAccounts ? undefined : { display: 'none' }}>
          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}>
            {t('messagingGuardiansTitle')}
          </Text>
          {loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 12 }} />
          ) : guardians.length === 0 ? (
            <Text style={[styles.emptyGuardians, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
              {t('messagingNoGuardiansYet')}
            </Text>
          ) : (
            <View style={{ gap: 8, marginTop: 10 }}>
              {guardians.map(g => (
                <View
                  key={g.userId}
                  style={[styles.guardianRow, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                >
                  <Avatar firstName={g.firstName} lastName={g.lastName} size={36} colors={colors} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.guardianName, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]} numberOfLines={1}>
                      {g.firstName} {g.lastName}
                    </Text>
                    <Text style={[styles.guardianRole, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                      {g.role === 'student' ? t('roleStudent') : t('roleParent')}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => openGuardian(g.userId)}
                    disabled={startingUserId === g.userId}
                    style={[styles.messageBtn, { backgroundColor: colors.secondary, borderRadius: 14 }]}
                  >
                    {startingUserId === g.userId ? (
                      <ActivityIndicator color={colors.primary} size="small" />
                    ) : (
                      <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_500Medium', fontSize: 12 }}>
                        {t('messagingMessageAction')}
                      </Text>
                    )}
                  </Pressable>
                  {/* The undo for a wrong claim. It belongs on this screen and
                      not the roster row because this is the only place the
                      linked accounts are named — a roster row shows a child,
                      and "unlink" there could not say *whom*. Matters more now
                      that one code is shared with a whole class: somebody
                      eventually picks the wrong name, and until this existed a
                      roster link could only be created, never removed. */}
                  {/* For an account with no email: the teacher who vouched for the
                      link is its only way back in. */}
                  <Pressable
                    onPress={() => { void onReissue(g); }}
                    disabled={reissuingUserId === g.userId}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t('reissueLoginCode')}
                  >
                    {reissuingUserId === g.userId ? (
                      <ActivityIndicator color={colors.primary} size="small" />
                    ) : (
                      <Ionicons name="key-outline" size={20} color={colors.primary} />
                    )}
                  </Pressable>
                  <Pressable onPress={() => { void onUnlink(g); }} disabled={unlinkingUserId === g.userId} hitSlop={10}>
                    {unlinkingUserId === g.userId ? (
                      <ActivityIndicator color={colors.destructive} size="small" />
                    ) : (
                      <Ionicons name="close-circle-outline" size={20} color={colors.destructive} />
                    )}
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>

        {reissued ? (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.primary, borderRadius: colors.radius }]}>
            <Text style={[styles.cardTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}>
              {t('reissueLoginCodeResult', reissued.name)}
            </Text>
            <View style={[styles.codeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Text selectable style={[styles.codeText, { color: colors.primary, fontFamily: 'ReadexPro_700Bold', writingDirection: 'ltr' }]}>{reissued.code}</Text>
              <Pressable
                onPress={async () => { await copyToClipboard(reissued.code); setToast(t('messagingCodeCopied')); }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('messagingCopyCode')}
              >
                <Ionicons name="copy-outline" size={20} color={colors.mutedForeground} />
              </Pressable>
            </View>
            <Text style={[styles.expiresText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
              {t('reissueLoginCodeNote')}
            </Text>
          </View>
        ) : null}

        {displayError ? (
          <Text style={[styles.errorText, { color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: align }]}>{displayError}</Text>
        ) : null}
      </View>

      <Toast visible={!!toast} message={toast} onHide={() => setToast('')} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 12, alignItems: 'center', gap: 10, borderBottomWidth: 1 },
  headerTitle: { fontSize: 16, flex: 1 },
  card: { padding: 18, borderWidth: 1, gap: 6 },
  cardTitle: { fontSize: TYPE.body },
  cardDesc: { fontSize: TYPE.body, lineHeight: 24, marginBottom: 4 },
  codeRow: { alignItems: 'center', gap: 10, marginTop: 8 },
  codeText: { fontSize: 24, letterSpacing: 3 },
  expiresText: { fontSize: 13, lineHeight: 21 },
  regenerateBtn: { marginTop: 4, paddingVertical: 8 },
  generateBtn: { marginTop: 12, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: TYPE.body },
  emptyGuardians: { fontSize: TYPE.body, lineHeight: 24, marginTop: 8 },
  guardianRow: { padding: 12, gap: 10, borderWidth: 1, alignItems: 'center' },
  guardianName: { fontSize: 14 },
  guardianRole: { fontSize: 11, lineHeight: 18, marginTop: 1 },
  messageBtn: { paddingHorizontal: 12, paddingVertical: 7, minWidth: 64, alignItems: 'center' },
  errorText: { fontSize: 13, lineHeight: 21 },
});
