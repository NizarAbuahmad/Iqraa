import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { GlyphId } from '@/constants/glyphs';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { isTeacherRole, useAuth } from '@/context/AuthContext';
import { useMySchool } from '@/hooks/useMySchool';
import { confirm } from '@/services/confirm';
import { pickAvatarPhoto } from '@/services/avatarPick';
import { Toast } from '@/components/ui/Toast';
import { Band, BRAND_MOTIF_OPACITY } from '@/components/ui/Band';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { IconTile } from '@/components/ui/IconTile';
import { useReplayTour } from '@/hooks/useTour';
import { isFeedbackPromptOff, setFeedbackPromptOff } from '@/services/feedbackPromptStorage';
import { GRADES, SUBJECTS } from '@/services/curriculumData';
import { AR_LATIN } from '@/services/dateLabels';
import { openExternal } from '@/services/externalLinks';
import { SOCIAL_LINKS, SOCIAL_PLATFORMS, socialLinkLabel } from '@/services/socialLinks';
import { TYPE } from '@/constants/theme';

function InfoRow({ icon, label, value, color, isRTL }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; color: string; isRTL: boolean }) {
  const colors = useColors();
  return (
    <View style={[styles.infoRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <View style={[styles.infoIcon, { backgroundColor: color + '18' }]}>
        <Ionicons name={icon} size={16} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.infoLabel, { color: colors.mutedForeground, textAlign: isRTL ? 'right' : 'left' }]}>{label}</Text>
        <Text style={[styles.infoValue, { color: colors.foreground, textAlign: isRTL ? 'right' : 'left' }]}>{value || '—'}</Text>
      </View>
    </View>
  );
}

function SettingRow({ icon, glyph, label, onPress, destructive, isRTL, colors }: {
  icon: keyof typeof Ionicons.glyphMap; glyph?: GlyphId; label: string; onPress: () => void;
  destructive?: boolean; isRTL: boolean; colors: ReturnType<typeof useColors>;
}) {
  const surface = useSurface();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      style={[styles.settingRow, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <IconTile icon={icon} glyph={glyph} color={destructive ? colors.destructive : colors.primary} size={36} />
      <Text style={[styles.settingLabel, { color: destructive ? colors.destructive : colors.foreground, fontFamily: 'ReadexPro_500Medium', flex: 1, textAlign: isRTL ? 'right' : 'left' }]}>
        {label}
      </Text>
      {!destructive && <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.mutedForeground} />}
    </PressableScale>
  );
}

