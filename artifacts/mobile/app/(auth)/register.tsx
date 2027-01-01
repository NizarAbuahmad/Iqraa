import { TYPE } from '@/constants/theme';
import React, { useState } from 'react';
import {
  Platform, Pressable, ScrollView,
  StyleSheet, Text, View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { AuthBrandPanel, useAuthLayout } from '@/components/ui/AuthBrandPanel';
import { AuthModeSwitch } from '@/components/ui/AuthModeSwitch';
import { Button } from '@/components/ui/Button';
import { SuggestFeatureAuthLink } from '@/components/ui/SuggestFeatureAuthLink';
import { SourcesAuthLink } from '@/components/ui/SourcesAuthLink';
import { GoogleSignInButton, isGoogleSignInAvailable } from '@/components/ui/GoogleSignInButton';
import { Input } from '@/components/ui/Input';
import { PillSelector } from '@/components/ui/PillSelector';
import { CodeSignupForm } from '@/components/CodeSignupForm';
import { setHandoff } from '@/services/handoff';
import { useStudentAccountsStatus } from '@/services/features';
import { apiErrorMessage } from '@/services/apiErrorKey';
import { emailNotSent } from '@/services/emailDelivery';
import {
  guardianConfigStale, signupForm, signupPlan, signupReadiness,
  type SignupMissing, type SignupRole, type StudentSignupMethod,
} from '@/services/signupMethod';
import { resetGuardianConfigCache, useGuardianConfig } from '@/services/guardianConfig';
import { looksLikeEmail } from '@/services/guardianApproval';
import { ApiError } from '@/services/apiClient';
import { Ionicons } from '@expo/vector-icons';
import { CheckRow } from '@/components/ui/CheckRow';
import { BackButton } from '@/components/ui/BackButton';

export default function RegisterScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { register, loginWithGoogle } = useAuth();
  const { t, lang, isRTL } = useLanguage();
  const { isWide } = useAuthLayout();

  // v1 is teacher-only; the server refuses a student or parent registration
  // outright (see lib/features.ts there). Asked of the server rather than
  // mirrored into a build-time constant so the two cannot disagree.
  const { enabled: studentAccounts, loading: featuresLoading, failed: featuresFailed, retry: retryFeatures } = useStudentAccountsStatus();

  // No default. A pre-selected "teacher" meant a parent or student who scrolled
  // past the picker became a teacher without ever being asked.
  const [role, setRole] = useState<SignupRole | null>(null);
  // With student accounts off there is only one answer, so nothing to ask.
  // If the check itself failed we do NOT know it is teacher-only: defaulting
  // would silently turn an intended student/parent into a teacher.
  const chosenRole: SignupRole | null = featuresFailed ? null : studentAccounts ? role : 'teacher';
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  // A teacher signs up with an email. A parent or student chooses: with a
  // teacher's code (no email, no password — the code already says who they are,
  // and an email can be added later from the profile) or with an email. No
  // default, see services/signupMethod.ts.
  const [studentMethod, setStudentMethod] = useState<StudentSignupMethod | null>(null);
  const form = signupForm(chosenRole, studentMethod);
  const codeSignup = form === 'code';
  // A student with an email has no teacher's code vouching for them. When the
  // server asks a parent to approve such accounts (guardian.enabled) they give a
  // parent's email; otherwise they confirm they are an adult or have a guardian's
  // agreement. Fails off: an unreachable config leaves today's tick in place.
  const guardian = useGuardianConfig();
  const plan = signupPlan(chosenRole, studentMethod, guardian.enabled, guardian.loading);
  const { askAge, askParent } = plan;
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [parentEmail, setParentEmail] = useState('');
  const [parentTouched, setParentTouched] = useState(false);
  const parentOk = !askParent || looksLikeEmail(parentEmail);
  // One gate per way to sign up. Google never waits for the parent-approval switch (a slow API left it dim and
  // unexplained for up to ~49 s; the server refuses what is missing and the screen re-reads the switch); the
  // password form does, and its hint says so. See signupReadiness.
  const readiness = signupReadiness({ termsAccepted, ageConfirmed, parentOk, plan, optionsLoading: featuresLoading, roleChosen: chosenRole !== null });
  // The boxes sit directly above both buttons, so every hint points up.
  const hintKey = (m: SignupMissing | 'config' | null) =>
    m === 'role' ? 'pickRoleFirst'
      : m === 'terms' ? 'registerAcceptTermsFirst'
      : m === 'parent' ? 'registerParentEmailFirst'
        : m === 'age' ? 'ageConfirmFirst'
          : m === 'config' ? 'signupLoadingOptions'
            : null;
  const googleHint = hintKey(readiness.googleMissing);
  const submitHint = hintKey(readiness.submitMissing);

  // The server's switch can differ from the copy the screen read; when it says
  // so, forget the copy and read it again so the next try asks the right thing.
  const forgetStaleGuardianConfig = (e: unknown) => {
    if (e instanceof ApiError && guardianConfigStale(e.code)) {
      resetGuardianConfigCache();
      guardian.refresh();
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setError('');
    // Same backstop for the role: with none picked the server used to make a
    // teacher of whoever tapped this, and now answers `role_required`.
    if (!chosenRole) {
      setError(t('pickRoleFirst'));
      return;
    }
    // The button is blocked until the box is ticked; this is the backstop for
    // a credential that arrives anyway. The server refuses it too.
    if (!termsAccepted) {
      setError(t('errTermsRequired'));
      return;
    }
    if (askAge && !ageConfirmed) {
      setError(t('errAgeConfirmRequired'));
      return;
    }
    if (askParent && !parentOk) {
      setError(t('registerParentEmailFirst'));
      return;
    }
    setGoogleLoading(true);
    try {
      // Same role the manual form below would send. One is always picked by
      // here (the guard above, and the button waits for it); a new Google
      // account with none is refused by the server (`role_required`), and the
      // login screen's Google button, which sends none, gets that refusal for
      // an address with no account. No roster code here either: a
      // parent/student claims one afterwards, on the mandatory screen the
      // routing gate sends them to.
      await loginWithGoogle(credential, {
        role: chosenRole ?? undefined,
        acceptedTerms: true,
        ageConfirmed: askAge && ageConfirmed,
        parentEmail: askParent ? parentEmail.trim() : undefined,
      });
      router.replace('/(tabs)');
    } catch (e: any) {
      forgetStaleGuardianConfig(e);
      // The server only refuses the pill's role when the existing account can
      // no longer change it (lib/roleSwitch.ts); otherwise it applies it.
      // The role-locked refusals (lib/roleSwitch.ts) are among the codes
      // apiErrorKey translates, alongside every other sign-up refusal.
      setError(apiErrorMessage(e, 'errGoogleFailed', t));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!chosenRole) return;
    setError('');
    setLoading(true);
    try {
      const registered = await register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        // Never trust the local selection: the flag can flip while this
        // screen is open, and the server would refuse it anyway. No roster
        // code is collected here: a student joins a class later from
        // /join-class, and a parent links to a child on the claim screen the
        // routing gate sends an unlinked account to.
        role: chosenRole,
        acceptedTerms: termsAccepted,
        ageConfirmed: askAge && ageConfirmed,
        parentEmail: askParent ? parentEmail.trim() : undefined,
      });
      // No session yet — a password account is unverified until it proves
      // the address it just typed. Google's "Continue with" button above
      // still signs straight in via handleGoogleCredential, unaffected.
      // The account exists either way; if the code email could not be sent the
      // verify screen says so rather than waiting on a message that won't come.
      setHandoff('verify-email', registered.email);
      router.replace({
        pathname: '/(auth)/verify-email',
        params: emailNotSent(registered) ? { sendFailed: '1' } : {},
      });
    } catch (e: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      forgetStaleGuardianConfig(e);
      setError(apiErrorMessage(e, 'errRegisterFailed', t));
    } finally {
      setLoading(false);
    }
  };

  const canSubmit =
    !featuresLoading &&
    chosenRole !== null &&
    firstName.trim().length > 0 &&
    lastName.trim().length > 0 &&
    email.includes('@') &&
    password.length >= 8 &&
    // Required, not optional: the server treats any sent value as meaningful,
    // so an empty confirm field was accepted here and refused there with an
    // English "Passwords do not match".
    confirmPassword === password &&
    readiness.submit;

  // The agreement boxes open the email form, above both buttons, so what
  // unlocks «متابعة عبر Google» is on screen with it. They used to close the
  // form, under four fields Google never uses, and on a desktop window they were
  // off screen while the button above them sat dim. They govern every way to sign
  // up here, Google included: it stays gated on them (`readiness.google`) and its
  // hint says they are above. They once sat under «إنشاء حساب» and gated only the
  // password form, so Google created accounts nobody had asked to accept anything.
  //
  // A teacher or a parent must be 18 or older (terms §1), and this box is where
  // they say so: its wording is part of the acceptance the server stores with
  // LEGAL_VERSION. A student is not asked here — the age tick below covers
  // them. No role picked yet is a teacher (the server's default), so it asks.
  const adult = chosenRole !== 'student';
  const agreements = (
    <>
      <CheckRow checked={termsAccepted} onPress={() => setTermsAccepted(v => !v)} isRTL={isRTL} colors={colors}>
        {adult ? t('registerAdultAgreePrefix') : lang === 'ar' ? 'أوافق على ' : 'I agree to the '}
        {/* Underlined: the two links fill most of the sentence, and
            tapping one opened the policy when the tap was meant to tick
            the box. Only «أوافق على» and the box itself toggle. */}
        <Text style={{ color: colors.primary, textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => router.push('/legal/terms')}>
          {t('termsOfService')}
        </Text>
        {lang === 'ar' ? ' و' : ' and '}
        <Text style={{ color: colors.primary, textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => router.push('/legal/privacy')}>
          {t('privacyPolicy')}
        </Text>
      </CheckRow>

      {askAge ? (
        <CheckRow checked={ageConfirmed} onPress={() => setAgeConfirmed(v => !v)} isRTL={isRTL} colors={colors}>
          {t('ageConfirmLabel')}
        </CheckRow>
      ) : null}
    </>
  );

  const formPanel = (
    <View
      style={[styles.formPanel, isWide && styles.formPanelWide]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: isWide ? 40 : insets.top + 16,
            paddingBottom: insets.bottom + 32,
            maxWidth: isWide ? 560 : 640,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.topRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <BackButton color={colors.foreground} style={styles.back} />
        </View>

        <AuthModeSwitch
          mode="register"
          loginLabel={t('signIn')}
          registerLabel={t('createAccount')}
          onSwitch={m => router.replace(m === 'login' ? '/(auth)/login' : '/(auth)/register')}
          colors={colors}
          isRTL={isRTL}
        />

        <Text style={[styles.heading, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold', textAlign: isRTL ? 'right' : 'left' }]}>
          {t('createYourAccount')}
        </Text>
        <Text style={[styles.sub, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
          {t('registerSubtitle')}
        </Text>

        <View style={[styles.card, { backgroundColor: colors.card, borderRadius: colors.radius * 1.5, borderColor: colors.border }]}>
          {error ? (
            <View style={[styles.errorBanner, { backgroundColor: colors.destructive + '18', borderColor: colors.destructive + '44', borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Ionicons name="alert-circle" size={16} color={colors.destructive} />
              <Text style={[styles.errorText, { color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>{error}</Text>
            </View>
          ) : null}

          {featuresFailed ? (
            <View style={[styles.errorBanner, { backgroundColor: colors.destructive + '18', borderColor: colors.destructive + '44', borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Text style={[styles.errorText, { color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>{t('signupUnavailable')}</Text>
              <Pressable onPress={retryFeatures} accessibilityRole="button">
                <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_600SemiBold' }}>{t('tryAgain')}</Text>
              </Pressable>
            </View>
          ) : null}

          {/* One option is not a choice — with student accounts off the whole
              selector is noise, and a disabled pill invites the question
              "when?" that this screen cannot answer. */}
          {studentAccounts ? (
            <PillSelector
              label={t('iAmA')}
              options={[
                { value: 'teacher', label: t('roleTeacher') },
                { value: 'parent', label: t('roleParent') },
                { value: 'student', label: t('roleStudent') },
              ]}
              value={role}
              onChange={setRole}
              hint={role ? undefined : t('pickRoleFirst')}
              colors={colors}
              isRTL={isRTL}
              accent={colors.primary}
              haptics
            />
          ) : null}

          {/* A student or parent chooses how to sign up. Not a default: with a
              teacher's code they need no email; with an email they need no
              code yet (a parent links to a child afterwards). */}
          {chosenRole === 'student' || chosenRole === 'parent' ? (
            <>
              <PillSelector
                label={t('signupMethodLabel')}
                options={[
                  { value: 'code', label: t('signupMethodCode') },
                  { value: 'email', label: t('signupMethodEmail') },
                ]}
                value={studentMethod}
                onChange={setStudentMethod}
                hint={studentMethod ? undefined : t('signupMethodHint')}
                colors={colors}
                isRTL={isRTL}
                accent={colors.primary}
                haptics
              />
              {studentMethod === 'email' ? (
                <Text style={[styles.terms, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
                  {chosenRole === 'parent' ? t('parentEmailNote') : askParent ? t('studentEmailNoteParent') : t('studentEmailNote')}
                </Text>
              ) : null}
            </>
          ) : null}

          {form === 'choose' ? null : codeSignup ? (
            <CodeSignupForm
              // Remounted per role: the name picker and the typed code belong to
              // the role that was chosen when they were entered.
              key={chosenRole}
              // `signupForm` returns 'code' for a parent or a student only.
              role={chosenRole as 'parent' | 'student'}
              termsAccepted={termsAccepted}
              agreements={agreements}
              lang={lang}
              colors={colors}
              isRTL={isRTL}
              t={t}
            />
          ) : (
            <>
          {/* What the person has to tick or type comes first, above both ways
              to sign up: the parent's address (parent approval on), then the
              terms row, then the age tick (parent approval off). */}
          {askParent ? (
            <Input
              label={t('registerParentEmailLabel')}
              hint={t('registerParentEmailHint')}
              value={parentEmail}
              onChangeText={setParentEmail}
              onBlur={() => setParentTouched(true)}
              // Not from the first keystroke: after the field was left, or once it holds an «@».
              error={(parentTouched || parentEmail.includes('@')) && parentEmail.trim().length > 0 && !parentOk ? t('errParentEmailInvalid') : undefined}
              keyboardType="email-address"
              autoCapitalize="none"
              // Not the student's own address: no autofill suggestion for this field.
              autoComplete="off"
              textContentType="none"
              isRTL={isRTL}
            />
          ) : null}

          {agreements}

          {/* While the roles are read, the Google button is not drawn yet: say
              so rather than leave a gap that looks like a missing feature. */}
          {isGoogleSignInAvailable() && featuresLoading ? (
            <Text style={[styles.googleLoadingText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
              {t('signupLoadingOptions')}
            </Text>
          ) : null}
          {isGoogleSignInAvailable() && !featuresLoading && (
            <>
              {/* Google draws its own button on web, which has no disabled
                  state; a non-interactive wrapper is the closest thing. */}
              <View
                pointerEvents={readiness.google ? 'auto' : 'none'}
                style={{ opacity: readiness.google ? 1 : 0.45 }}
                aria-disabled={!readiness.google}
              >
                <GoogleSignInButton onCredential={handleGoogleCredential} locale={lang} />
              </View>
              {/* Google's own button reads «Continue as <name>» with whichever
                  Google account the browser has active — not the last address
                  used on Iqrra — and offers another through its arrow. Web
                  only: the phone app opens the account chooser every time and
                  has no such button. */}
              {Platform.OS === 'web' ? (
                <Text style={[styles.googleLoadingText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
                  {t('googleAccountHint')}
                </Text>
              ) : null}
              {!readiness.google && googleHint ? (
                <Text style={[styles.googleLoadingText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
                  {t(googleHint)}
                </Text>
              ) : null}
              {googleLoading ? (
                <Text style={[styles.googleLoadingText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
                  {lang === 'ar' ? 'جارٍ تسجيل الدخول…' : 'Signing in…'}
                </Text>
              ) : null}

              <View style={[styles.dividerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                {/* Says what the fields below are. A bare «أو» left the email
                    field looking like a second place to type the Google
                    address. */}
                <Text style={[styles.dividerText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
                  {t('orSignUpWithEmail')}
                </Text>
                <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              </View>
            </>
          )}

          <View style={[styles.nameRow, isRTL && { flexDirection: 'row-reverse' }]}>
            <View style={styles.nameField}>
              <Input
                label={t('firstName')}
                placeholder={t('firstNamePlaceholder')}
                value={firstName}
                onChangeText={setFirstName}
                leftIcon="person-outline"
                autoCapitalize="words"
                isRTL={isRTL}
              />
            </View>
            <View style={styles.nameField}>
              <Input
                label={t('lastName')}
                placeholder={t('lastNamePlaceholder')}
                value={lastName}
                onChangeText={setLastName}
                autoCapitalize="words"
                isRTL={isRTL}
              />
            </View>
          </View>

          <Input
            label={t('emailAddress')}
            placeholder={t('emailPlaceholder')}
            value={email}
            onChangeText={setEmail}
            leftIcon="mail-outline"
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            autoCapitalize="none"
            isRTL={isRTL}
          />

          <Input
            label={t('password')}
            placeholder={t('passwordMinHint')}
            value={password}
            onChangeText={setPassword}
            leftIcon="lock-closed-outline"
            rightIcon={showPassword ? 'eye-off-outline' : 'eye-outline'}
            onRightIconPress={() => setShowPassword(v => !v)}
            rightIconLabel={t(showPassword ? 'hidePasswordA11y' : 'showPasswordA11y')}
            secureTextEntry={!showPassword}
            autoComplete="new-password"
            textContentType="newPassword"
            hint={password.length > 0 && password.length < 8 ? t('passwordMinHint') : undefined}
            isRTL={isRTL}
          />

          <Input
            label={t('confirmPassword')}
            placeholder={t('confirmPasswordPlaceholder')}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            leftIcon="lock-closed-outline"
            rightIcon={showConfirm ? 'eye-off-outline' : 'eye-outline'}
            onRightIconPress={() => setShowConfirm(v => !v)}
            rightIconLabel={t(showConfirm ? 'hidePasswordA11y' : 'showPasswordA11y')}
            secureTextEntry={!showConfirm}
            autoComplete="new-password"
            textContentType="newPassword"
            error={
              confirmPassword.length > 0 && confirmPassword !== password
                ? t('passwordsDoNotMatch')
                : undefined
            }
            isRTL={isRTL}
          />

          <Button
            label={t('createAccount')}
            onPress={handleRegister}
            loading={loading}
            disabled={!canSubmit}
            fullWidth
          />
          {!readiness.submit && submitHint ? (
            <Text style={[styles.googleLoadingText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
              {t(submitHint)}
            </Text>
          ) : null}
            </>
          )}

        </View>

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
  scroll: { flexGrow: 1, paddingHorizontal: 24, width: '100%', alignSelf: 'center' },
  topRow: { alignItems: 'center', justifyContent: 'flex-start', marginBottom: 20 },
  back: { width: 40 },
  heading: { fontSize: 26, marginBottom: 6 },
  sub: { fontSize: TYPE.body, lineHeight: 24, marginBottom: 24 },
  card: { padding: 24, borderWidth: 1, marginBottom: 24, gap: 16 },
  errorBanner: { alignItems: 'center', gap: 8, padding: 12, borderWidth: 1 },
  errorText: { flex: 1, fontSize: TYPE.body, lineHeight: 24 },
  dividerRow: { alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 13, lineHeight: 21 },
  googleLoadingText: { fontSize: 13, lineHeight: 21, textAlign: 'center', marginTop: -6 },
  nameRow: { flexDirection: 'row', gap: 12 },
  nameField: { flex: 1 },
  terms: { fontSize: 13, lineHeight: 20 },
});
