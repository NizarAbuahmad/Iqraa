/**
 * Save / Favourite / Export / Regenerate row that follows a generator's
 * result, plus the feedback and related-resources panels beneath it.
 *
 * Shared by the four generator screens with this exact shape — lesson plan,
 * worksheet, quiz, activity. Slides and Lesson Flow are deliberately not
 * forced through this: they have their own export formats (PPTX, no Word)
 * and no in-place regenerate flow, so their action rows stay screen-owned.
 *
 * Actions render before the feedback/related-resources panels, not after:
 * they used to be the last thing on the screen, so a teacher who had just
 * generated a plan scrolled past "rate this" and a related-resources list
 * before reaching Save (23 Aug review). That fix landed in lesson-plan.tsx
 * and worksheet.tsx but not activity.tsx — nothing enforced the same order
 * in the fourth screen because there was no shared place for it to live.
 * Centralizing the row here is what keeps a fix like that from silently
 * missing a screen again.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { remoteAIService } from '@/services/ai/RemoteAIService';
import { MaterialClassField } from './MaterialClassField';
import { ReportProblemSheet } from './ReportProblemSheet';
import { FeedbackWidget } from './FeedbackWidget';
import { RelatedResourcesPanel } from './RelatedResourcesPanel';
import { textOn } from '@/services/readableColor';
import { palette } from '@/constants/colors';
import { SendToManager } from '@/components/school/SendToManager';

export type SaveState = 'save' | 'saved' | 'updated';

export interface GeneratorResultActionsProps {
  /** The screen's own accent color — differs per tool. */
  accent: string;
  savedId: string | null | undefined;
  onToast: (message: string) => void;
  saveState: SaveState;
  /** May resolve to the saved id (the screens' `handleSave` does, for «مشاركة رابط»); ignored here. */
  onSave: () => unknown;
  /** Omit entirely for a screen with no favouriting (activity has none). */
  favorite?: { favorited: boolean; onToggle: () => void };
  /** Opens the screen's own ExportMenu. */
  onExport: () => void;
  onRegenerate: () => void;
  /**
   * The shared-pool id of the artifact on screen, from `pooledVariantId()`.
   *
   * Its presence is what decides whether "report a problem" is offered:
   * without it this artifact was never pooled and no other teacher can be
   * served it, so withdrawing it would do nothing. Omit for a screen with no
   * pooled result.
   */
  variantId?: string;
  /** Matches workspace.ts's MaterialType — 'lesson' | 'worksheet' | 'quiz' | 'activity' | ... */
  materialType: string;
  /** toolCatalog id, e.g. 'lesson-plan', 'worksheet', 'quiz', 'activity'. */
  toolId: string;
  topic: string;
  /** The saved material's title for «أرسل للمدير»; the button shows only once it is saved and this is set. */
  title?: string;
  /**
   * The KB id of the lesson this material is for, when it is one lesson. The
   * related panel lists the library's resources filed under it and opens the
   * next tool on it by id. Leave it out for a unit / semester / book paper.
   */
  lessonId?: string | null;
  /**
   * Leave out the «create a related material» panel. Its chips open another
   * tool with `topic` as a bare lesson title that the receiving screen
   * re-grounds, which is wrong for a paper whose `topic` is only a label
   * (a unit / semester / book scope): a unit title can ground to another
   * grade's lesson. Default false: every other caller is unchanged.
   */
  hideRelated?: boolean;
  /** Space above the row. Screens currently vary (4 vs 8px); default matches the majority. */
  marginTop?: number;
}

