import { TYPE } from '@/constants/theme';
import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { AuthBrandPanel, useAuthLayout } from '@/components/ui/AuthBrandPanel';
import { AuthModeSwitch } from '@/components/ui/AuthModeSwitch';
import { Button } from '@/components/ui/Button';
import { GoogleSignInButton, isGoogleSignInAvailable } from '@/components/ui/GoogleSignInButton';
import { Input } from '@/components/ui/Input';
import { AccountRow } from '@/components/ui/AccountRow';
import { SuggestFeatureAuthLink } from '@/components/ui/SuggestFeatureAuthLink';
import { SourcesAuthLink } from '@/components/ui/SourcesAuthLink';
import { setHandoff } from '@/services/handoff';
import { ApiError } from '@/services/apiClient';
import { apiErrorMessage } from '@/services/apiErrorKey';
import { getLastGoogleEmail } from '@/services/savedAccounts';

export default function LoginScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { login, loginWithGoogle, savedAccounts, switchAccount } = useAuth();
  const { t, lang, isRTL } = useLanguage();
  // Arriving from a successful password reset. It used to land here with no
  // word, so a teacher could not tell the reset had worked.
  const justReset = useLocalSearchParams<{ reset?: string }>().reset === '1';
  const { isWide } = useAuthLayout();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [googleLoading, setGoogleLoading] = useState(false);

  // The Google address used last time, shown beside the button so a person with
  // two addresses can see which one they picked before. Hidden when that address
  // is already one of the saved accounts below, where it is badged instead.
  const [lastGoogleEmail, setLastGoogleEmailState] = useState<string | null>(null);
  useEffect(() => {
    void getLastGoogleEmail().then(setLastGoogleEmailState);
  }, []);
  const showLastGoogle =
    !!lastGoogleEmail && !savedAccounts.some(a => a.email.toLowerCase() === lastGoogleEmail.toLowerCase());

  // Accounts already signed in on this device. Signing in is the routing
  // gate's job once the open account is set, same as after a password.
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const handleSavedAccount = async (userId: string) => {
    if (switchingId) return;
    setError('');
    setSwitchingId(userId);
    try {
      await switchAccount(userId);
    } catch (e) {
      setError(t(e instanceof ApiError && e.code === 'session_expired' ? 'accountsSessionExpired' : 'accountsSwitchFailed'));
    } finally {
      setSwitchingId(null);
    }
  };
  const roleLabelFor = (role: string) =>
    t(role === 'parent' ? 'roleParent'
      : role === 'student' ? 'roleStudent'
      : role === 'school_admin' ? 'roleAdmin'
      : role === 'system_admin' ? 'roleSysAdmin'
      : 'roleTeacher');

  const handleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (e: any) {
      if (e.code === 'email_not_verified') {
        // Their only way back in if the original code email never arrived —
        // this is the recovery path for it, not just a nicer error message.
        setHandoff('verify-email', email.trim());
        router.push('/(auth)/verify-email');
        return;
      }
      setError(apiErrorMessage(e, 'errLoginFailed', t));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setError('');
    setGoogleLoading(true);
    try {
      // Google on this screen can create an account for someone who has none,
      // and the server refuses that without acceptance — so the notice under
      // the button is the acceptance, and it is sent as such.
      await loginWithGoogle(credential, { acceptedTerms: true });
    } catch (e: any) {
      setError(apiErrorMessage(e, 'errGoogleFailed', t));
    } finally {
      setGoogleLoading(false);
    }
  };

  const formPanel = (
    <View
      style={[styles.formPanel, isWide && styles.formPanelWide]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.formScroll,
          {
            paddingTop: isWide ? 56 : 28,
            paddingBottom: Math.max(insets.bottom, 24) + 16,
            maxWidth: isWide ? 440 : 480,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <AuthModeSwitch
          mode="login"
          loginLabel={t('signIn')}
          registerLabel={t('createAccount')}
          onSwitch={m => router.replace(m === 'login' ? '/(auth)/login' : '/(auth)/register')}
          colors={colors}
          isRTL={isRTL}
        />

        <View style={styles.formHeader}>
          <Text
            style={[
              styles.cardTitle,
              {
                color: colors.foreground,
                fontFamily: 'ReadexPro_700Bold',
                textAlign: isRTL ? 'right' : 'left',
                writingDirection: isRTL ? 'rtl' : 'ltr',
              },
            ]}
          >
            {t('welcomeBack')}
          </Text>
          <Text
            style={[
              styles.cardSubtitle,
              {
                color: colors.mutedForeground,
                fontFamily: 'Almarai_400Regular',
                textAlign: isRTL ? 'right' : 'left',
                writingDirection: isRTL ? 'rtl' : 'ltr',
              },
            ]}
          >
            {t('signInSubtitle')}
          </Text>
        </View>

        {justReset && !error ? (
          <View
            style={[
              styles.errorBanner,
              {
                backgroundColor: colors.success + '14',
                borderColor: colors.success + '33',
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
            accessibilityLiveRegion="polite"
          >
            <Ionicons name="checkmark-circle" size={16} color={colors.success} />
            <Text style={[styles.errorText, { color: colors.success, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
              {t('passwordResetDone')}
            </Text>
          </View>
        ) : null}

        {error ? (
          <View
            style={[
              styles.errorBanner,
              {
                backgroundColor: colors.destructive + '14',
                borderColor: colors.destructive + '33',
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Ionicons name="alert-circle" size={16} color={colors.destructive} />
            <Text
              style={[
                styles.errorText,
                {
                  color: colors.destructive,
                  fontFamily: 'Almarai_400Regular',
                  textAlign: isRTL ? 'right' : 'left',
                },
              ]}
            >
              {error}
            </Text>
          </View>
        ) : null}

        {savedAccounts.length > 0 && (
          <View>
            <Text style={[styles.savedTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: isRTL ? 'right' : 'left' }]}>
              {t('loginSavedTitle')}
            </Text>
            <View style={[styles.savedCard, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
              {savedAccounts.map((a, i) => (
                <React.Fragment key={a.userId}>
                  {i > 0 ? <View style={{ height: 1, marginHorizontal: 14, backgroundColor: colors.border }} /> : null}
                  <AccountRow
                    name={a.name}
                    email={a.email}
                    roleLabel={roleLabelFor(a.role)}
                    badge={i === 0 ? t('accountsLastUsed') : undefined}
                    busy={switchingId === a.userId}
                    disabled={!!switchingId}
                    onPress={() => void handleSavedAccount(a.userId)}
                    colors={colors}
                    isRTL={isRTL}
                  />
                </React.Fragment>
              ))}
            </View>
            <Text style={[styles.savedHint, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
              {t('loginSavedHint')}
            </Text>
          </View>
        )}

        {isGoogleSignInAvailable() && (
          <>
            <GoogleSignInButton onCredential={handleGoogleCredential} locale={lang} />
            <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21, textAlign: isRTL ? 'right' : 'left' }}>
              {t('loginGoogleTermsNotice')}{' '}
              <Text style={{ color: colors.primary }} onPress={() => router.push('/legal/terms')}>
                {t('termsOfService')}
              </Text>
              {lang === 'ar' ? ' و' : ' and '}
              <Text style={{ color: colors.primary }} onPress={() => router.push('/legal/privacy')}>
                {t('privacyPolicy')}
              </Text>
              {t('loginGoogleAdultNotice')}
            </Text>
            {googleLoading ? (
              <Text style={[styles.googleLoadingText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
                {lang === 'ar' ? 'جارٍ تسجيل الدخول…' : 'Signing in…'}
              </Text>
            ) : null}
            {/* Information, not a control: no pill, no badge. It used to be a
                green chip with «آخر استخدام» that looked tappable and was not,
                repeated Google's own «Continue as <name>» when the two matched,
                and carried a second «last used» next to the saved account's.
                It stays because the two can differ — Google's button shows the
                browser's active account, this one is what was last used here.
                The label and the address are separate Texts in one row, so the
                row's direction orders them and the Latin address is never mixed
                into the Arabic run. */}
            {showLastGoogle ? (
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 }}>
                <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 21 }}>
                  {t('loginGoogleLast')}
                </Text>
                <Text selectable numberOfLines={1} style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13, lineHeight: 21, flexShrink: 1 }}>
                  {lastGoogleEmail}
                </Text>
              </View>
            ) : null}

            <View style={[styles.dividerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              <Text style={[styles.dividerText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
                {t('orDivider')}
              </Text>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            </View>
          </>
        )}

        <Input
          label={t('emailAddress')}
          placeholder={t('emailPlaceholder')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          leftIcon="mail-outline"
          isRTL={isRTL}
        />

        <Input
          label={t('password')}
          placeholder={t('passwordPlaceholder')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoComplete="current-password"
          textContentType="password"
          leftIcon="lock-closed-outline"
          rightIcon={showPassword ? 'eye-off-outline' : 'eye-outline'}
          onRightIconPress={() => setShowPassword(v => !v)}
          rightIconLabel={t(showPassword ? 'hidePasswordA11y' : 'showPasswordA11y')}
          isRTL={isRTL}
        />

        <Pressable
          onPress={() => router.push('/(auth)/forgot-password' as any)}
          // Pulled up against the password field it belongs to: the form's
          // 14px gap plus Input's own 16px bottom margin left it floating
          // nearer the sign-in button than its field. The button's marginTop
          // opens the gap on the other side.
          style={{ alignSelf: isRTL ? 'flex-start' : 'flex-end', paddingVertical: 4, marginTop: -24 }}
          accessibilityRole="link"
        >
          <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>
            {t('forgotPasswordLink')}
          </Text>
        </Pressable>

        <Button
          label={t('signIn')}
          onPress={handleLogin}
          loading={loading}
          disabled={!email || !password}
          size="lg"
          fullWidth
          style={styles.signInBtn}
        />

        {/* For a parent or student who signed up from a teacher's code: they
            have no email or password to type above. */}
        <Pressable
          onPress={() => router.push('/(auth)/login-code' as any)}
          style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start', paddingVertical: 6 }}
          accessibilityRole="link"
        >
          <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, textAlign: isRTL ? 'right' : 'left' }}>
            {t('loginWithCodeLink')}
          </Text>
        </Pressable>

        <SuggestFeatureAuthLink />
        <SourcesAuthLink />

      </ScrollView>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }, isWide && { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <AuthBrandPanel isWide={isWide} />
      {formPanel}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  formPanel: { flex: 1, backgroundColor: '#FAF8F5' },
  formPanelWide: { flex: 1, justifyContent: 'center' },
  formScroll: {
    flexGrow: 1,
    paddingHorizontal: 28,
    gap: 14,
    width: '100%',
    alignSelf: 'center',
    justifyContent: 'center',
  },
  formHeader: { gap: 6, marginBottom: 6 },
  cardTitle: { fontSize: 28 },
  cardSubtitle: { fontSize: TYPE.body, lineHeight: 22 },
  errorBanner: {
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  errorText: { flex: 1, fontSize: TYPE.body, lineHeight: 24 },
  dividerRow: { alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 13, lineHeight: 21 },
  savedTitle: { fontSize: 14, marginBottom: 8 },
  savedCard: { borderWidth: 1, overflow: 'hidden' },
  savedHint: { fontSize: 13, lineHeight: 21, marginTop: 6 },
  googleLoadingText: { fontSize: 13, lineHeight: 21, textAlign: 'center', marginTop: -6 },
  signInBtn: { marginTop: 12 },
});
