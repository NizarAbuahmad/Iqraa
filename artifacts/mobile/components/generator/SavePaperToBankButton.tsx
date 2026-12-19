/**
 * The «احفظ أسئلة الورقة في بنكي» button under a generator's paper. A secondary, full-width button: the paper's own
 * save and export stay the screen's main actions. Its margin matches the action row it sits above. Colours come from `Button` (`useColors()`), so dark mode and a
 * corner's theme follow.
 */
import React from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';

export function SavePaperToBankButton({ label, busy, onPress }: { label: string; busy: boolean; onPress: () => void }) {
  return (
    <View style={{ marginTop: 12, marginHorizontal: 20 }}>
      <Button label={label} variant="secondary" fullWidth loading={busy} onPress={onPress} />
    </View>
  );
}
