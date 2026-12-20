/**
 * «بلّغ عن مشكلة» — a teacher tells an administrator that a catalog question looks wrong.
 *
 * The reason is optional and capped at 500 characters. `onSubmit` throws to keep the sheet open for a retry; the
 * screen decides what a failure means (see `services/questionBankReport.ts`). Mounted only while open.
 */
import React, { useRef, useState } from 'react';
import { displayLtr } from '@/services/mathCalc';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { REPORT_REASON_MAX, capReason } from '@/services/questionBankReport';
import { toArabicDigits } from '@/services/labFormat';

export function ReportQuestionModal({
  visible,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  /** Resolves when the report was sent; rejects to keep the sheet open. */
  onSubmit: (reason: string) => Promise<void>;
}) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const inFlight = useRef(false);
  const send = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await onSubmit(reason);
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const close = () => { if (!busy) onClose(); };
  const count = lang === 'ar' ? toArabicDigits(String(reason.length)) : String(reason.length);
  const max = lang === 'ar' ? toArabicDigits(String(REPORT_REASON_MAX)) : String(REPORT_REASON_MAX);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <KeyboardSafeView>
        <View style={styles.root}>
          <Pressable
            style={[StyleSheet.absoluteFill, styles.scrim]}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={t('qbReportCancel')}
          />
          <View style={[styles.sheet, { backgroundColor: colors.background }]}>
            <Text style={[styles.title, { color: colors.foreground, textAlign: align }]} accessibilityRole="header">
              {t('qbReportTitle')}
            </Text>
            <Text style={[styles.hint, { color: colors.mutedForeground, textAlign: align }]}>{t('qbReportHint')}</Text>
            <Text style={[styles.label, { color: colors.foreground, textAlign: align }]}>{t('qbReportReasonLabel')}</Text>
            <TextInput
              value={reason}
              onChangeText={v => setReason(capReason(v))}
              multiline
              maxLength={REPORT_REASON_MAX}
              editable={!busy}
              accessibilityLabel={t('qbReportReasonLabel')}
              style={[
                styles.input,
                { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card, textAlign: align, writingDirection: isRTL ? 'rtl' : 'ltr' },
              ]}
            />
            <Text style={[styles.counter, { color: colors.mutedForeground, textAlign: align }]}>{displayLtr(`${count} / ${max}`)}</Text>
            {failed ? (
              <Text style={[styles.hint, { color: colors.destructive, textAlign: align }]} accessibilityRole="alert">
                {t('qbReportFailed')}
              </Text>
            ) : null}
            <View style={[styles.actions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Pressable
                onPress={() => { void send(); }}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={t('qbReportSend')}
                aria-disabled={busy}
                style={[styles.btn, { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 }]}
              >
                {busy
                  ? <ActivityIndicator color={colors.primaryForeground} />
                  : <Text style={[styles.btnText, { color: colors.primaryForeground }]}>{t('qbReportSend')}</Text>}
              </Pressable>
              <Pressable
                onPress={close}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={t('qbReportCancel')}
                aria-disabled={busy}
                style={[styles.btn, { borderWidth: 1, borderColor: colors.border }]}
              >
                <Text style={[styles.btnText, { color: colors.foreground }]}>{t('qbReportCancel')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { padding: SPACE.lg, gap: SPACE.sm, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg },
  title: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  hint: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24 },
  label: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body },
  input: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, minHeight: 96, textAlignVertical: 'top', fontSize: TYPE.body, fontFamily: 'Almarai_400Regular' },
  counter: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body },
  actions: { gap: SPACE.md, marginTop: SPACE.sm },
  btn: { flex: 1, minHeight: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.md },
  btnText: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body },
});
