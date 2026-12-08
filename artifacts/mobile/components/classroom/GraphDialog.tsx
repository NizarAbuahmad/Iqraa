import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { Ionicons } from '@expo/vector-icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { DECK_ACCENT, DECK_BORDER, DECK_CARD_BG, DECK_MUTED, DECK_TEXT } from '@/services/deckTheme';
import { MAX_EXPR_LENGTH } from '@/services/mathExpr';

export type GraphDialogLabels = {
  title: string; fieldLabel: string; placeholder: string; submit: string; cancel: string; hint: string;
  /** The checkbox: mark where the curve meets the axes and where it turns. */
  mark: string;
};

/** Tap-to-add characters the keyboard hides. They are appended to the field. */
const SYMBOLS = ['x²', '^', '√', 'π', '÷', '×', '(', ')'] as const;

/**
 * Asks for one equation to draw on the page (`y = x² − 4`, `x = 3`). The screen decides whether it
 * can be drawn: a refusal comes back as `error`, under the field, and the dialog stays open so the
 * teacher can fix it. A `<Modal>` is its own window, so it carries its own `KeyboardSafeView`.
 */
export function GraphDialog({ visible, isRTL, error, labels, onSubmit, onCancel }: {
  visible: boolean;
  isRTL: boolean;
  /** Already translated; null when there is nothing to say. */
  error: string | null;
  labels: GraphDialogLabels;
  onSubmit: (equation: string, mark: boolean) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState('');
  const [mark, setMark] = useState(false);
  useEffect(() => {
    if (visible) setText('');
  }, [visible]);
  const clean = text.trim();
  const canSubmit = clean.length > 0;
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const submit = () => {
    if (canSubmit) onSubmit(clean, mark);
  };
  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onCancel}>
      <KeyboardSafeView>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={[styles.heading, { fontFamily: 'ReadexPro_500Medium', textAlign: isRTL ? 'right' : 'left' }]}>
              {labels.title}
            </Text>
            <TextInput
              value={text}
              onChangeText={setText}
              autoFocus
              maxLength={MAX_EXPR_LENGTH}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={submit}
              accessibilityLabel={labels.fieldLabel}
              placeholder={labels.placeholder}
              placeholderTextColor={DECK_MUTED}
              style={[styles.input, { textAlign: isRTL ? 'right' : 'left', fontFamily: 'Almarai_400Regular' }]}
            />
            <View style={[styles.symbols, { flexDirection: rowDir }]}>
              {SYMBOLS.map(sym => (
                <Pressable
                  key={sym}
                  onPress={() => setText(t => (t.length + sym.length <= MAX_EXPR_LENGTH ? t + sym : t))}
                  accessibilityRole="button"
                  accessibilityLabel={sym}
                  style={styles.symbol}
                >
                  <Text style={[styles.symbolText, { fontFamily: 'Almarai_400Regular' }]}>{sym}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={() => setMark(m => !m)}
              accessibilityRole="checkbox"
              aria-checked={mark}
              style={[styles.markRow, { flexDirection: rowDir }]}
            >
              <Ionicons name={mark ? 'checkbox' : 'square-outline'} size={20} color={mark ? DECK_ACCENT : DECK_MUTED} />
              <Text style={[styles.markText, { fontFamily: 'Almarai_400Regular' }]}>{labels.mark}</Text>
            </Pressable>
            <Text style={[styles.hint, { textAlign: isRTL ? 'right' : 'left', fontFamily: 'Almarai_400Regular' }]}>
              {labels.hint}
            </Text>
            {error ? (
              <Text accessibilityRole="alert" style={[styles.error, { textAlign: isRTL ? 'right' : 'left', fontFamily: 'Almarai_400Regular' }]}>
                {error}
              </Text>
            ) : null}
            <View style={[styles.buttons, { flexDirection: rowDir }]}>
              <Pressable onPress={onCancel} accessibilityRole="button" style={styles.btn}>
                <Text style={[styles.btnText, { color: DECK_MUTED, fontFamily: 'Almarai_400Regular' }]}>{labels.cancel}</Text>
              </Pressable>
              <Pressable
                onPress={submit}
                disabled={!canSubmit}
                accessibilityRole="button"
                style={[styles.btn, styles.btnPrimary, { opacity: canSubmit ? 1 : 0.4 }]}
              >
                <Text style={[styles.btnText, { color: '#FFFFFF', fontFamily: 'ReadexPro_500Medium' }]}>{labels.submit}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACE.xxl, backgroundColor: 'rgba(0,0,0,0.4)' },
  card: {
    width: '100%', maxWidth: 460, padding: SPACE.xl, gap: SPACE.md, borderRadius: RADIUS.xl,
    backgroundColor: DECK_CARD_BG, borderWidth: 1, borderColor: DECK_BORDER,
  },
  heading: { fontSize: TYPE.bodyLg, color: DECK_TEXT },
  input: {
    height: 48, borderWidth: 1, borderColor: DECK_BORDER, borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.md, fontSize: TYPE.bodyLg, color: DECK_TEXT,
  },
  symbols: { flexWrap: 'wrap', gap: SPACE.sm },
  symbol: {
    minWidth: 44, height: 44, paddingHorizontal: SPACE.md, alignItems: 'center', justifyContent: 'center',
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: DECK_BORDER, backgroundColor: DECK_CARD_BG,
  },
  symbolText: { fontSize: TYPE.bodyLg, color: DECK_TEXT },
  markRow: { alignItems: 'center', gap: SPACE.sm, minHeight: 44 },
  markText: { fontSize: TYPE.label, color: DECK_TEXT },
  hint: { fontSize: TYPE.caption, color: DECK_MUTED },
  error: { fontSize: TYPE.caption, color: '#B91C1C' },
  buttons: { gap: SPACE.md, justifyContent: 'flex-end' },
  btn: { paddingHorizontal: SPACE.xl, paddingVertical: SPACE.md, borderRadius: RADIUS.md, alignItems: 'center' },
  btnPrimary: { backgroundColor: DECK_ACCENT },
  btnText: { fontSize: TYPE.label },
});
