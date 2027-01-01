import { TYPE } from '@/constants/theme';
import React, { useEffect, useState } from 'react';
import {
  Pressable, ScrollView,
  StyleSheet, Text, View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Ionicons } from '@expo/vector-icons';
import { getHandoff } from '@/services/handoff';
import { toLatinDigits } from '@/services/latinDigits';
import { apiErrorMessage } from '@/services/apiErrorKey';
import { emailNotSent } from '@/services/emailDelivery';

/** Cooldown between resend taps — enough for the email to plausibly arrive before offering another one. */
const RESEND_COOLDOWN_S = 30;

export default function VerifyEmailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { verifyEmail, resendVerification, changeUnverifiedEmail } = useAuth();
  const { t, isRTL } = useLanguage();
  const params = useLocalSearchParams<{ sendFailed?: string }>();

  // Handed over in memory, not in the route: an email must not be in a web
  // address. Held in state, as changing the address below has to move what this
  // screen says the code went to.
  const [email, setEmail] = useState(() => getHandoff('verify-email'));
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  // Signup tells this screen when the server could not send the code, so the
  // teacher is not left waiting on an email that does not exist.
  const [error, setError] = useState(() => (params.sendFailed === '1' ? t('errEmailNotSent') : ''));
  const [notice, setNotice] = useState('');

  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => setCooldown(s => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const handleVerify = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      // No navigation here, same as the login screen: signing in flips
      // `authChanged` in app/_layout.tsx, which picks the destination. A
      // parent/student lands on the claim screen rather than the tabs, and
      // replacing to the tabs here would flash them past it.
      await verifyEmail(email, code);
    } catch (e: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(apiErrorMessage(e, 'invalidVerificationCode', t));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setNotice('');
    setResending(true);
    try {
      await resendVerification(email);
      setNotice(t('codeResent'));
      setCooldown(RESEND_COOLDOWN_S);
    } catch (e: any) {
      setError(apiErrorMessage(e, 'errResendFailed', t));
    } finally {
      setResending(false);
    }
  };

  const handleChangeEmail = async () => {
    setError('');
    setNotice('');
    setChanging(true);
    try {
      const result = await changeUnverifiedEmail(email, password, newEmail);
      const changed = result.email;
      setEmail(changed);
      if (emailNotSent(result)) setError(t('errEmailNotSent'));
      else setNotice(t('emailChanged', changed));
      // The code that was just sent belongs to the new address, so clear the
      // one typed against the old one rather than leaving it to fail.
      setCode('');
      setEditingEmail(false);
      setNewEmail('');
      setPassword('');
      // Nothing was sent, so there is nothing to wait for: leave resend open.
      setCooldown(emailNotSent(result) ? 0 : RESEND_COOLDOWN_S);
    } catch (e: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(apiErrorMessage(e, 'errChangeEmailFailed', t));
    } finally {
      setChanging(false);
    }
  };

  const canSubmit = /^\d{6}$/.test(code);
  const canChangeEmail = newEmail.includes('@') && password.length > 0;

  return (
    <View
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={() => router.replace('/(auth)/login')}
          style={[styles.back, { alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}
        >
          <Ionicons name={isRTL ? 'arrow-forward' : 'arrow-back'} size={24} color={colors.foreground} />
        </Pressable>

        <Text style={[styles.heading, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold', textAlign: isRTL ? 'right' : 'left' }]}>
          {t('verifyEmailTitle')}
        </Text>
        <Text style={[styles.sub, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
          {t('verifyEmailSubtitle', email)}
        </Text>

        <View style={[styles.card, { backgroundColor: colors.card, borderRadius: colors.radius * 1.5, borderColor: colors.border }]}>
          {error ? (
            <View style={[styles.banner, { backgroundColor: colors.destructive + '18', borderColor: colors.destructive + '44', borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Ionicons name="alert-circle" size={16} color={colors.destructive} />
              <Text style={[styles.bannerText, { color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>{error}</Text>
            </View>
          ) : null}

          {notice ? (
            <View style={[styles.banner, { backgroundColor: colors.primary + '18', borderColor: colors.primary + '44', borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
              <Text style={[styles.bannerText, { color: colors.primary, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>{notice}</Text>
            </View>
          ) : null}

          <Input
            label={t('verificationCode')}
            placeholder={t('verificationCodePlaceholder')}
            value={code}
            onChangeText={text => setCode(toLatinDigits(text).replace(/\D/g, '').slice(0, 6))}
            leftIcon="key-outline"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            isRTL={isRTL}
            autoFocus
          />

          <Button
            label={t('verifyEmailButton')}
            onPress={handleVerify}
            loading={loading}
            disabled={!canSubmit}
            fullWidth
          />

          <Pressable onPress={handleResend} disabled={resending || cooldown > 0} style={styles.resendRow}>
            <Text style={[styles.resendText, { color: cooldown > 0 ? colors.mutedForeground : colors.primary, fontFamily: 'ReadexPro_600SemiBold' }]}>
              {cooldown > 0 ? `${t('resendCode')} (${cooldown}s)` : t('resendCode')}
            </Text>
          </Pressable>
        </View>

        {/*
          The way out of a typo. Without it the address typed at signup is
          final, and a wrong one leaves an account nobody can reach — see
          POST /auth/change-unverified-email, which is why this asks for the
          password rather than taking the new address on trust.
        */}
        {editingEmail ? (
          <View style={[styles.card, { backgroundColor: colors.card, borderRadius: colors.radius * 1.5, borderColor: colors.border }]}>
            <Text style={[styles.changeTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: isRTL ? 'right' : 'left' }]}>
              {t('changeEmailTitle')}
            </Text>

            <Input
              label={t('newEmail')}
              placeholder={t('emailPlaceholder')}
              value={newEmail}
              onChangeText={setNewEmail}
              leftIcon="mail-outline"
              keyboardType="email-address"
              autoComplete="email"
              autoCapitalize="none"
              isRTL={isRTL}
            />

            <Input
              label={t('password')}
              placeholder={t('passwordPlaceholder')}
              hint={t('changeEmailPasswordHint')}
              value={password}
              onChangeText={setPassword}
              leftIcon="lock-closed-outline"
              secureTextEntry
              autoComplete="current-password"
              isRTL={isRTL}
            />

            <Button
              label={t('changeEmailButton')}
              onPress={handleChangeEmail}
              loading={changing}
              disabled={!canChangeEmail}
              fullWidth
            />

            <Pressable
              onPress={() => { setEditingEmail(false); setNewEmail(''); setPassword(''); }}
              style={styles.resendRow}
            >
              <Text style={[styles.resendText, { color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold' }]}>
                {t('cancel')}
              </Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => { setEditingEmail(true); setError(''); setNotice(''); }} style={styles.resendRow}>
            <Text style={[styles.resendText, { color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold' }]}>
              {t('wrongEmail')}
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: 24 },
  back: { marginBottom: 20, width: 40 },
  heading: { fontSize: 26, marginBottom: 6 },
  sub: { fontSize: TYPE.body, lineHeight: 24, marginBottom: 24 },
  card: { padding: 24, borderWidth: 1, marginBottom: 24, gap: 16 },
  banner: { alignItems: 'center', gap: 8, padding: 12, borderWidth: 1 },
  bannerText: { flex: 1, fontSize: TYPE.body, lineHeight: 24 },
  resendRow: { alignItems: 'center', paddingVertical: 8 },
  resendText: { fontSize: 14 },
  changeTitle: { fontSize: 16, marginBottom: 2 },
});
