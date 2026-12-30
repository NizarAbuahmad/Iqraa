/**
 * A finished (or any read-only) appraisal: its internal-school banner, the six ratings with their level and
 * note, the overall comment and the reference average. Used for the teacher's own view and for a manager
 * opening a final or former appraisal (spec 2026-12-29-teacher-appraisal-design.md §5).
 */
import React from 'react';
import { Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useManagerText } from '@/components/school/ManagerPage';
import type { AppraisalDetail } from '@/services/school';
import { APPRAISAL_CRITERIA, averageRating, criterionLabel, ratingLabel, ratingMeaning, replacementText, type Lang } from '@/services/teacherAppraisal';
import { dateLocale } from '@/services/dateLabels';
import { readableOn } from '@/services/readableColor';
import { SPACE } from '@/constants/theme';

export function AppraisalReadOnly({ appraisal, lang }: { appraisal: AppraisalDetail; lang: Lang }) {
  const colors = useColors();
  const { ar, row, body, caption, heading } = useManagerText();
  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Amman' });
  const avg = averageRating(appraisal.ratings.map(r => r.rating));
  const replaced = replacementText(appraisal, lang);
  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={caption}>{ar ? 'تقييم داخلي للمدرسة، وليس تقييمًا رسميًا.' : 'An internal school appraisal, not an official one.'}</Text>
      <View style={{ gap: SPACE.xxs }}>
        <Text style={heading}>{appraisal.teacherName}</Text>
        <Text style={caption}>
          {[appraisal.managerName, appraisal.finalisedAt ? day(appraisal.finalisedAt) : day(appraisal.updatedAt)].filter(Boolean).join(' · ')}
        </Text>
        {replaced ? <Text style={caption}>{replaced}</Text> : null}
      </View>
      {APPRAISAL_CRITERIA.map(c => {
        const r = appraisal.ratings.find(x => x.criterion === c.id);
        return (
          // On native the label REPLACES the children's text, so it carries all of it: name, rating, level, meaning, note.
          <View key={c.id} accessible accessibilityLabel={[
            criterionLabel(c.id, lang),
            r ? `${r.rating}. ${ratingLabel(r.rating, lang)}` : ar ? 'بلا تقدير' : 'Not rated',
            r ? ratingMeaning(r.rating, lang) : '',
            r?.note ?? '',
          ].filter(Boolean).join('. ')}
            style={{ gap: SPACE.xxs, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: SPACE.md }}>
            <Text style={body}>{criterionLabel(c.id, lang)}</Text>
            {r ? (
              <>
                <View style={{ flexDirection: row, gap: SPACE.sm, alignItems: 'center' }}>
                  <Text style={[heading, { color: readableOn(colors.primary, colors.card) }]}>{r.rating}</Text>
                  <Text style={body}>{ratingLabel(r.rating, lang)}</Text>
                </View>
                <Text style={caption}>{ratingMeaning(r.rating, lang)}</Text>
                {r.note ? <Text style={body}>{r.note}</Text> : null}
              </>
            ) : <Text style={caption}>{ar ? 'بلا تقدير' : 'Not rated'}</Text>}
          </View>
        );
      })}
      {avg !== null ? <Text style={caption}>{ar ? `المتوسط (للاطلاع فقط): ${avg.toFixed(1)}` : `Average (for reference only): ${avg.toFixed(1)}`}</Text> : null}
      {appraisal.overallComment ? (
        <View style={{ gap: SPACE.xxs }}>
          <Text style={heading}>{ar ? 'تعليق عام' : 'Overall comment'}</Text>
          <Text style={body}>{appraisal.overallComment}</Text>
        </View>
      ) : null}
    </View>
  );
}
