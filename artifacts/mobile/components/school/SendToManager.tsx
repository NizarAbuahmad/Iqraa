/**
 * «أرسل للمدير» (spec 2026-12-04-school-manager-design.md §4): a teacher in a school sends one of
 * their own items to the school's manager with an optional note. Shown only to a teacher who is a
 * member of a school. The sheet says what happens («ستبقى نسخة لدى المدرسة»); sending the same
 * unchanged item again just says it is already with the manager.
 *
 * It holds a text input inside a `<Modal>`, so its body is wrapped in `KeyboardSafeView`.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useMySchool } from '@/hooks/useMySchool';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { sendForReviewApi, type ReviewKind } from '@/services/school';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { SEND_NOTICE_AR, SEND_NOTICE_EN } from '@/services/schoolReviewView';
import { readableOn } from '@/services/readableColor';
import { ICON } from '@/constants/icons';
import { SPACE, TYPE } from '@/constants/theme';

export function SendToManager({ kind, sourceId, title, onSent }: { kind: ReviewKind; sourceId: string; title: string; onSent?: (created: boolean) => void }) {
  const colors = useColors();
  const { isRTL, lang } = useLanguage();
  const ar = lang === 'ar';
  const { user } = useAuth();
  const { data } = useMySchool(user?.role === 'teacher');
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<null | boolean>(null);
  if (user?.role !== 'teacher' || !data?.school) return null;

  const close = () => { if (!busy) { setOpen(false); setNote(''); setError(''); setDone(null); } };
  const send = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const out = await sendForReviewApi(kind, sourceId, note.trim());
      setDone(out.created);
      onSent?.(out.created);
    } catch (e) {
      setError(schoolErrorMessage(e, ar ? 'ar' : 'en'));
    } finally {
      setBusy(false);
    }
  };
  const align = isRTL ? 'right' : 'left';
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const ink = readableOn(colors.primary, colors.card);
  const label = ar ? 'أرسل للمدير' : 'Send to the manager';

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)}
        style={[styles.trigger, { borderColor: ink, borderRadius: colors.radius, flexDirection: rowDir }]}>
        <Ionicons name="paper-plane-outline" size={ICON.md} color={ink} />
        <Text style={[styles.triggerText, { color: ink }]}>{label}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <KeyboardSafeView style={styles.backdrop}>
          <View style={[styles.sheet, { backgroundColor: colors.card, borderRadius: colors.radius }]}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.foreground, textAlign: align }]}>{label}</Text>
            <Text numberOfLines={2} style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>{title}</Text>
            {done === null ? (
              <>
                <TextInput
                  value={note} onChangeText={setNote} multiline maxLength={1000}
                  placeholder={ar ? 'ملاحظة للمدير (اختياري)' : 'A note for the manager (optional)'}
                  placeholderTextColor={colors.mutedForeground}
                  accessibilityLabel={ar ? 'ملاحظة للمدير' : 'Note for the manager'}
                  style={[styles.input, { color: colors.foreground, borderColor: colors.border, borderRadius: colors.radius, textAlign: align }]}
                />
                <Text style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>{ar ? SEND_NOTICE_AR : SEND_NOTICE_EN}</Text>
                {!!error && <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.destructive, textAlign: align }]}>{error}</Text>}
                <View style={[styles.actions, { flexDirection: rowDir }]}>
                  <Pressable accessibilityRole="button" aria-disabled={busy} disabled={busy} onPress={() => void send()}
                    style={[styles.primary, { backgroundColor: colors.primary, borderRadius: colors.radius, opacity: busy ? 0.6 : 1 }]}>
                    {busy ? <ActivityIndicator color={colors.primaryForeground} /> : (
                      <Text style={[styles.primaryText, { color: colors.primaryForeground }]}>{ar ? 'إرسال' : 'Send'}</Text>
                    )}
                  </Pressable>
                  <Pressable accessibilityRole="button" aria-disabled={busy} disabled={busy} onPress={close} style={styles.secondary}>
                    <Text style={[styles.secondaryText, { color: colors.foreground }]}>{ar ? 'إلغاء' : 'Cancel'}</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.foreground, textAlign: align }]}>
                  {done ? (ar ? 'أُرسلت إلى المدير.' : 'Sent to the manager.') : (ar ? 'هذه النسخة عند المدير بالفعل.' : 'The manager already has this version.')}
                </Text>
                <Pressable accessibilityRole="button" onPress={close} style={[styles.primary, { backgroundColor: colors.primary, borderRadius: colors.radius }]}>
                  <Text style={[styles.primaryText, { color: colors.primaryForeground }]}>{ar ? 'تم' : 'Done'}</Text>
                </Pressable>
              </>
            )}
          </View>
        </KeyboardSafeView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { alignItems: 'center', justifyContent: 'center', gap: SPACE.sm, minHeight: 44, paddingHorizontal: SPACE.md, borderWidth: 1.5 },
  triggerText: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: SPACE.lg },
  sheet: { padding: SPACE.lg, gap: SPACE.md, maxWidth: 520, width: '100%', alignSelf: 'center' },
  heading: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  body: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body },
  input: { minHeight: 96, borderWidth: 1, padding: SPACE.md, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlignVertical: 'top' },
  actions: { gap: SPACE.sm, alignItems: 'center' },
  primary: { minHeight: 44, minWidth: 96, paddingHorizontal: SPACE.lg, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label },
  secondary: { minHeight: 44, paddingHorizontal: SPACE.md, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.label },
});
