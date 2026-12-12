import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CLEFS, SOLFEGE, isLine, solfegeAt, type StaffReadActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { notePhrase } from '@/services/music/staff';
import { shuffledOrder } from '@/services/music/order';
import { playEvents, stopClip } from '@/services/music/playClip';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { ClefDrawing, StaffNotation } from './StaffNotation';

/**
 * Grade 4's staff lesson. Four ways to ask about the treble staff; none needs sound, so a child who cannot hear can
 * finish it. A correct answer plays the note. `place` is select-then-confirm: a tap moves a ghost note, «تأكيد» submits.
 * Option keys: `name` — index in `choices`; `line-or-space` — 0 line, 1 space; `clef` — index in CLEFS; `place` — position.
 */
export function StaffReadView({ activity, onDone }: { activity: StaffReadActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { mode, pos } = activity;
  const optionCount = mode === 'name' ? activity.choices!.length : mode === 'line-or-space' ? 2 : mode === 'clef' ? CLEFS.length : 0;
  const order = useMemo(() => shuffledOrder(optionCount), [activity.id, optionCount]);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);

  // State lags a frame; a second tap in that frame must not report the same activity twice.
  const doneRef = useRef(false);

  useEffect(() => {
    doneRef.current = false;
    setWrong([]);
    setAttempts(0);
    setSolved(false);
    setPicked(null);
    return () => stopClip();
  }, [activity.id]);

  const correctKey = mode === 'name' ? activity.answer! : mode === 'line-or-space' ? (isLine(pos) ? 0 : 1) : mode === 'clef' ? 0 : pos;
  const nameOf = (solfegeIndex: number) => SOLFEGE[solfegeIndex]![lang === 'ar' ? 'ar' : 'en'];

  const submit = (key: number) => {
    if (solved || doneRef.current || wrong.includes(key)) return;
    const next = attempts + 1;
    setAttempts(next);
    if (key === correctKey) {
      doneRef.current = true;
      setSolved(true);
      setPicked(null);
      if (mode !== 'clef') void playEvents(notePhrase(pos).events);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, key]);
      setPicked(null);
    }
  };

  const prompt =
    mode === 'name' ? t('musicStaffNamePrompt') : mode === 'line-or-space' ? t('musicStaffLinePrompt') : mode === 'clef' ? t('musicStaffClefPrompt') : t('musicStaffPlacePrompt', nameOf(solfegeAt(pos)));
  const message = solved ? 'musicCorrect' : wrong.length > 0 ? 'musicTryAgain' : null;

  return (
    <View style={{ gap: SPACE.md }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: 'center' }}>{prompt}</Text>

      {mode === 'name' || mode === 'line-or-space' ? <StaffNotation note={pos} label={t('musicStaffImage')} /> : null}
      {mode === 'name' || mode === 'line-or-space' ? (
        <View style={{ flexDirection: 'row', gap: SPACE.sm, justifyContent: 'center', flexWrap: 'wrap' }}>
          {order.map(k => {
            const right = solved && k === correctKey;
            const label = mode === 'name' ? nameOf(activity.choices![k]!) : t(k === 0 ? 'musicStaffOnLine' : 'musicStaffInSpace');
            return <ActionButton key={k} label={label} outline={!right} disabled={wrong.includes(k) || (solved && !right)} onPress={() => submit(k)} />;
          })}
        </View>
      ) : null}

      {mode === 'place' ? (
        <>
          <StaffNotation
            note={solved ? pos : undefined}
            ghost={solved ? null : picked}
            onTap={solved ? undefined : p => setPicked(p)}
            blocked={wrong}
            bandLabel={p => t('musicStaffPosN', p + 1)}
            label={t('musicStaffImage')}
          />
          <ActionButton label={t('musicStaffCheck')} disabled={solved || picked === null} onPress={() => picked !== null && submit(picked)} />
        </>
      ) : null}

      {mode === 'clef' ? (
        <View style={{ flexDirection: 'row', gap: SPACE.sm, direction: 'ltr' }}>
          {order.map((k, position) => {
            const isWrong = wrong.includes(k);
            const right = solved && k === correctKey;
            return (
              <Pressable
                key={k}
                onPress={() => submit(k)}
                disabled={solved || isWrong}
                accessibilityRole="button"
                accessibilityLabel={t('musicClefN', position + 1)}
                aria-disabled={solved || isWrong}
                style={{
                  flex: 1,
                  minHeight: 44,
                  padding: SPACE.sm,
                  borderRadius: RADIUS.lg,
                  borderWidth: 3,
                  borderColor: right ? colors.primary : colors.border,
                  backgroundColor: right ? colors.selected : colors.card,
                  opacity: isWrong && !solved ? 0.35 : 1,
                }}
              >
                <ClefDrawing clef={CLEFS[k]!} label={t('musicClefN', position + 1)} />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {message ? <Text style={{ color: solved ? colors.primary : colors.mutedForeground, fontFamily: solved ? 'ReadexPro_700Bold' : undefined, textAlign: 'center' }}>{t(message)}</Text> : null}
    </View>
  );
}