export function GeneratorResultActions({
  accent,
  savedId,
  onToast,
  saveState,
  onSave,
  favorite,
  onExport,
  onRegenerate,
  variantId,
  materialType,
  toolId,
  topic,
  title,
  lessonId,
  hideRelated = false,
  marginTop = 4,
}: GeneratorResultActionsProps) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const [reporting, setReporting] = React.useState(false);
  // A second tap while the first save's POST is in flight would create a
  // second copy in موادي — every screen's `savedId` is only set once it returns.
  const saving = React.useRef(false);
  const handleSavePress = async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      await onSave();
    } finally {
      saving.current = false;
    }
  };
  const [reported, setReported] = React.useState(false);
  const [reportOpen, setReportOpen] = React.useState(false);

  // A new variantId means onRegenerate() already swapped in a fresh,
  // unreported artifact — the button must not still say "reported" for it.
  React.useEffect(() => {
    setReported(false);
  }, [variantId]);

  /**
   * Queue a report against this artifact, then regenerate.
   *
   * Reporting no longer retires anything itself — a `system_admin` approves
   * that from the admin queue. Both halves still matter for the *reporting*
   * teacher: reporting alone would leave them holding the paper they just
   * flagged; regenerating alone would give them a good one while everyone
   * else kept getting served the bad one until someone else noticed.
   *
   * A failed report does NOT go on to regenerate — same reasoning as before:
   * the report has to fail visibly or not at all.
   */
  const sendReport = async (reason: string) => {
    if (!variantId || reporting || reported) return;
    setReporting(true);
    try {
      const queued = await remoteAIService.reportVariant(variantId, reason);
      setReportOpen(false);
      // Already gone (retired by an earlier approval) counts as done — the
      // teacher wanted it out of circulation and it already is.
      onToast(queued ? t('reportArtifactDone') : t('reportArtifactGone'));
      setReported(true);
      onRegenerate();
    } catch {
      // Left open on purpose: what the teacher typed is still in the box.
      onToast(t('reportArtifactFailed'));
    } finally {
      setReporting(false);
    }
  };

  const saveDone = saveState === 'saved' || saveState === 'updated';
  const saveBtnLabel =
    saveState === 'saved' ? t('savedSuccess')
      : saveState === 'updated' ? t('updatedSuccess')
        : savedId ? t('updateInWorkspace')
          : t('saveToWorkspace');

  return (
    <>
      <View style={{ marginHorizontal: 20, gap: 10, marginTop, marginBottom: 20 }}>
        {/* Which class this material is for — nothing until it is saved. */}
        <MaterialClassField materialId={savedId} onToast={onToast} />

        <Pressable
          onPress={handleSavePress}
          style={({ pressed }) => [
            styles.actionBtn,
            {
              backgroundColor: saveDone ? accent : 'transparent',
              borderColor: accent,
              borderRadius: colors.radius,
              flexDirection: isRTL ? 'row-reverse' : 'row',
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Ionicons name={saveDone ? 'checkmark-circle' : 'bookmark-outline'} size={16} color={saveDone ? textOn(accent) : accent} />
          <Text style={[styles.actionText, { color: saveDone ? textOn(accent) : accent, fontFamily: 'ReadexPro_600SemiBold' }]}>
            {saveBtnLabel}
          </Text>
        </Pressable>

        {/* Favourite — only once there is something saved to favourite. */}
        {favorite && !!savedId && (
          <Pressable
            onPress={favorite.onToggle}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                borderColor: favorite.favorited ? palette.warning : colors.mutedForeground,
                borderRadius: colors.radius,
                flexDirection: isRTL ? 'row-reverse' : 'row',
                backgroundColor: favorite.favorited ? '#F59E0B18' : 'transparent',
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name={favorite.favorited ? 'star' : 'star-outline'} size={16} color={favorite.favorited ? palette.warning : colors.mutedForeground} />
            <Text style={[styles.actionText, { color: favorite.favorited ? palette.warning : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold' }]}>
              {favorite.favorited ? t('inFavorites') : t('addToFavorites')}
            </Text>
          </Pressable>
        )}

        <Pressable
          onPress={onExport}
          style={[styles.actionBtn, { borderColor: colors.mutedForeground, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
        >
          <Ionicons name="share-outline" size={16} color={colors.mutedForeground} />
          <Text style={[styles.actionText, { color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold' }]}>{t('exportBtn')}</Text>
        </Pressable>

        {savedId && title ? <SendToManager kind="saved_material" sourceId={savedId} title={title} /> : null}

        <Pressable
          onPress={onRegenerate}
          style={[styles.actionBtn, { borderColor: accent, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
        >
          <Ionicons name="refresh-outline" size={16} color={accent} />
          <Text style={[styles.actionText, { color: accent, fontFamily: 'ReadexPro_600SemiBold' }]}>{t('regenerateBtn')}</Text>
        </Pressable>

        {/* Report a problem — only for an artifact that is actually shared.
            Deliberately last and in muted red: it is the rarest action here and
            the only one that affects other teachers' material. */}
        {!!variantId && (
          <Pressable
            onPress={() => setReportOpen(true)}
            disabled={reporting || reported}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                borderColor: colors.destructive,
                borderRadius: colors.radius,
                flexDirection: isRTL ? 'row-reverse' : 'row',
                opacity: reporting || reported ? 0.5 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name="flag-outline" size={16} color={colors.destructive} />
            <Text style={[styles.actionText, { color: colors.destructive, fontFamily: 'ReadexPro_600SemiBold' }]}>
              {reported ? t('reportArtifactSent') : t('reportArtifactBtn')}
            </Text>
          </Pressable>
        )}
      </View>

      <ReportProblemSheet
        visible={reportOpen}
        busy={reporting}
        onClose={() => setReportOpen(false)}
        onSubmit={(reason) => { void sendReport(reason); }}
      />

      <FeedbackWidget materialType={materialType} toolId={toolId} />
      {hideRelated ? null : <RelatedResourcesPanel toolId={toolId} topic={topic} lessonId={lessonId} isRTL={isRTL} />}
    </>
  );
}

/**
 * Save and export pinned to the bottom while a fresh result is unsaved.
 *
 * The full action row sits after the whole paper and its answer key, so on a
 * phone the one thing a teacher came to do — keep it — was a long scroll
 * away. The bar goes once the material is saved; the row below still has
 * every action, including the ones that do not belong in a bar.
 */
export function GeneratorSaveBar({
  accent,
  savedId,
  saveState,
  onSave,
  onExport,
}: Pick<GeneratorResultActionsProps, 'accent' | 'savedId' | 'saveState' | 'onSave' | 'onExport'>) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const saving = React.useRef(false);
  const [busy, setBusy] = React.useState(false);
  if (savedId || saveState !== 'save') return null;
  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await onSave();
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: 12 + insets.bottom,
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          flexDirection: isRTL ? 'row-reverse' : 'row',
        },
      ]}
    >
      <Pressable
        onPress={save}
        disabled={busy}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.barPrimary,
          { backgroundColor: accent, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row', opacity: busy ? 0.6 : pressed ? 0.85 : 1 },
        ]}
      >
        <Ionicons name="bookmark-outline" size={16} color={textOn(accent)} />
        <Text style={[styles.actionText, { color: textOn(accent), fontFamily: 'ReadexPro_600SemiBold' }]}>{t('saveToWorkspace')}</Text>
      </Pressable>
      <Pressable
        onPress={onExport}
        accessibilityRole="button"
        accessibilityLabel={t('exportBtn')}
        style={({ pressed }) => [
          styles.barSecondary,
          { borderColor: accent, borderRadius: colors.radius, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Ionicons name="share-outline" size={20} color={accent} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  actionBtn: { alignItems: 'center', gap: 8, padding: 14, borderWidth: 1.5 },
  actionText: { fontSize: 14 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 12, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1 },
  barPrimary: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48 },
  barSecondary: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
});
