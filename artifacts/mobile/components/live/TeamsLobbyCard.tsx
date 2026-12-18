/**
 * The host's team controls in the lobby: how many teams, «وزّع الفرق», and once
 * dealt the players grouped by team with a reshuffle and «بلا فرق». The server
 * deals and refuses what cannot work; this card only asks, and shows what the
 * server sent. Everything is sized by the host screen's projector scale.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { Button } from '@/components/ui/Button';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { liveNum, type HostGame } from '@/services/liveGame';
import { MAX_TEAMS, MIN_TEAMS, liveTeamLook, maxTeamsFor, teamSizesOf, teamsReadyFor } from '@/services/liveTeams';

export function TeamsLobbyCard({
  game, scale, busy, error, picked, onPick, onDeal,
}: {
  game: HostGame;
  scale: number;
  busy: boolean;
  error: string;
  /** The count the stepper shows (the host screen holds it). */
  picked: number;
  onPick: (n: number) => void;
  /** `n` teams, or `null` to turn teams off. */
  onDeal: (n: number | null) => void;
}) {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL } = useLanguage();
  const lang = game.lang;
  const S = (n: number) => Math.round(n * scale);
  const rowDir = isRTL ? ('row-reverse' as const) : ('row' as const);
  const align = isRTL ? ('right' as const) : ('left' as const);
  const dealt = !!game.teamCount;
  const most = Math.min(maxTeamsFor(game.players.length), MAX_TEAMS);
  const count = Math.min(Math.max(picked, MIN_TEAMS), Math.max(most, MIN_TEAMS));
  const ready = teamsReadyFor(game);
  const canDown = !busy && count > MIN_TEAMS;
  const canUp = !busy && count < most;

  return (
    <View style={[surface, styles.card, { padding: S(SPACE.xl), gap: S(SPACE.md) }]}>
      <Text style={[styles.title, { color: colors.foreground, fontSize: S(TYPE.title), textAlign: align }]}>{t('liveTeamsTitle')}</Text>
      {!dealt && (
        <Text style={[styles.hint, { color: colors.mutedForeground, fontSize: S(TYPE.caption), textAlign: align }]}>{t('liveTeamsHint')}</Text>
      )}

      {most === 0 ? (
        <Text style={[styles.hint, { color: colors.mutedForeground, fontSize: S(TYPE.label), textAlign: align }]}>{t('liveTeamsNeedPlayers')}</Text>
      ) : (
        <View style={[styles.stepRow, { flexDirection: rowDir, gap: S(SPACE.md) }]}>
          <Text style={[styles.hint, { color: colors.foreground, fontSize: S(TYPE.bodyLg), flex: 1, textAlign: align }]}>{t('liveTeamsCount')}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('liveTeamsFewer')}
            aria-disabled={!canDown}
            disabled={!canDown}
            onPress={() => onPick(count - 1)}
            style={[styles.stepBtn, { backgroundColor: colors.secondary, opacity: canDown ? 1 : 0.4, minWidth: Math.max(44, S(48)), minHeight: Math.max(44, S(48)) }]}
          >
            <Text style={{ color: colors.secondaryForeground, fontSize: S(TYPE.title), fontFamily: 'ReadexPro_700Bold' }}>−</Text>
          </Pressable>
          <Text style={{ color: colors.foreground, fontSize: S(TYPE.title), fontFamily: 'ReadexPro_700Bold', minWidth: S(32), textAlign: 'center' }}>
            {liveNum(count, lang)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('liveTeamsMore')}
            aria-disabled={!canUp}
            disabled={!canUp}
            onPress={() => onPick(count + 1)}
            style={[styles.stepBtn, { backgroundColor: colors.secondary, opacity: canUp ? 1 : 0.4, minWidth: Math.max(44, S(48)), minHeight: Math.max(44, S(48)) }]}
          >
            <Text style={{ color: colors.secondaryForeground, fontSize: S(TYPE.title), fontFamily: 'ReadexPro_700Bold' }}>+</Text>
          </Pressable>
        </View>
      )}

      {most > 0 && (
        <Button
          label={dealt ? t('liveTeamsReshuffle') : t('liveTeamsDeal')}
          onPress={() => onDeal(count)}
          disabled={busy}
          loading={busy}
        />
      )}
      {dealt && <Button label={t('liveTeamsOff')} variant="secondary" onPress={() => onDeal(null)} disabled={busy} />}
      {!!error && (
        <Text accessibilityRole="alert" style={[styles.hint, { color: colors.destructive, fontSize: S(TYPE.label), textAlign: align }]}>{error}</Text>
      )}
      {dealt && !ready && (
        <Text style={[styles.hint, { color: colors.destructive, fontSize: S(TYPE.label), textAlign: align }]}>{t('liveTeamsNotReady')}</Text>
      )}

      {dealt && (
        <View style={[styles.groups, { gap: S(SPACE.sm) }]}>
          {teamSizesOf(game.players, game.teamCount!).map((size, i) => {
            const look = liveTeamLook(i, lang);
            const members = game.players.filter(p => p.teamIndex === i);
            return (
              <View key={i} style={[styles.group, { backgroundColor: look.fill, padding: S(SPACE.md), gap: S(SPACE.xxs) }]}>
                <Text style={{ color: look.fg, fontSize: S(TYPE.bodyLg), fontFamily: 'ReadexPro_700Bold', textAlign: align }}>
                  {look.shape} {look.name} · {t('liveTeamSize', size)}
                </Text>
                {members.length > 0 && (
                  <Text style={{ color: look.fg, fontSize: S(TYPE.body), fontFamily: 'ReadexPro_500Medium', textAlign: align }}>
                    {members.map(m => m.name).join(lang === 'ar' ? '، ' : ', ')}
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {},
  title: { fontFamily: 'ReadexPro_700Bold' },
  hint: { fontFamily: 'ReadexPro_500Medium' },
  stepRow: { alignItems: 'center' },
  stepBtn: { alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.pill, paddingHorizontal: SPACE.md },
  groups: {},
  group: { borderRadius: RADIUS.md },
});
