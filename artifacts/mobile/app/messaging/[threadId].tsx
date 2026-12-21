/**
 * A chat thread — a direct teacher↔parent/student conversation, or a
 * class-group thread with the teacher and every self-linked student.
 *
 * Loads on focus rather than opening a socket (this app's convention — see
 * app/classes/index.tsx). GET .../messages also marks the thread read as a
 * side effect, so there is no separate "mark read" call here — see
 * services/messaging.ts.
 *
 * Block (direct threads only, from the header menu) and report (someone
 * else's message, from the long-press sheet — which also holds the emoji
 * reaction row) are this phase's safety rails. Both are
 * deliberately light here: block just flips a flag the server already
 * enforces, and report is a short reason picker, not a full form — see
 * services/messaging.ts and the server's file header for what each one
 * actually does (and does not do — a block never removes anyone from a
 * shared class thread, and a report never leaves this app; the owning
 * teacher already sees everything as a permanent participant).
 */
import { TYPE } from '@/constants/theme';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Modal, Pressable,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { REPORT_REASON_KEYS } from '@/services/reportReasons';
import { isTeacherRole, useAuth } from '@/context/AuthContext';
import { askForPushPermission, pushAskCopy } from '@/services/pushTokens';
import {
  addGroupMembers,
  blockUser,
  clearReaction,
  getThread,
  hideThread,
  listMessages,
  markMessagesRead,
  pickChatImage,
  removeGroupMember,
  reportUser,
  sendMessage as sendMessageApi,
  setReaction,
  setStudentPosting,
  unblockUser,
  type ChatMessage,
  type ChatParticipantInfo,
  type ThreadDetail,
} from '@/services/messaging';
import { apiErrorMessage } from '@/services/apiErrorKey';
import { REACTION_EMOJI, myReaction, toggleReaction, type ChatReaction } from '@/services/messageReactions';
import { reactorNames } from '@/services/reactorNames';
import { MessageBubble } from '@/components/ui/MessageBubble';
import { Avatar } from '@/components/ui/Avatar';
import { chatThreadSubtitle } from '@/services/chatThreadSubtitle';
import { chatRoleLabel } from '@/services/chatRoleLabel';
import { startsSenderRun } from '@/services/senderRuns';
import { ParticipantPickerSheet } from '@/components/ui/ParticipantPickerSheet';
import { mergeNewMessages, withoutPendingReactions } from '@/services/messageMerge';
import { pickUnreportedReads } from '@/services/readReceipts';
import { usePollingRefresh } from '@/hooks/usePollingRefresh';
import { useStudentAccountsEnabled } from '@/services/features';
import { ImageViewerModal } from '@/components/ui/ImageViewer';
import { goBack } from '@/services/navigation';
import { homeworkChatTarget } from '@/services/homework';
import { confirm } from '@/services/confirm';
import { BackButton } from '@/components/ui/BackButton';


