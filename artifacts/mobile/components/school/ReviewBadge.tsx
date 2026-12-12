/**
 * «معتمد» / «نسخة سابقة» on a teacher's own list row (spec §4). Renders nothing unless the
 * newest approved review of this item says so (`badgeFor`). Not amber: amber means *now*.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { badgeFor } from '@/services/schoolReviewView';
import { readableOn } from '@/services/readableColor';
import type { ReviewKind, ReviewSummary } from '@/services/school';
import { ICON } from '@/constants/icons';
import { SPACE, TYPE } from '@/constants/theme';

export function ReviewBadge({ kind, sourceId, itemUpdatedAt, reviews }: {
  kind: ReviewKind; sourceId: string; itemUpdatedAt?: string | null; reviews: ReviewSummary[];
}) {
  const colors = useColors();
  const { isRTL, lang } = useLanguage();
  const badge = badgeFor(reviews, kind, sourceId, itemUpdatedAt);
  if (!badge) return null;
  const ar = lang === 'ar';
  const row = isRTL ? 'row-reverse' : 'row';
  if (badge === 'previous') {
    return (
      <View style={{ flexDirection: row, alignItems: 'center', alignSelf: isRTL ? 'flex-end' : 'flex-start' }}>
        <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption }}>
          {ar ? 'نسخة سابقة' : 'Earlier version'}
        </Text>
      </View>
    );
  }
  const color = readableOn(colors.primary, colors.card);
  return (
    <View
      accessible
      accessibilityLabel={ar ? 'معتمد' : 'Approved'}
      style={{ flexDirection: row, alignItems: 'center', gap: SPACE.xs, alignSelf: isRTL ? 'flex-end' : 'flex-start' }}
    >
      <Ionicons name="checkmark-circle" size={ICON.sm} color={color} />
      <Text style={{ color, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption }}>{ar ? 'معتمد' : 'Approved'}</Text>
    </View>
  );
}