/** «اسألني عن رأيي في النتائج» — turns the post-result feedback pop-up back on (or off). */
function FeedbackPromptRow({ userId, isRTL, colors }: { userId: string; isRTL: boolean; colors: ReturnType<typeof useColors> }) {
  const { t } = useLanguage();
  const surface = useSurface();
  // null until read: a store that cannot be read counts as "off" (fail closed).
  const [on, setOn] = useState<boolean | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    void isFeedbackPromptOff(userId).then(off => { if (!cancelled) setOn(!off); });
    return () => { cancelled = true; };
  }, [userId]);
  const toggle = (next: boolean) => {
    setOn(next);
    void setFeedbackPromptOff(userId, !next);
  };
  return (
    <View style={[styles.settingRow, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <IconTile icon="chatbubble-ellipses-outline" color={colors.primary} size={36} />
      <Text style={[styles.settingLabel, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', flex: 1, textAlign: isRTL ? 'right' : 'left' }]}>
        {t('feedbackPromptSetting')}
      </Text>
      <Switch
        value={on === true}
        disabled={on === null}
        onValueChange={toggle}
        accessibilityLabel={t('feedbackPromptSetting')}
        trackColor={{ true: colors.primary }}
      />
    </View>
  );
}

export default function ProfileScreen() {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL, lang } = useLanguage();
  const { user, logout, uploadAvatar, removeAvatar } = useAuth();
  const isPlainTeacher = user?.role === 'teacher';
  const { data: mySchool } = useMySchool(isPlainTeacher);
  const managesSchool = !!mySchool?.school && mySchool.managesSchoolIds.includes(mySchool.school.id);
  const { canReplay, replay } = useReplayTour();
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const showToast = (msg: string) => { setToastMsg(msg); setToastVisible(true); };

  // Not insets.top: the tab layout's lesson bar (or the slim bell header a
  // parent/student gets) sits above this screen and already pays for the
  // status bar, so adding it again left a blank band under that bar.
  const topPad = 16;

  const initials = user
    ? [user.firstName?.[0], user.lastName?.[0]]
        .filter(Boolean)
        .map(c => c!.toUpperCase())
        .join('') || 'T'
    : 'T';

  const roleLabel =
    user?.role === 'school_admin'
      ? t('roleAdmin')
      : user?.role === 'system_admin'
        ? t('roleSysAdmin')
        : user?.role === 'parent'
          ? t('roleParent')
          : user?.role === 'student'
            ? t('roleStudent')
            : t('roleTeacher');

  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(isRTL ? AR_LATIN : 'en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';

  const performLogout = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    await logout();
    router.replace('/(auth)/login');
  };

  const handleChangePhoto = () => {
    void (async () => {
      const dataUrl = await pickAvatarPhoto();
      if (!dataUrl) return;
      setAvatarBusy(true);
      try {
        await uploadAvatar(dataUrl);
      } catch (err) {
        showToast(err instanceof Error ? err.message : t('photoUpdateFailed'));
      } finally {
        setAvatarBusy(false);
      }
    })();
  };

  const handleRemovePhoto = () => {
    void (async () => {
      const ok = await confirm({
        title: t('removePhotoConfirm'),
        confirmLabel: t('removePhoto'),
        cancelLabel: t('cancel'),
        destructive: true,
      });
      if (!ok) return;
      setAvatarBusy(true);
      try {
        await removeAvatar();
      } catch (err) {
        showToast(err instanceof Error ? err.message : t('photoRemoveFailed'));
      } finally {
        setAvatarBusy(false);
      }
    })();
  };

  const handleLogout = () => {
    // Only the question is passed, not a title as well. `signOut` ("تسجيل
    // الخروج") and `signOutConfirm` ("هل تريد تسجيل الخروج؟") say the same
    // thing, so sending both printed the request twice — once as a heading and
    // again as the body — above a dialog that already names the site. The
    // action lives on the confirm button instead, where it also replaces a
    // bare "OK".
    void (async () => {
      const ok = await confirm({
        title: t('signOutConfirm'),
        confirmLabel: t('signOut'),
        cancelLabel: t('cancel'),
        destructive: true,
      });
      if (ok) await performLogout();
    })();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 120 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <Band color={colors.hero} motif="leaf" motifOpacity={BRAND_MOTIF_OPACITY} style={[styles.headerBg, { paddingTop: topPad + 16 }]}>
        <View style={styles.avatarWrap}>
          <View>
            <Pressable
              onPress={handleChangePhoto}
              disabled={avatarBusy}
              style={({ pressed }) => [
                styles.avatar,
                { backgroundColor: 'rgba(255,255,255,0.25)', opacity: pressed ? 0.85 : 1 },
              ]}
            >
              {user?.avatarUrl ? (
                <Image source={{ uri: user.avatarUrl }} style={styles.avatarPhoto} />
              ) : (
                <Text style={[styles.initials, { color: '#FFFFFF', fontFamily: 'ReadexPro_700Bold' }]}>
                  {initials}
                </Text>
              )}
              {avatarBusy ? (
                <View style={styles.avatarBusyOverlay}>
                  <ActivityIndicator color={'#FFFFFF'} />
                </View>
              ) : null}
            </Pressable>
            {/* Outside the Pressable: it clips to a circle, so a badge inside it
                loses its outer edge to the radius. */}
            {avatarBusy ? null : (
              <Pressable
                onPress={handleChangePhoto}
                accessibilityRole="button"
                accessibilityLabel={t('editProfilePhoto')}
                hitSlop={8}
                style={[
                  styles.avatarEditBadge,
                  { backgroundColor: '#FFFFFF', borderColor: colors.hero },
                ]}
              >
                <Ionicons name="camera" size={14} color={colors.hero} />
              </Pressable>
            )}
            {user?.avatarUrl && !avatarBusy ? (
              <Pressable
                onPress={handleRemovePhoto}
                style={[styles.avatarRemoveBadge, { backgroundColor: colors.destructive }]}
              >
                <Ionicons name="close" size={14} color={'#FFFFFF'} />
              </Pressable>
            ) : null}
          </View>
          <Text style={[styles.userName, { color: '#FFFFFF', fontFamily: 'ReadexPro_700Bold' }]}>
            {user ? `${user.firstName} ${user.lastName}` : t('roleTeacher')}
          </Text>
          <View style={[styles.roleBadge, { backgroundColor: 'rgba(0,0,0,0.2)' }]}>
            <Text style={[styles.roleText, { color: '#FFFFFF', fontFamily: 'ReadexPro_500Medium' }]}>
              {roleLabel}
            </Text>
          </View>
        </View>
      </Band>

      <View style={{ paddingHorizontal: 20, paddingTop: 24 }}>
        {/* Info card */}
        <Text style={[styles.section, { color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', textAlign: isRTL ? 'right' : 'left' }]}>
          {t('profileInfo')}
        </Text>
        <View style={[styles.infoCard, surface]}>
          {/* An account made from a teacher's code has no address until it adds one. */}
          <InfoRow icon="mail-outline" label={t('email')} value={user?.email ?? t('profileNoEmail')} color={colors.primary} isRTL={isRTL} />
          {memberSince ? (
            <>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <InfoRow icon="calendar-outline" label={t('memberSince')} value={memberSince} color={colors.info} isRTL={isRTL} />
            </>
          ) : null}
          {user?.phone ? (
            <>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <InfoRow icon="call-outline" label={t('phone')} value={user.phone} color={colors.info} isRTL={isRTL} />
            </>
          ) : null}
          {user?.school ? (
            <>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <InfoRow icon="business-outline" label={t('school')} value={user.school} color={colors.accent} isRTL={isRTL} />
            </>
          ) : null}
        </View>
        {user && !user.email ? (
          <View style={{ marginTop: 12 }}>
            <SettingRow icon="mail-outline" label={t('addEmailRow')} onPress={() => router.push('/add-email' as any)} isRTL={isRTL} colors={colors} />
          </View>
        ) : null}

        {/* Subjects & Grades — the ids picked on /setup-subjects, resolved
            against the same catalog the curriculum browser reads. Teacher-only:
            no other role is ever asked to pick these (see needsTeacherSetup). */}
        {isTeacherRole(user?.role) ? (
          <>
            <Text style={[styles.section, { color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', marginTop: 20, textAlign: isRTL ? 'right' : 'left' }]}>
              {t('teaching')}
            </Text>
            <PressableScale
              onPress={() => router.push({ pathname: '/setup-subjects', params: { mode: 'edit' } } as any)}
              style={[styles.infoCard, surface]}
            >
              {/* One row per grade, each with only the subjects taught in it —
                  `teachingAssignments` is the pairing; the old flat
                  gradeIds/subjectIds tags below only ever show for an account
                  that hasn't opened /setup-subjects since that field shipped. */}
              {(user?.teachingAssignments?.length ?? 0) > 0 ? (
                user?.teachingAssignments?.map(a => {
                  const grade = GRADES.find(g => g.id === a.gradeId);
                  return (
                    <View key={a.gradeId} style={styles.tagSection}>
                      <Text style={[styles.tagLabel, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: isRTL ? 'right' : 'left' }]}>
                        {grade ? (isRTL ? grade.nameAr : grade.name) : a.gradeId}
                      </Text>
                      <View style={[styles.tags, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                        {a.subjectIds.map(id => {
                          const subject = SUBJECTS.find(s => s.id === id);
                          return (
                            <View key={id} style={[styles.tag, { backgroundColor: colors.secondary }]}>
                              <Text style={[styles.tagText, { color: colors.primary, fontFamily: 'ReadexPro_500Medium' }]}>
                                {subject ? (isRTL ? subject.nameAr : subject.name) : id}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  );
                })
              ) : (
                <>
                  {(user?.subjectIds?.length ?? 0) > 0 ? (
                    <View style={styles.tagSection}>
                      <Text style={[styles.tagLabel, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: isRTL ? 'right' : 'left' }]}>{t('mySubjects')}</Text>
                      <View style={[styles.tags, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                        {user?.subjectIds?.map(id => {
                          const subject = SUBJECTS.find(s => s.id === id);
                          return (
                            <View key={id} style={[styles.tag, { backgroundColor: colors.secondary }]}>
                              <Text style={[styles.tagText, { color: colors.primary, fontFamily: 'ReadexPro_500Medium' }]}>
                                {subject ? (isRTL ? subject.nameAr : subject.name) : id}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}
                  {(user?.gradeIds?.length ?? 0) > 0 ? (
                    <View style={styles.tagSection}>
                      <Text style={[styles.tagLabel, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: isRTL ? 'right' : 'left' }]}>{t('myGrades')}</Text>
                      <View style={[styles.tags, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                        {user?.gradeIds?.map(id => {
                          const grade = GRADES.find(g => g.id === id);
                          return (
                            <View key={id} style={[styles.tag, { backgroundColor: colors.muted }]}>
                              <Text style={[styles.tagText, { color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium' }]}>
                                {grade ? (isRTL ? grade.nameAr : grade.name) : id}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}
                </>
              )}
              <View style={[styles.tagSection, { flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, marginBottom: 0 }]}>
                <Ionicons name="create-outline" size={14} color={colors.primary} />
                <Text style={[styles.tagLabel, { color: colors.primary, fontFamily: 'ReadexPro_500Medium', marginBottom: 0 }]}>
                  {t('editTeachingTitle')}
                </Text>
              </View>
            </PressableScale>
            {/* A roster of real children, a pacing plan, a weekly period
                grid, and the calendar combining the two all belong beside
                what the teacher teaches, not filed under الإعدادات next to
                FAQ and sign-out. Non-teachers keep their own copy of
                myClasses in the settings list below — they join classes,
                they just do not have a TEACHING section to put it in.
                خطط التدريس moved here from settings for the same reason
                شُعَبي did; جدول الحصص and التقويم never lived anywhere else.
                calendar-outline moved to التقويم, the screen that is
                actually calendar-shaped — it was sitting on خطط التدريس,
                which is a list of plans, not a calendar. */}
            <View style={{ marginTop: 8, gap: 8 }}>
              <SettingRow icon="people-outline" glyph="classes" label={t('myClasses')} onPress={() => router.push('/classes')} isRTL={isRTL} colors={colors} />
              <SettingRow icon="clipboard-outline" label={t('myTeachingPlans')} onPress={() => router.push('/teaching-plans' as any)} isRTL={isRTL} colors={colors} />
              <SettingRow icon="time-outline" label={t('myWeeklySchedule')} onPress={() => router.push('/schedule' as any)} isRTL={isRTL} colors={colors} />
              <SettingRow icon="calendar-outline" label={t('myCalendar')} onPress={() => router.push('/calendar' as any)} isRTL={isRTL} colors={colors} />
              {/* The optional «عنك» questions (app/teacher-profile.tsx) — teachers only, never a student or parent. */}
              <SettingRow icon="person-circle-outline" label={t('teacherProfileRow')} onPress={() => router.push('/teacher-profile' as any)} isRTL={isRTL} colors={colors} />
            </View>
          </>
        ) : null}

        {/* «المزيد», not «الإعدادات»: the list holds materials, classes, the
            admin dashboard, FAQ and sign-out, and a row inside it is itself
            called الإعدادات — under the old heading the teacher read
            "Settings → Settings". */}
        <Text style={[styles.section, { color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', marginTop: 20, textAlign: isRTL ? 'right' : 'left' }]}>
          {t('moreSection')}
        </Text>
        <View style={{ gap: 8 }}>
          {/* مساحتي and شُعَبي are teacher screens: the routing gate
              (services/routeGating.ts) bounces anyone else off them, so to a
              parent these rows were doors straight back to Messages. */}
          {isTeacherRole(user?.role) && (
            <SettingRow icon="folder-outline" label={t('myWorkspace')} onPress={() => router.push('/workspace')} isRTL={isRTL} colors={colors} />
          )}
          {/* خطط التدريس was here unconditionally — a parent/student saw it
              too, leading to a teacher-only screen the middleware would 403
              (the exact door-to-nowhere pattern the iQra/AI-tools tabs are
              already hidden from these roles to avoid). It now lives only in
              the TEACHING block above, alongside جدول الحصص. */}
          {(user?.role === 'student' || user?.role === 'parent') && (
            <SettingRow
              icon="document-text-outline"
              label={t(user?.role === 'parent' ? 'childResultsTitle' : 'myExamsTitle')}
              onPress={() => router.push('/my-exams' as any)}
              isRTL={isRTL}
              colors={colors}
            />
          )}
          {(user?.role === 'parent' || user?.role === 'student') && (
            <SettingRow
              icon="key-outline"
              label={t('joinAnotherClass')}
              onPress={() => router.push('/join-class' as any)}
              isRTL={isRTL}
              colors={colors}
            />
          )}
          {(user?.role === 'school_admin' || user?.role === 'system_admin') && (
            <SettingRow
              icon="bar-chart-outline"
              label={t('adminDashboard')}
              onPress={() => router.push('/admin/dashboard' as any)}
              isRTL={isRTL}
              colors={colors}
            />
          )}
          <SettingRow icon="settings-outline" label={t('settings')} onPress={() => router.push('/settings')} isRTL={isRTL} colors={colors} />
          {/* «أكاديمية إقرأ» is a teachers' course; /academy is teacher-only (services/routeGating.ts). */}
          {isTeacherRole(user?.role) ? (
            <SettingRow
              icon="school-outline"
              label={t('academyTitle')}
              onPress={() => router.push('/academy' as any)}
              isRTL={isRTL}
              colors={colors}
            />
          ) : null}
          {isPlainTeacher ? (
            <SettingRow
              icon="business-outline"
              label={t('mySchoolTitle')}
              onPress={() => router.push('/my-school' as any)}
              isRTL={isRTL}
              colors={colors}
            />
          ) : null}
          {managesSchool ? (
            <SettingRow
              icon="people-outline"
              label={t('manageSchoolTitle')}
              onPress={() => router.push('/manage-school' as any)}
              isRTL={isRTL}
              colors={colors}
            />
          ) : null}
          <SettingRow
            icon="help-circle-outline"
            label={t('faqTitle')}
            onPress={() => router.push('/faq')}
            isRTL={isRTL}
            colors={colors}
          />
          {canReplay ? (
            <SettingRow icon="compass-outline" label={t('tourReplayTitle')} onPress={replay} isRTL={isRTL} colors={colors} />
          ) : null}
          {canReplay ? (
            <SettingRow
              icon="sparkles-outline"
              label={t('whatsNewTitle')}
              onPress={() => router.push('/whats-new' as any)}
              isRTL={isRTL}
              colors={colors}
            />
          ) : null}
          {isTeacherRole(user?.role) && user?.id ? <FeedbackPromptRow userId={user.id} isRTL={isRTL} colors={colors} /> : null}
          <SettingRow
            icon="bulb-outline"
            label={t('suggestFeature')}
            onPress={() => router.push('/suggest-feature' as any)}
            isRTL={isRTL}
            colors={colors}
          />
          <SettingRow icon="log-out-outline" label={t('signOut')} onPress={handleLogout} destructive isRTL={isRTL} colors={colors} />
        </View>

        {/* «تابعنا»: Iqrra's own accounts (services/socialLinks.ts), every
            role. Hidden until an account is listed there. */}
        {SOCIAL_LINKS.length > 0 ? (
          <>
            <Text style={[styles.section, { color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', marginTop: 20, textAlign: isRTL ? 'right' : 'left' }]}>
              {t('followUs')}
            </Text>
            <View style={[styles.socialRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {SOCIAL_LINKS.map(link => (
                <PressableScale
                  key={link.platform}
                  onPress={() => { void openExternal(link.url); }}
                  accessibilityRole="link"
                  accessibilityLabel={socialLinkLabel(link.platform, lang)}
                  style={[styles.socialButton, surface]}
                >
                  <Ionicons
                    name={SOCIAL_PLATFORMS[link.platform].icon as keyof typeof Ionicons.glyphMap}
                    size={24}
                    color={colors.primary}
                  />
                </PressableScale>
              ))}
            </View>
          </>
        ) : null}
      </View>
    </ScrollView>
    <Toast visible={toastVisible} message={toastMsg} onHide={() => setToastVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  headerBg: { paddingBottom: 32, alignItems: 'center' },
  avatarWrap: { alignItems: 'center', gap: 8 },
  avatar: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', marginBottom: 4, overflow: 'hidden' },
  avatarPhoto: { width: 88, height: 88, borderRadius: 44 },
  avatarBusyOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)',
  },
  // `right`, deliberately physical — do not "fix" these to `start`/`end`.
  // Direction is not stable here to resolve them against: the deployed HTML
  // ships `dir="rtl"` from `scripts/inject-pwa.mjs`, and `LanguageContext`
  // pins the document back to LTR about 400ms after load, on purpose (read the
  // comment there before touching either side). A logical offset therefore
  // resolves one way during that window and the other way after, and lands on
  // opposite sides on web and native besides. `start` was tried on 2026-09-15
  // and put both badges on the wrong side of the avatar in production. The app
  // expresses direction per component rather than trusting the document —
  // ~190 `flexDirection: isRTL ? …` call sites — and physical values are that
  // convention.
  //
  // The offsets sit the edit badge across the circle's rim rather than inside
  // it, where the parent's `overflow: hidden` clips its outer edge into a
  // semicircle; the ring keeps it legible on a photo of any colour.
  avatarEditBadge: {
    position: 'absolute', bottom: 2, right: -2, width: 28, height: 28, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2,
  },
  avatarRemoveBadge: {
    position: 'absolute', top: 0, right: 0, width: 22, height: 22, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
  },
  initials: { fontSize: 34 },
  userName: { fontSize: 22 },
  roleBadge: { paddingHorizontal: 14, paddingVertical: 5, borderRadius: 20, marginTop: 2 },
  roleText: { fontSize: TYPE.dense },
  section: { fontSize: TYPE.caption, marginBottom: 8 },
  infoCard: {},
  infoRow: { alignItems: 'center', padding: 14, gap: 12 },
  infoIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  infoLabel: { fontSize: TYPE.caption, lineHeight: 20, marginBottom: 2, fontFamily: 'Almarai_400Regular' },
  infoValue: { fontSize: TYPE.body, lineHeight: 24, fontFamily: 'Almarai_400Regular' },
  divider: { height: 1, marginHorizontal: 14 },
  tagSection: { padding: 14, gap: 8 },
  tagLabel: { fontSize: TYPE.caption },
  tags: { flexWrap: 'wrap', gap: 6 },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  tagText: { fontSize: TYPE.caption },
  settingRow: { alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, gap: 12 },
  settingLabel: { fontSize: TYPE.body },
  socialRow: { flexWrap: 'wrap', gap: 10 },
  // 48 > the 44-point minimum target.
  socialButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
