/**
 * Post-result feedback pop-up — «هل أعجبتك هذه النتيجة؟».
 *
 * It replaced the inline «هل كان هذا مفيدًا؟» card that sat at the bottom of a
 * result and was scrolled past. The call sites are unchanged: every one mounts
 * this only while a result is on screen (`result && !loading`), so ONE MOUNT IS
 * ONE RESULT — the timer below runs once per mount, and a regenerate (which
 * clears the result first) asks again for the new paper.
 *
 * Flow: happy → sent at once; not happy → quick-pick reasons + an optional
 * comment, then Send. «لاحقًا» closes it for this result; «عدم الإظهار مرة
 * أخرى» turns it off for this account on this device (`feedbackPrompt.ts`; the
 * Profile switch turns it back on).
 *
 * The body holds a text input inside a `<Modal>`, so it is wrapped in
 * `KeyboardSafeView` (CLAUDE.md: a Modal is its own window the root Stack's
 * wrapper cannot reach).
 *
 * Same lesson as before: `apiFetch` resolves for any HTTP status, so success is
 * `res.ok`, never "the await returned" — and a failure keeps what was typed.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/services/apiClient';
import { trackEvent } from '@/services/analytics';
import { textOn } from '@/services/readableColor';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import type { TranslationKey } from '@/services/i18n';
import {
  FEEDBACK_COMMENT_MAX,
  FEEDBACK_REASONS,
  PROMPT_DELAY_MS,
  buildFeedbackBody,
  shouldPrompt,
  type FeedbackRating,
  type FeedbackReason,
} from '@/services/feedbackPrompt';
import { isFeedbackPromptOff, setFeedbackPromptOff } from '@/services/feedbackPromptStorage';
import { KeyboardSafeView } from './KeyboardSafeView';

type Props = {
  /** Matches workspace.ts's MaterialType — 'lesson' | 'worksheet' | 'quiz' | 'flow' | 'activity' | 'slides'. */
  materialType: string;
  /** toolCatalog id, e.g. 'lesson-plan', 'worksheet', 'quiz'. */
  toolId: string;
};

const THANKS_MS = 1400;

