/**
 * Whether this teacher closed the first-run checklist on this device.
 *
 * On the device, per account, like the Academy card (`academyStorage.ts`): a
 * preference about this phone's Create screen does not earn a schema change. The
 * cost is that a second device shows the card again until a first result exists.
 * A broken store reads as closed — a card that cannot be closed must not come
 * back at every launch.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { firstRunClosedKey } from './firstRun.ts';

export async function isFirstRunClosed(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(firstRunClosedKey(userId))) !== null;
  } catch {
    return true;
  }
}

export async function setFirstRunClosed(userId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(firstRunClosedKey(userId), '1');
  } catch {
    // best-effort: worst case the card shows again next launch
  }
}
