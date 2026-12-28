import React, { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { OrderAsk } from '@workspace/curriculum/islamic';
import { islamicSlug } from '@workspace/curriculum/islamic';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ListenButton } from './ListenButton';

/** Put the book's steps in order by tapping them one after another. A wrong tap costs a star and changes nothing. */
export function OrderView({ activity, onDone }: { activity: OrderAsk; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const [picked, setPicked] = useState<number[]>([]);
  const [wrong, setWrong] = useState(false);
  const attempts = useRef(1);
  const doneRef = useRef(false);
  const finished = picked.length === activity.steps.length;

  const tap = (i: number) => {
    if (doneRef.current) return;
    if (i === picked.length) {
      setWrong(false);
      setPicked(p => [...p, i]);
      if (i === activity.steps.length - 1) {
        doneRef.current = true;
        onDone(starsForAttempts(attempts.current));
      }
    } else {
      attempts.current += 1;
      setWrong(true);
    }
  };

  const row = { flexDirection: isRTL ? ('row-reverse' as const) : ('row' as const), alignItems: 'center' as const, gap: SPACE.sm };
  const text = { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, lineHeight: TYPE.bodyLg * 1.7, textAlign: 'center' as const, writingDirection: 'rtl' as const, flexShrink: 1 };

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>{t('islamicAskOrder')}</Text>
      {picked.map((i, n) => (
        <View key={`p${i}`} style={row}>
          <View
            aria-selected
            aria-disabled
            style={{ flex: 1, minHeight: 64, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 3, borderColor: colors.primary, backgroundColor: colors.selected }}
          >
            <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg }}>{n + 1}</Text>
            <Text style={[text, { flex: 1 }]}>{activity.steps[i]}</Text>
          </View>
          <ListenButton slug={islamicSlug(activity.steps[i])} />
        </View>
      ))}
      {finished
        ? null
        : activity.shown
            .filter(i => !picked.includes(i))
            .map(i => (
              <View key={`s${i}`} style={row}>
                <Pressable
                  onPress={() => tap(i)}
                  accessibilityRole="button"
                  accessibilityLabel={activity.steps[i]}
                  style={{ flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 3, borderColor: colors.border, backgroundColor: colors.card }}
                >
                  <Text style={text}>{activity.steps[i]}</Text>
                </Pressable>
                <ListenButton slug={islamicSlug(activity.steps[i])} />
              </View>
            ))}
      {finished || wrong ? (
        <Text style={{ color: finished ? colors.primary : colors.mutedForeground, fontFamily: finished ? 'ReadexPro_700Bold' : undefined, fontSize: TYPE.body, textAlign: 'center' }}>
          {t(finished ? 'musicCorrect' : 'musicTryAgain')}
        </Text>
      ) : null}
    </View>
  );
}