export function FeedbackWidget({ materialType, toolId }: Props) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [visible, setVisible] = useState(false);
  const [stage, setStage] = useState<'ask' | 'improve' | 'thanks'>('ask');
  const [reasons, setReasons] = useState<FeedbackReason[]>([]);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const align = isRTL ? 'right' : 'left';
  const rowDir = isRTL ? 'row-reverse' : 'row';

  // Open once, a moment after the result appears — and never for an account
  // that turned it off (a store that cannot be read counts as "off").
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void isFeedbackPromptOff(userId).then(off => {
      if (cancelled || !shouldPrompt({ userId, off })) return;
      timer = setTimeout(() => {
        if (!cancelled) setVisible(true);
      }, PROMPT_DELAY_MS);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [userId]);

  // After the thank-you, close by itself.
  useEffect(() => {
    if (stage !== 'thanks') return;
    const timer = setTimeout(() => setVisible(false), THANKS_MS);
    return () => clearTimeout(timer);
  }, [stage]);

  const close = () => {
    if (!submitting) setVisible(false);
  };

  const never = () => {
    if (submitting) return;
    if (userId) void setFeedbackPromptOff(userId, true);
    trackEvent('feedback_prompt_off', { materialType, toolId });
    setVisible(false);
  };

  const send = async (rating: FeedbackRating) => {
    if (submitting) return;
    setSubmitting(true);
    setFailed(false);
    try {
      const res = await apiFetch('/feedback', {
        method: 'POST',
        body: JSON.stringify(buildFeedbackBody({ materialType, toolId, rating, reasons, comment })),
      });
      if (!res.ok) throw new Error(`feedback failed: ${res.status}`);
      trackEvent('feedback_submitted', { rating, materialType, toolId });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setStage('thanks');
    } catch {
      // Say so: a teacher who typed a comment must know it did not send.
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleReason = (r: FeedbackReason) => {
    Haptics.selectionAsync();
    setReasons(cur => (cur.includes(r) ? cur.filter(x => x !== r) : [...cur, r]));
  };

  const happy = colors.primary;
  const unhappy = colors.destructive;

  return (
    <Modal transparent visible={visible} animationType="fade" statusBarTranslucent onRequestClose={close}>
      <KeyboardSafeView style={styles.fill}>
        {/* The backdrop is a SIBLING behind the card, not its parent: with a parent Pressable, a
            click in the text input still reached the backdrop's onPress on web and closed the
            pop-up mid-typing (found in the browser, 2026-12). */}
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityLabel={t('feedbackPromptLater')}
          />
          <View
            style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
            accessibilityViewIsModal
          >
            {stage === 'thanks' ? (
              <View style={[styles.thanksRow, { flexDirection: rowDir }]}>
                <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
                <Text style={[styles.thanks, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
                  {t('feedbackPromptThanks')}
                </Text>
              </View>
            ) : (
              <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
                <Text style={[styles.title, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}>
                  {t('feedbackPromptTitle')}
                </Text>

                {stage === 'ask' && (
                  <View style={[styles.choices, { flexDirection: rowDir }]}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={submitting}
                      onPress={() => void send('up')}
                      style={[styles.choice, { backgroundColor: happy, opacity: submitting ? 0.6 : 1 }]}
                    >
                      {submitting ? (
                        <ActivityIndicator color={textOn(happy)} />
                      ) : (
                        <>
                          <Ionicons name="thumbs-up-outline" size={20} color={textOn(happy)} />
                          <Text style={[styles.choiceText, { color: textOn(happy), fontFamily: 'ReadexPro_600SemiBold' }]}>
                            {t('feedbackPromptHappy')}
                          </Text>
                        </>
                      )}
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={submitting}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setStage('improve');
                      }}
                      style={[styles.choice, { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: unhappy }]}
                    >
                      <Ionicons name="thumbs-down-outline" size={20} color={unhappy} />
                      <Text style={[styles.choiceText, { color: unhappy, fontFamily: 'ReadexPro_600SemiBold' }]}>
                        {t('feedbackPromptNotHappy')}
                      </Text>
                    </Pressable>
                  </View>
                )}

                {stage === 'improve' && (
                  <View style={{ gap: SPACE.md, marginTop: SPACE.md }}>
                    <Text style={[styles.label, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                      {t('feedbackPromptReasonsLabel')}
                    </Text>
                    <View style={[styles.chips, { flexDirection: rowDir }]}>
                      {FEEDBACK_REASONS.map(r => {
                        const on = reasons.includes(r);
                        return (
                          <Pressable
                            key={r}
                            accessibilityRole="checkbox"
                            aria-checked={on}
                            onPress={() => toggleReason(r)}
                            style={[
                              styles.chip,
                              {
                                borderColor: on ? colors.primary : colors.border,
                                backgroundColor: on ? colors.primary : 'transparent',
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                { color: on ? textOn(colors.primary) : colors.foreground, fontFamily: 'Almarai_400Regular' },
                              ]}
                            >
                              {t(`feedbackReason_${r}` as TranslationKey)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <TextInput
                      value={comment}
                      onChangeText={setComment}
                      placeholder={t('feedbackPromptCommentPlaceholder')}
                      placeholderTextColor={colors.mutedForeground}
                      accessibilityLabel={t('feedbackPromptCommentPlaceholder')}
                      multiline
                      maxLength={FEEDBACK_COMMENT_MAX - 100}
                      editable={!submitting}
                      style={[
                        styles.input,
                        { color: colors.foreground, borderColor: colors.border, borderRadius: colors.radius, fontFamily: 'Almarai_400Regular', textAlign: align },
                      ]}
                    />
                    {failed && (
                      <Text style={[styles.failed, { color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                        {t('feedbackPromptFailed')}
                      </Text>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      disabled={submitting}
                      onPress={() => void send('down')}
                      style={[styles.send, { backgroundColor: colors.primary, opacity: submitting ? 0.6 : 1 }]}
                    >
                      {submitting ? (
                        <ActivityIndicator color={textOn(colors.primary)} />
                      ) : (
                        <Text style={[styles.sendText, { color: textOn(colors.primary), fontFamily: 'ReadexPro_600SemiBold' }]}>
                          {t('feedbackPromptSend')}
                        </Text>
                      )}
                    </Pressable>
                  </View>
                )}

                {stage === 'ask' && failed && (
                  <Text style={[styles.failed, { color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: align, marginTop: SPACE.md }]}>
                    {t('feedbackPromptFailed')}
                  </Text>
                )}

                <View style={[styles.footer, { flexDirection: rowDir }]}>
                  <Pressable accessibilityRole="button" disabled={submitting} onPress={close} style={styles.footerBtn}>
                    <Text style={[styles.footerText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
                      {t('feedbackPromptLater')}
                    </Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={submitting} onPress={never} style={styles.footerBtn}>
                    <Text style={[styles.footerText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textDecorationLine: 'underline' }]}>
                      {t('feedbackPromptNever')}
                    </Text>
                  </Pressable>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', padding: SPACE.xl },
  card: { width: '100%', maxWidth: 420, maxHeight: '90%', borderRadius: RADIUS.lg, borderWidth: 1, padding: SPACE.xl },
  title: { fontSize: TYPE.bodyLg, lineHeight: 26 },
  choices: { gap: SPACE.md, marginTop: SPACE.lg },
  choice: { flex: 1, minHeight: 48, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm },
  choiceText: { fontSize: TYPE.body },
  label: { fontSize: TYPE.caption },
  chips: { flexWrap: 'wrap', gap: SPACE.sm },
  chip: { minHeight: 44, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: TYPE.label },
  input: { borderWidth: 1, paddingHorizontal: SPACE.md, paddingVertical: SPACE.md, fontSize: TYPE.body, minHeight: 80, textAlignVertical: 'top' },
  send: { minHeight: 48, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontSize: TYPE.body },
  failed: { fontSize: TYPE.label, lineHeight: 21 },
  footer: { justifyContent: 'space-between', alignItems: 'center', marginTop: SPACE.md },
  footerBtn: { minHeight: 44, paddingHorizontal: SPACE.sm, justifyContent: 'center' },
  footerText: { fontSize: TYPE.caption },
  thanksRow: { alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.sm },
  thanks: { fontSize: TYPE.bodyLg, flex: 1 },
});
