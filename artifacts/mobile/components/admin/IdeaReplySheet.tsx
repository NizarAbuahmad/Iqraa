/**
 * An admin's answer to one «اقترح ميزة» idea: pick a status, optionally write one line. Saving calls
 * `answerIdea`; the author is pushed by the API if anything changed. The reply is the admin's own words:
 * the API refuses banned wording and anything over 300 characters, and its error shows under the box.
 * The counter counts code points, as the API does (the TextInput's maxLength counts UTF-16 units).
 */
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { IDEA_STATUSES, answerIdea, ideaStatusLabel, type IdeaStatus } from '@/services/ideaReplies';

export interface IdeaReplyTarget { id: string; comment: string; status: IdeaStatus; reply: string }

export function IdeaReplySheet({ item, ar, isRTL, onClose, onSaved }: {
  item: IdeaReplyTarget | null;
  ar: boolean;
  isRTL: boolean;
  onClose: () => void;
  onSaved: (next: { id: string; status: IdeaStatus; reply: string }) => void;
}) {
  const colors = useColors();
  // State starts from the idea and is never reset by a re-render: the caller keys the sheet on the
  // idea's id, so another idea mounts a fresh sheet and a parent re-render keeps the draft.
  const [status, setStatus] = useState<IdeaStatus>(item?.status ?? 'received');
  const [reply, setReply] = useState(item?.reply ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!item) return null;
  const lang = ar ? 'ar' : 'en';
  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';
  const count = [...reply].length;

  const save = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const r = await answerIdea(item.id, { status, reply });
      onSaved({ id: item.id, status: r.status, reply: r.reply });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardSafeView style={styles.scrim}>
        <View style={[styles.card, { backgroundColor: colors.card, borderRadius: RADIUS.lg }]}>
          <Text style={[styles.title, { color: colors.foreground, textAlign: align }]}>
            {ar ? 'الردّ على الاقتراح' : 'Reply to the idea'}
          </Text>
          <Text numberOfLines={4} style={[styles.quote, { color: colors.mutedForeground, textAlign: align }]}>
            {item.comment}
          </Text>
          <View style={[styles.chips, { flexDirection: row }]}>
            {IDEA_STATUSES.map(s => {
              const on = s === status;
              return (
                <Pressable
                  key={s}
                  onPress={() => setStatus(s)}
                  accessibilityRole="button"
                  aria-selected={on}
                  style={[styles.chip, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : 'transparent' }]}
                >
                  <Text style={[styles.chipText, { color: on ? colors.primaryForeground : colors.foreground }]}>
                    {ideaStatusLabel(s, lang)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={reply}
            onChangeText={v => { setReply(v); if (error) setError(''); }}
            placeholder={ar ? 'ردّ قصير (اختياري)' : 'A short reply (optional)'}
            placeholderTextColor={colors.mutedForeground}
            multiline
            maxLength={300}
            accessibilityLabel={ar ? 'ردّ' : 'Reply'}
            style={[styles.input, { color: colors.foreground, borderColor: colors.border, textAlign: align }]}
          />
          <Text style={[styles.counter, { color: count > 300 ? colors.destructive : colors.mutedForeground, textAlign: align }]}>
            {count}/300
          </Text>
          {!!error && <Text style={[styles.error, { color: colors.destructive, textAlign: align }]}>{error}</Text>}
          <View style={[styles.actions, { flexDirection: row }]}>
            <Pressable onPress={onClose} accessibilityRole="button" style={styles.cancel}>
              <Text style={[styles.cancelText, { color: colors.mutedForeground }]}>{ar ? 'إلغاء' : 'Cancel'}</Text>
            </Pressable>
            <Pressable
              onPress={() => { void save(); }}
              disabled={busy}
              accessibilityRole="button"
              aria-disabled={busy}
              style={[styles.save, { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 }]}
            >
              {busy ? <ActivityIndicator color={colors.primaryForeground} /> : (
                <Text style={[styles.saveText, { color: colors.primaryForeground }]}>{ar ? 'حفظ' : 'Save'}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'center', padding: SPACE.lg, backgroundColor: 'rgba(0,0,0,0.4)' },
  card: { padding: SPACE.lg, gap: SPACE.md, maxWidth: 520, width: '100%', alignSelf: 'center' },
  title: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  quote: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 21 },
  chips: { flexWrap: 'wrap', gap: SPACE.sm },
  chip: { borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, minHeight: 44, justifyContent: 'center' },
  chipText: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption },
  input: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, minHeight: 88, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlignVertical: 'top' },
  counter: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.dense },
  error: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
  actions: { gap: SPACE.sm, justifyContent: 'flex-end' },
  cancel: { paddingHorizontal: SPACE.lg, minHeight: 44, justifyContent: 'center' },
  cancelText: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.body },
  save: { borderRadius: RADIUS.md, paddingHorizontal: SPACE.xl, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  saveText: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body },
});
