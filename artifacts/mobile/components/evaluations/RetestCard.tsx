/**
 * Before and after, on a re-check's own results screen: did the reteaching work?
 *
 * It says what it is (an indication; the questions differ), shows whole-point
 * figures only when enough students sat both papers, and otherwise shows the
 * head-count and nothing that looks like a result. The numbers come from the
 * server (`insights.retest`); `retestCard` only rounds and names them.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { retestCard, type DeltaTone, type RetestBlock } from '@/services/retestLoop';
import type { TranslationKey } from '@/services/i18n';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';

const TONE_KEY: Record<DeltaTone, TranslationKey> = {
  up: 'retestToneUp',
  flat: 'retestToneFlat',
  down: 'retestToneDown',
};
const TONE_ICON: Record<DeltaTone, 'trending-up' | 'remove' | 'trending-down'> = {
  up: 'trending-up',
  flat: 'remove',
  down: 'trending-down',
};

export function RetestCard({ block }: { block: RetestBlock }) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  const card = retestCard(block, lang);
  const source = (lang === 'ar' ? block.sourceTitleAr : block.sourceTitle) || block.sourceTitleAr || block.sourceTitle;
  const toneColor = (tone: DeltaTone) =>
    tone === 'up' ? colors.success : tone === 'down' ? colors.destructive : colors.mutedForeground;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, textAlign: align }}>
        {t('retestCardTitle')}
      </Text>
      {source ? (
        <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 21, textAlign: align }} numberOfLines={2}>
          {t('retestFollows', source)}
        </Text>
      ) : null}

      {card.kind === 'too_few' ? (
        <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
          {t('retestCardTooFew', String(card.paired))}
        </Text>
      ) : (
        <>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 21, textAlign: align }}>
            {t('retestCardPaired', String(card.paired))}
          </Text>
          {card.rows.map(r => (
            <View key={r.objectiveId} style={{ gap: SPACE.xs }}>
              <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24, textAlign: align }}>
                {r.title}
              </Text>
              <View style={[styles.figures, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                {/* Two labelled values, not "28 → 80": digits beside an arrow scramble in an RTL line on web. */}
                <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.label }}>
                  {t('retestBefore')}: {t('resultPercentLabel', String(r.before))}
                </Text>
                <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label }}>
                  {t('retestAfter')}: {t('resultPercentLabel', String(r.after))}
                </Text>
                <View style={[styles.tone, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Ionicons name={TONE_ICON[r.tone]} size={16} color={toneColor(r.tone)} />
                  <Text style={{ color: toneColor(r.tone), fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption }}>
                    {t(TONE_KEY[r.tone])}
                  </Text>
                </View>
              </View>
            </View>
          ))}
          {card.stillBelow > 0 ? (
            <Text style={{ color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.label, lineHeight: 22, textAlign: align }}>
              {t('retestStillBelow', String(card.stillBelow))}
            </Text>
          ) : null}
        </>
      )}

      <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 21, textAlign: align }}>
        {t('retestCardIndicative')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.lg, gap: SPACE.md, marginBottom: SPACE.lg },
  figures: { alignItems: 'center', flexWrap: 'wrap', columnGap: SPACE.lg, rowGap: SPACE.xs },
  tone: { alignItems: 'center', gap: SPACE.xs },
});