export default function ThreadScreen() {
  const { threadId } = useLocalSearchParams<{ threadId: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, lang, isRTL } = useLanguage();
  const { user } = useAuth();
  // Same gate as the roster's own key icon on classes/[id]/index.tsx — see
  // services/features.ts. Both doors lead to the same v1-refused route.
  const studentAccounts = useStudentAccountsEnabled();

  const [thread, setThread] = useState<ThreadDetail | null>(null);
  // Newest first, matching the inverted FlatList below.
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState('');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ messageId: string; senderId: string } | null>(null);
  const [reporting, setReporting] = useState(false);
  // The message whose reaction sheet is open. An id, not the message: the sheet
  // re-reads it from `messages` so its highlighted emoji follows the optimistic update.
  const [sheetMessageId, setSheetMessageId] = useState<string | null>(null);
  // Messages with a reaction request in flight. Their reactions are ignored by the
  // poll (so a poll that started before the PUT cannot undo the tap) and a second
  // tap on them is ignored until the first settles.
  const pendingReactions = useRef(new Set<string>());
  const [attachment, setAttachment] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [memberActionUserId, setMemberActionUserId] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [hiding, setHiding] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [togglingPosting, setTogglingPosting] = useState(false);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!threadId) return;
    try {
      const [th, msgs] = await Promise.all([getThread(threadId), listMessages(threadId)]);
      setThread(th);
      setMessages(msgs);
      setHasMore(msgs.length > 0);
      setError('');
    } catch (e) {
      setError(apiErrorMessage(e, 'messagingLoadError', t));
    } finally {
      setLoading(false);
    }
  }, [threadId, t]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  /*
   * The polling counterpart to load(). Deliberately NOT load() itself: that
   * assigns the newest page over `messages`, which would throw away every
   * older page the reader had scrolled back through and yank the thread
   * forward under them every few seconds. This merges instead, and stays
   * silent on failure — the reader did not ask for this fetch, so they must
   * not be shown it failing.
   *
   * Faster than the inbox's default: this is a thread someone is looking at
   * while a reply is being typed.
   */
  const refresh = useCallback(async () => {
    if (!threadId) return;
    try {
      const polled = await listMessages(threadId);
      // A message mid-reaction keeps what the tap put on screen; `reactions: undefined`
      // is "no news" to mergeNewMessages.
      const safe = withoutPendingReactions(polled, pendingReactions.current);
      setMessages(prev => mergeNewMessages(prev, safe));
    } catch {
      // Leave the open thread exactly as it was.
    }
  }, [threadId]);

  usePollingRefresh(refresh, 10000);

  /*
   * Read receipts, per message. The list reports what it actually rendered so
   * a parent letter's «مقروءة» means the parent saw that letter, not that this
   * thread was opened (services/readReceipts.ts picks the ids; the server
   * drops anything that is not another participant's message in this thread).
   * FlatList refuses a viewability callback or config that changes between
   * renders, so both live in refs, and the values they need are read through
   * refs too. A failed report is forgotten so the next scroll retries it.
   */
  const reportedReads = useRef(new Set<string>());
  const readCtx = useRef({ threadId, userId: user?.id });
  readCtx.current = { threadId, userId: user?.id };
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60, minimumViewTime: 400 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: Array<{ item: ChatMessage }> }) => {
    const { threadId: tid, userId } = readCtx.current;
    if (!tid) return;
    const ids = pickUnreportedReads(viewableItems.map(v => v.item), userId, reportedReads.current);
    if (ids.length === 0) return;
    for (const id of ids) reportedReads.current.add(id);
    markMessagesRead(tid, ids).catch(() => {
      for (const id of ids) reportedReads.current.delete(id);
    });
  }).current;

  const participantsById = useMemo(() => {
    const map = new Map<string, ChatParticipantInfo>();
    for (const p of thread?.participants ?? []) map.set(p.userId, p);
    if (thread?.otherParticipant) map.set(thread.otherParticipant.userId, thread.otherParticipant);
    return map;
  }, [thread]);

  const loadMore = useCallback(async () => {
    if (!threadId || loadingMore || !hasMore || messages.length === 0) return;
    setLoadingMore(true);
    try {
      const oldest = messages[messages.length - 1];
      const older = await listMessages(threadId, oldest.createdAt);
      if (older.length === 0) setHasMore(false);
      setMessages(prev => [...prev, ...older]);
    } catch {
      // A failed "load older messages" shouldn't interrupt the visible thread.
    } finally {
      setLoadingMore(false);
    }
  }, [threadId, loadingMore, hasMore, messages]);

  const handleSend = async () => {
    const body = input.trim();
    if ((!body && !attachment) || !threadId || sending) return;
    setInput('');
    const pendingAttachment = attachment;
    setAttachment(null);
    setSending(true);
    try {
      const message = await sendMessageApi(threadId, body, pendingAttachment ?? undefined);
      // Merged, not prepended: a poll can land between the server storing this
      // message and this line running, in which case it is already on screen
      // and a bare prepend would show it twice.
      setMessages(prev => mergeNewMessages(prev, [message]));
      setError('');
      // Having just written to someone is when a reply notification plainly
      // helps — the one moment besides joining a class that offers push
      // unasked. Quiet after the first time (services/pushPolicy.ts).
      void askForPushPermission({ explicit: false, copy: pushAskCopy(t) });
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setInput(body);
      setAttachment(pendingAttachment);
      setError(apiErrorMessage(e, 'messagingSendError', t));
    } finally {
      setSending(false);
    }
  };

  const handlePickImage = async () => {
    try {
      const dataUrl = await pickChatImage();
      if (dataUrl) setAttachment(dataUrl);
    } catch {
      setError(t('messagingSendError'));
    }
  };

  const isOwnerOfGroup = thread?.type === 'custom_group' && thread.createdBy === user?.id;

  const toggleStudentPosting = async () => {
    if (!threadId || !thread || togglingPosting) return;
    const next = !thread.studentPostingEnabled;
    setTogglingPosting(true);
    try {
      await setStudentPosting(threadId, next);
      setThread(prev => (prev ? { ...prev, studentPostingEnabled: next } : prev));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError(apiErrorMessage(e, 'messagingLoadError', t));
    } finally {
      setTogglingPosting(false);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!threadId || memberActionUserId) return;
    const ok = await confirm({
      title: t('messagingRemoveMemberConfirmTitle'),
      confirmLabel: t('messagingRemoveMember'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok) return;
    setMemberActionUserId(userId);
    try {
      await removeGroupMember(threadId, userId);
      setThread(prev => (prev ? { ...prev, participants: (prev.participants ?? []).filter(p => p.userId !== userId) } : prev));
    } catch (e) {
      setError(apiErrorMessage(e, 'messagingLoadError', t));
    } finally {
      setMemberActionUserId(null);
    }
  };

  const handleLeaveGroup = async () => {
    if (!threadId || !user || leaving) return;
    const ok = await confirm({
      title: t('messagingLeaveConfirmTitle'),
      message: t('messagingLeaveConfirmDesc'),
      confirmLabel: t('messagingLeaveGroup'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok) return;
    setLeaving(true);
    try {
      await removeGroupMember(threadId, user.id);
      goBack();
    } catch (e) {
      setError(apiErrorMessage(e, 'messagingLoadError', t));
      setLeaving(false);
    }
  };

  /*
   * «حذف المحادثة» (direct) and «إخفاء المجموعة» (class group) are the same
   * call: hide the thread from MY inbox. Neither deletes anything for anyone
   * else, and a newer message brings the thread back — services/messaging.ts.
   * A class group has no real "leave": its members follow the roster.
   */
  const handleHide = async () => {
    if (!threadId || hiding) return;
    setMenuOpen(false);
    const direct = thread?.type === 'direct';
    const ok = await confirm({
      title: t(direct ? 'messagingDeleteConfirmTitle' : 'messagingHideConfirmTitle'),
      message: t(direct ? 'messagingDeleteConfirmDesc' : 'messagingHideConfirmDesc'),
      confirmLabel: t(direct ? 'messagingDeleteConversation' : 'messagingHideGroup'),
      cancelLabel: t('cancel'),
      destructive: true,
    });
    if (!ok) return;
    setHiding(true);
    try {
      await hideThread(threadId);
      goBack();
    } catch (e) {
      setError(apiErrorMessage(e, 'messagingLoadError', t));
      setHiding(false);
    }
  };

  const toggleBlock = async () => {
    if (!thread?.otherParticipant || blocking) return;
    setMenuOpen(false);
    // Blocking cuts a conversation off, so it asks; unblocking only restores it.
    if (!thread.isBlocked) {
      const ok = await confirm({
        title: t('messagingBlockConfirmTitle'),
        message: t('messagingBlockConfirmDesc'),
        confirmLabel: t('messagingBlock'),
        cancelLabel: t('cancel'),
        destructive: true,
      });
      if (!ok) return;
    }
    setBlocking(true);
    try {
      if (thread.isBlocked) await unblockUser(thread.otherParticipant.userId);
      else await blockUser(thread.otherParticipant.userId);
      setThread(prev => (prev ? { ...prev, isBlocked: !prev.isBlocked } : prev));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError(apiErrorMessage(e, 'messagingLoadError', t));
    } finally {
      setBlocking(false);
    }
  };

  const submitReport = async (reasonKey: string) => {
    if (!threadId || !reportTarget || reporting) return;
    setReporting(true);
    try {
      await reportUser({
        threadId,
        reportedUserId: reportTarget.senderId,
        messageId: reportTarget.messageId,
        reason: reasonKey,
      });
      setReportTarget(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError(apiErrorMessage(e, 'messagingLoadError', t));
    } finally {
      setReporting(false);
    }
  };

  const reactTo = async (messageId: string, emoji: string) => {
    if (!threadId || !user || pendingReactions.current.has(messageId)) return;
    const before = messages.find(m => m.id === messageId);
    if (!before) return;
    const prior = before.reactions ?? [];
    const removing = myReaction(prior) === emoji;
    const put = (reactions: ChatReaction[]) =>
      setMessages(prev => prev.map(m => (m.id === messageId ? { ...m, reactions } : m)));

    pendingReactions.current.add(messageId);
    // Only a teacher's chips carry userIds, so only a teacher's tap needs the id.
    put(toggleReaction(prior, emoji, isTeacher ? user.id : undefined));
    Haptics.selectionAsync();
    try {
      put(removing ? await clearReaction(threadId, messageId) : await setReaction(threadId, messageId, emoji));
      setError('');
    } catch (e) {
      put(prior);
      setError(apiErrorMessage(e, 'messageReactionFailed', t));
    } finally {
      pendingReactions.current.delete(messageId);
    }
  };

  const topPad = insets.top + (insets.top === 0 ? 12 : 0);
  const align = isRTL ? 'right' : 'left';
  const isGroup = thread?.type !== 'direct';
  const headerTitle = isGroup ? (lang === 'ar' ? thread?.titleAr : thread?.title) || thread?.title : '';
  const isTeacher = isTeacherRole(user?.role);
  const sheetMessage = sheetMessageId ? messages.find(m => m.id === sheetMessageId) ?? null : null;
  const sheetMine = myReaction(sheetMessage?.reactions);
  // «مجموعة الصف · الأعضاء: 12». The count is only shown to those the server
  // sends the full list to (lib/groupMemberView.ts) — to a child in an
  // announcement-only group it would be «2», which is not the class.
  const knowsFullRoster = !!thread && (thread.isOwner || isTeacher || thread.studentPostingEnabled);
  const groupTypeLabel = thread?.type === 'class_group' ? t('messagingThreadClassGroup') : t('messagingThreadCustomGroup');
  const groupSubtitle = knowsFullRoster && thread?.participants
    ? `${groupTypeLabel} · ${t('messagingMembersCount', thread.participants.length)}`
    : groupTypeLabel;
  // The server enforces this too (see routes/messaging.ts) — hiding the
  // composer is the courtesy, not the rule. Nothing is shown until the thread
  // has loaded: assuming "can post" meanwhile flashed a composer in every
  // announcement-only class group before swapping it for the notice.
  const canPost = !!thread && (!isGroup || isTeacher || thread.studentPostingEnabled);

  return (
    <View
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <View
        style={[
          styles.header,
          { paddingTop: topPad, backgroundColor: colors.card, borderBottomColor: colors.border, flexDirection: isRTL ? 'row-reverse' : 'row' },
        ]}
      >
        <BackButton color={colors.foreground} />
        {isGroup ? (
          // Tapping the title opens the member list: a group header used to be
          // an icon and a name, with nothing to say what kind of group it was
          // or who was in it.
          <Pressable
            onPress={() => setMembersOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t('messagingViewMembers')}
            style={{ flex: 1, alignItems: 'center', gap: 10, flexDirection: isRTL ? 'row-reverse' : 'row' }}
          >
            <View style={[styles.groupIcon, { backgroundColor: colors.secondary }]}>
              <Ionicons name="people" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[styles.headerNameStacked, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}
                numberOfLines={1}
              >
                {headerTitle}
              </Text>
              <Text
                style={[styles.headerRole, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}
                numberOfLines={1}
              >
                {groupSubtitle}
              </Text>
            </View>
          </Pressable>
        ) : thread?.otherParticipant ? (
          <>
            <Avatar firstName={thread.otherParticipant.firstName} lastName={thread.otherParticipant.lastName} size={34} colors={colors} />
            {/* headerName carries flex:1 for the group branch above, whose
                Text is the row's only flexible child — reused here would
                make this whole wrapper (name + role) fight for that flex
                against nothing, so the wrapper takes it instead and the
                name inside uses the non-flex variant. */}
            <View style={{ flex: 1 }}>
              <Text
                style={[styles.headerNameStacked, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}
                numberOfLines={1}
              >
                {thread.otherParticipant.firstName} {thread.otherParticipant.lastName}
              </Text>
              <Text
                style={[styles.headerRole, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}
                numberOfLines={1}
              >
                {chatThreadSubtitle(thread.otherParticipant, t, lang)}
              </Text>
            </View>
          </>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {/*
          Adding someone used to be five taps in — ⋮ → إدارة الأعضاء → the
          dashed row → tick → إضافة — which is why nobody found it. The picker
          is already mounted independently of the manage sheet, so opening it
          straight from the header costs nothing. ⋮ keeps إدارة الأعضاء: it is
          still the only route to *remove* someone.

          Gated on isOwnerOfGroup, not thread.isOwner, so it stays off a class
          group — that membership is derived from the roster and must never be
          hand-edited (see routes/messaging.ts's syncClassGroupThread).
        */}
        {isOwnerOfGroup ? (
          <Pressable onPress={() => setAddMembersOpen(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('messagingPickMembers')}>
            <Ionicons name="person-add-outline" size={20} color={colors.foreground} />
          </Pressable>
        ) : null}
        {/* Every member of a loaded thread has something in here now: block or
            delete (direct), leave (custom group) or hide (class group). */}
        {thread && (isGroup || thread.otherParticipant) ? (
          <Pressable onPress={() => setMenuOpen(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('moreOptions')}>
            <Ionicons name="ellipsis-vertical" size={20} color={colors.foreground} />
          </Pressable>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={messages}
          keyExtractor={m => m.id}
          inverted
          contentContainerStyle={{ padding: 16, flexGrow: 1, justifyContent: 'flex-end' }}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.mutedForeground} style={{ marginVertical: 8 }} /> : null}
          renderItem={({ item, index }) => {
            const isOwn = item.senderId === user?.id;
            const sender = isOwn ? null : participantsById.get(item.senderId);
            // Group threads name who sent each run of messages; a direct
            // chat's header already says who the other person is.
            const showName = isGroup && !isOwn && !!sender && startsSenderRun(messages, index);
            // One action for a long-press on the bubble AND on one of its chips
            // (a chip's own Pressable would otherwise swallow the long-press and toggle).
            const openSheet = () => {
              Haptics.selectionAsync();
              setSheetMessageId(item.id);
            };
            // A shared homework's line carries no link (a chat message cannot), so the
            // app knows it by its opening: a student's tap opens «المدرسة», where the
            // homework and its attachments are; the teacher's own line opens the class's
            // homework tab. The bubble says so, or nothing about it looks tappable.
            const hwTarget = homeworkChatTarget({ body: item.body, isOwn, classGroupId: thread?.classGroupId ?? null });
            return (
              <Pressable
                accessibilityRole={hwTarget ? 'link' : undefined}
                onPress={() => {
                  if (item.attachmentKind === 'image' && item.attachmentUrl) {
                    setViewerUrl(item.attachmentUrl);
                  } else if (hwTarget) {
                    router.push(hwTarget as never);
                  }
                }}
                onLongPress={openSheet}
                delayLongPress={400}
              >
                <MessageBubble
                  body={item.body}
                  createdAt={item.createdAt}
                  isOwn={isOwn}
                  isRTL={isRTL}
                  colors={colors}
                  senderFirstName={sender?.firstName}
                  senderLastName={sender?.lastName}
                  senderName={showName && sender ? `${sender.firstName} ${sender.lastName}`.trim() : undefined}
                  senderRoleLabel={showName && sender ? chatRoleLabel(sender.role, t) : undefined}
                  attachmentUrl={item.attachmentUrl}
                  attachmentKind={item.attachmentKind}
                  seenLabel={isOwn && item.seen ? t('messageSeen') : undefined}
                  reactions={item.reactions}
                  onReactionPress={emoji => void reactTo(item.id, emoji)}
                  onReactionLongPress={openSheet}
                  reactionLabel={r => t('messageReactionChipLabel', r.emoji, r.count, r.mine)}
                  actionLabel={hwTarget ? t(isOwn ? 'hwChatOpenTeacher' : 'hwChatOpenStudent') : undefined}
                />
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="chatbubbles-outline" size={40} color={colors.mutedForeground} />
              <Text style={[styles.emptyText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>
                {t('messagingEmptyThread')}
              </Text>
            </View>
          }
        />
      )}

      {error ? (
        <Text style={[styles.errorText, { color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
          {error}
        </Text>
      ) : null}

      {!thread ? null : !canPost ? (
        <View style={[styles.inputBar, { backgroundColor: colors.card, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 8) }]}>
          <View style={[styles.readOnlyNotice, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="megaphone-outline" size={16} color={colors.mutedForeground} />
            <Text style={[styles.readOnlyText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
              {t('messagingReadOnlyGroup')}
            </Text>
          </View>
        </View>
      ) : (
      <View style={[styles.inputBar, { backgroundColor: colors.card, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 8) }]}>
        {attachment ? (
          <View style={[styles.attachmentPreview, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Image source={{ uri: attachment }} style={styles.attachmentThumb} resizeMode="cover" />
            <Pressable onPress={() => setAttachment(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('removeAttachment')}>
              <Ionicons name="close-circle" size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>
        ) : null}
        <View style={[styles.inputWrap, { backgroundColor: colors.muted, borderRadius: 24 }, isRTL && { flexDirection: 'row-reverse' }]}>
          <Pressable onPress={handlePickImage} hitSlop={10} style={{ paddingBottom: 6 }} accessibilityRole="button" accessibilityLabel={t('attachImage')}>
            <Ionicons name="image-outline" size={24} color={colors.mutedForeground} />
          </Pressable>
          <TextInput
            style={[styles.input, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: align }]}
            placeholder={t('messagingPlaceholder')}
            placeholderTextColor={colors.mutedForeground}
            value={input}
            onChangeText={setInput}
            multiline
            maxLength={4000}
          />
          <Pressable
            onPress={handleSend}
            disabled={(!input.trim() && !attachment) || sending}
            accessibilityRole="button"
            accessibilityLabel={t('iqraSend')}
            style={[styles.sendBtn, { backgroundColor: input.trim() || attachment ? colors.primary : colors.muted, borderRadius: 20 }]}
          >
            {sending ? (
              <ActivityIndicator size="small" color={colors.mutedForeground} />
            ) : (
            <Ionicons
              name={isRTL ? 'arrow-back' : 'arrow-forward'}
              size={20}
              color={input.trim() || attachment ? colors.primaryForeground : colors.mutedForeground}
            />
            )}
          </Pressable>
        </View>
      </View>
      )}

      {/* ─── Header menu: block/unblock or delete a direct thread; manage/leave a custom group; hide a class group ─── */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setMenuOpen(false)}>
          <View style={[styles.menuCard, { backgroundColor: colors.card }]}>
            {isGroup ? (
              <>
                {/* The one switch that decides whether students may post here. */}
                {thread?.isOwner ? (
                  <Pressable onPress={toggleStudentPosting} disabled={togglingPosting} style={styles.menuRow}>
                    <Ionicons
                      name={thread.studentPostingEnabled ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={thread.studentPostingEnabled ? colors.primary : colors.mutedForeground}
                    />
                    <Text style={[styles.menuText, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
                      {t('messagingAllowStudentPosting')}
                    </Text>
                  </Pressable>
                ) : null}
                {/*
                  The link code lives on the roster, one per student, behind a
                  small icon on the class screen — teachers could not find it,
                  which read as "the feature is missing". This is the way back
                  to it from the one screen they are already on when they want
                  to invite someone. Not a code of its own: a class-wide join
                  code is a separate, deliberately-parked decision.

                  Gated on `studentAccounts` for the same reason the roster's
                  own key icon is: the route it opens mints a code that
                  `studentAccountsEnabled()` refuses in v1. Making a dead end
                  easier to reach is worse than leaving it buried — that is
                  what this row did between #281 and this fix.
                */}
                {thread?.type === 'class_group' && thread.isOwner && thread.classGroupId && studentAccounts ? (
                  <Pressable
                    onPress={() => { setMenuOpen(false); router.push(`/classes/${thread.classGroupId}`); }}
                    style={styles.menuRow}
                  >
                    <Ionicons name="key-outline" size={20} color={colors.foreground} />
                    <Text style={[styles.menuText, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
                      {t('messagingStudentCodes')}
                    </Text>
                  </Pressable>
                ) : null}
                {isOwnerOfGroup ? (
                  <Pressable onPress={() => { setMenuOpen(false); setManageOpen(true); }} style={styles.menuRow}>
                    <Ionicons name="people-outline" size={20} color={colors.foreground} />
                    <Text style={[styles.menuText, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
                      {t('messagingManageMembers')}
                    </Text>
                  </Pressable>
                ) : thread?.type === 'custom_group' ? (
                  <Pressable onPress={() => { setMenuOpen(false); void handleLeaveGroup(); }} disabled={leaving} style={styles.menuRow}>
                    <Ionicons name="exit-outline" size={20} color={colors.destructive} />
                    <Text style={[styles.menuText, { color: colors.destructive, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
                      {t('messagingLeaveGroup')}
                    </Text>
                  </Pressable>
                ) : null}
                {/* A class group cannot be left (the roster decides who is in
                    it), so every member hides it instead — the owning teacher
                    included. A custom group's owner has no «leave» either. */}
                {thread?.type === 'class_group' || isOwnerOfGroup ? (
                  <Pressable onPress={handleHide} disabled={hiding} style={styles.menuRow}>
                    <Ionicons name="eye-off-outline" size={20} color={colors.destructive} />
                    <Text style={[styles.menuText, { color: colors.destructive, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
                      {t('messagingHideGroup')}
                    </Text>
                  </Pressable>
                ) : null}
              </>
            ) : (
              <>
                <Pressable onPress={toggleBlock} disabled={blocking} style={styles.menuRow}>
                  <Ionicons name={thread?.isBlocked ? 'checkmark-circle-outline' : 'ban-outline'} size={20} color={colors.destructive} />
                  <Text style={[styles.menuText, { color: colors.destructive, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
                    {thread?.isBlocked ? t('messagingUnblock') : t('messagingBlock')}
                  </Text>
                </Pressable>
                <Pressable onPress={handleHide} disabled={hiding} style={styles.menuRow}>
                  <Ionicons name="trash-outline" size={20} color={colors.destructive} />
                  <Text style={[styles.menuText, { color: colors.destructive, fontFamily: 'ReadexPro_500Medium', textAlign: align }]}>
                    {t('messagingDeleteConversation')}
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        </Pressable>
      </Modal>

      {/* ─── Manage members: owning teacher only, custom groups only ─── */}
      <Modal visible={manageOpen} transparent animationType="slide" onRequestClose={() => setManageOpen(false)}>
        <Pressable style={styles.newChatBackdrop} onPress={() => setManageOpen(false)}>
          <Pressable style={[styles.newChatSheet, { backgroundColor: colors.background }]} onPress={e => e.stopPropagation()}>
            <View style={[styles.newChatHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Text style={[styles.modalTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align, flex: 1 }]}>
                {t('messagingManageMembers')}
              </Text>
              <Pressable onPress={() => setManageOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')}>
                <Ionicons name="close" size={24} color={colors.mutedForeground} />
              </Pressable>
            </View>
            <FlatList
              data={thread?.participants ?? []}
              keyExtractor={p => p.userId}
              style={{ maxHeight: 320 }}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}
              renderItem={({ item }) => (
                <View style={[styles.memberManageRow, { borderColor: colors.border, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Avatar firstName={item.firstName} lastName={item.lastName} size={30} colors={colors} />
                  <Text style={{ flex: 1, color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }} numberOfLines={1}>
                    {item.firstName} {item.lastName}
                  </Text>
                  {item.userId !== thread?.createdBy ? (
                    <Pressable
                      onPress={() => handleRemoveMember(item.userId)}
                      disabled={memberActionUserId === item.userId}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('messagingRemoveMember')} ${item.firstName} ${item.lastName}`}
                    >
                      <Ionicons name="close-circle" size={20} color={colors.destructive} />
                    </Pressable>
                  ) : null}
                </View>
              )}
            />
            <Pressable
              onPress={() => setAddMembersOpen(true)}
              style={[styles.addMembersRow, { borderColor: colors.primary, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <Ionicons name="person-add-outline" size={20} color={colors.primary} />
              <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_500Medium' }}>{t('messagingPickMembers')}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ─── Who is in this group: read-only, for every member (the header opens it) ─── */}
      <Modal visible={membersOpen} transparent animationType="slide" onRequestClose={() => setMembersOpen(false)}>
        <Pressable style={styles.newChatBackdrop} onPress={() => setMembersOpen(false)}>
          <Pressable style={[styles.newChatSheet, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) }]} onPress={e => e.stopPropagation()}>
            <View style={[styles.newChatHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]} numberOfLines={1}>
                  {headerTitle}
                </Text>
                <Text style={[styles.headerRole, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align, paddingHorizontal: 10 }]} numberOfLines={1}>
                  {groupSubtitle}
                </Text>
              </View>
              <Pressable onPress={() => setMembersOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('cancel')}>
                <Ionicons name="close" size={24} color={colors.mutedForeground} />
              </Pressable>
            </View>
            <FlatList
              data={thread?.participants ?? []}
              keyExtractor={p => p.userId}
              style={{ maxHeight: 360 }}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}
              renderItem={({ item }) => (
                <View style={[styles.memberManageRow, { borderColor: colors.border, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Avatar firstName={item.firstName} lastName={item.lastName} size={30} colors={colors} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', textAlign: align }} numberOfLines={1}>
                      {item.firstName} {item.lastName}
                    </Text>
                    <Text style={[styles.headerRole, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]} numberOfLines={1}>
                      {chatRoleLabel(item.role, t)}
                    </Text>
                  </View>
                </View>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <ParticipantPickerSheet
        visible={addMembersOpen}
        onClose={() => setAddMembersOpen(false)}
        excludeUserIds={(thread?.participants ?? []).map(p => p.userId)}
        onConfirm={async picked => {
          if (!threadId) return;
          try {
            const participants = await addGroupMembers(threadId, picked.map(p => p.userId));
            setThread(prev => (prev ? { ...prev, participants } : prev));
          } catch (e) {
            setError(apiErrorMessage(e, 'messagingLoadError', t));
          } finally {
            setAddMembersOpen(false);
          }
        }}
      />

      {/* ─── Message sheet, opened by long-pressing any message: react, or report someone else's ─── */}
      <Modal visible={!!sheetMessage} transparent animationType="fade" onRequestClose={() => setSheetMessageId(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setSheetMessageId(null)}>
          {sheetMessage ? (
            <View style={[styles.menuCard, { backgroundColor: colors.card }]}>
              <Text style={[styles.modalTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}>
                {t('messageReactTitle')}
              </Text>
              <View style={styles.emojiRow}>
                {REACTION_EMOJI.map(emoji => (
                  <Pressable
                    key={emoji}
                    accessibilityRole="button"
                    accessibilityLabel={emoji}
                    onPress={() => {
                      const id = sheetMessage.id;
                      setSheetMessageId(null);
                      void reactTo(id, emoji);
                    }}
                    style={[styles.emojiBtn, sheetMine === emoji && { backgroundColor: colors.secondary }]}
                  >
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </Pressable>
                ))}
              </View>

              {/* Reporting stays one tap away, the first row under the emoji — above the reactor list, which grows with the class. */}
              {sheetMessage.senderId !== user?.id ? (
                <Pressable
                  onPress={() => {
                    const target = { messageId: sheetMessage.id, senderId: sheetMessage.senderId };
                    setSheetMessageId(null);
                    // Two Modals cannot swap in the same tick on iOS — the second is dropped.
                    setTimeout(() => setReportTarget(target), 250);
                  }}
                  style={styles.menuRow}
                >
                  <Ionicons name="flag-outline" size={20} color={colors.destructive} />
                  <Text style={[styles.menuText, { color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                    {t('messageReportAction')}
                  </Text>
                </Pressable>
              ) : null}

              {/* Who reacted — teachers only; the server sends userIds to no one else. */}
              {isTeacher && (sheetMessage.reactions ?? []).length > 0 ? (
                <View>
                  <Text style={[styles.modalTitle, { color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}>
                    {t('messageReactionsList')}
                  </Text>
                  {(sheetMessage.reactions ?? []).map(r => (
                    <Text
                      key={r.emoji}
                      style={[styles.reactorLine, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: align }]}
                    >
                      {`${r.emoji}  ${reactorNames(r.userIds ?? [], user?.id, participantsById, {
                        you: t('messageReactorYou'),
                        unknown: t('messageReactorUnknown'),
                      }).join(isRTL ? '، ' : ', ')}`}
                    </Text>
                  ))}
                </View>
              ) : null}

            </View>
          ) : null}
        </Pressable>
      </Modal>

      {/* ─── Report reason picker, opened from the message sheet ─── */}
      <Modal visible={!!reportTarget} transparent animationType="fade" onRequestClose={() => setReportTarget(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setReportTarget(null)}>
          <View style={[styles.menuCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}>
              {t('messagingReportTitle')}
            </Text>
            {REPORT_REASON_KEYS.map(key => (
              <Pressable key={key} onPress={() => submitReport(key)} disabled={reporting} style={styles.menuRow}>
                <Text style={[styles.menuText, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
                  {t(key)}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>

      {/* ─── Full-screen image viewer, opened by tapping an attachment ─── */}
      <ImageViewerModal url={viewerUrl} onClose={() => setViewerUrl(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 12, alignItems: 'center', gap: 10, borderBottomWidth: 1 },
  groupIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  headerName: { fontSize: 16, flex: 1 },
  // No `flex: 1` — this sits inside its own `flex: 1` wrapper (with headerRole
  // below it) rather than being the row's only flexible child, unlike
  // headerName above which is shared with the group-thread branch.
  headerNameStacked: { fontSize: 16 },
  headerRole: { fontSize: 13 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingTop: 80, gap: 12 },
  emptyText: { fontSize: TYPE.body, lineHeight: 24 },
  errorText: { fontSize: 13, lineHeight: 21, paddingHorizontal: 16, paddingBottom: 4 },
  inputBar: { borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 10 },
  inputWrap: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 14, paddingVertical: 8, gap: 8 },
  input: { flex: 1, fontSize: TYPE.body, maxHeight: 100, paddingVertical: 0 },
  sendBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  menuCard: { width: '100%', maxWidth: 340, borderRadius: 16, padding: 10, gap: 2 },
  modalTitle: { fontSize: TYPE.body, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 4 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 10 },
  menuText: { fontSize: 14, flex: 1 },
  emojiRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, paddingVertical: 8 },
  emojiBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 24 },
  reactorLine: { fontSize: 13, lineHeight: 20, paddingHorizontal: 10, paddingVertical: 2 },
  readOnlyNotice: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 12 },
  readOnlyText: { fontSize: TYPE.body, lineHeight: 23, flexShrink: 1 },
  attachmentPreview: { alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingBottom: 8 },
  attachmentThumb: { width: 56, height: 56, borderRadius: 10 },
  newChatBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  newChatSheet: { maxHeight: '75%', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 16, gap: 12 },
  newChatHeader: { alignItems: 'center', paddingHorizontal: 16 },
  memberManageRow: { alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 4 },
  addMembersRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 16, marginBottom: 16, paddingVertical: 12, borderWidth: 1, borderRadius: 10, borderStyle: 'dashed' },
});
