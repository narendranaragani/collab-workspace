import { AlertCircle, ArrowDown, Loader2, MessageSquare } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMessages } from '../../hooks/useChat';
import { useTypingNames } from '../../lib/typingStore';
import type { ChatMessage, ConversationType } from '../../types/chat';
import type { WorkspaceMember, WorkspaceRole } from '../../types/workspace';
import { MessageItem } from './MessageItem';
import { buildListItems, mentionHandle } from './chatUtils';

interface MessageListProps {
  conversationId: string;
  conversationType: ConversationType;
  conversationLabel: string;
  members: WorkspaceMember[];
  myId: string;
  myRole: WorkspaceRole | undefined;
  /** DMs: when the other participant last read the conversation. */
  otherLastReadAt: string | null;
  onReply: (message: ChatMessage) => void;
}

const BOTTOM_THRESHOLD_PX = 120;

function TypingIndicator({ conversationId }: { conversationId: string }) {
  const names = useTypingNames(conversationId);
  if (names.length === 0) return <div className="h-5" />;
  const label =
    names.length === 1
      ? `${names[0]} is typing`
      : names.length === 2
        ? `${names[0]} and ${names[1]} are typing`
        : 'Several people are typing';
  return (
    <div className="flex h-5 items-center gap-1.5 px-4 text-xs text-slate-500" aria-live="polite">
      <span className="flex gap-0.5" aria-hidden="true">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
      {label}…
    </div>
  );
}

function MessageSkeleton() {
  return (
    <div className="space-y-5 p-4">
      {[70, 45, 85, 55].map((width, index) => (
        <div key={index} className="flex animate-pulse gap-3">
          <div className="h-9 w-9 shrink-0 rounded-full bg-slate-200" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-28 rounded bg-slate-200" />
            <div className="h-3 rounded bg-slate-100" style={{ width: `${width}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MessageList({
  conversationId,
  conversationType,
  conversationLabel,
  members,
  myId,
  myRole,
  otherLastReadAt,
  onReply,
}: MessageListProps) {
  const query = useMessages(conversationId);
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = query;

  const scrollRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const prevScrollHeightRef = useRef<number | null>(null);
  const didInitialScrollRef = useRef(false);
  const [showJump, setShowJump] = useState(false);

  // Page 0 is the newest page; flatten oldest-first.
  const messages = useMemo(
    () => [...(query.data?.pages ?? [])].reverse().flatMap((page) => page.data.messages),
    [query.data]
  );
  const items = useMemo(() => buildListItems(messages), [messages]);

  const handleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of members) map.set(mentionHandle(member.email), member.user);
    return map;
  }, [members]);
  const nameById = useMemo(
    () => new Map(members.map((m) => [m.user, m.name ?? m.email ?? 'Member'])),
    [members]
  );
  const roleById = useMemo(() => new Map(members.map((m) => [m.user, m.role])), [members]);

  // Mirrors the backend rule: owners moderate everyone, admins moderate members; never in DMs.
  const canModerate = useCallback(
    (senderId: string) => {
      if (conversationType === 'dm') return false;
      if (myRole === 'owner') return true;
      if (myRole === 'admin') {
        const senderRole = roleById.get(senderId);
        return senderRole === undefined || senderRole === 'member';
      }
      return false;
    },
    [conversationType, myRole, roleById]
  );

  const lastOwnMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].sender.id === myId && !messages[i].deletedAt) return messages[i].id;
    }
    return null;
  }, [messages, myId]);

  const lastMessage = messages[messages.length - 1];
  const firstMessageId = messages[0]?.id;

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // Initial load, and new messages: stay pinned to the bottom if the user is already there
  // (or if they just sent the message themselves).
  useLayoutEffect(() => {
    if (!lastMessage) return;
    if (!didInitialScrollRef.current) {
      didInitialScrollRef.current = true;
      scrollToBottom();
      return;
    }
    if (stickToBottomRef.current || lastMessage.sender.id === myId) {
      scrollToBottom(true);
    }
  }, [lastMessage?.id, myId, scrollToBottom]); // eslint-disable-line react-hooks/exhaustive-deps

  // Loading older history prepends content: keep the viewport anchored on what the user was reading.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && prevScrollHeightRef.current !== null) {
      el.scrollTop += el.scrollHeight - prevScrollHeightRef.current;
      prevScrollHeightRef.current = null;
    }
  }, [firstMessageId]);

  const loadOlder = useCallback(() => {
    if (!hasNextPage || isFetchingNextPage) return;
    prevScrollHeightRef.current = scrollRef.current?.scrollHeight ?? null;
    void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  useEffect(() => {
    const sentinel = topSentinelRef.current;
    const root = scrollRef.current;
    if (!sentinel || !root || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && didInitialScrollRef.current) loadOlder();
      },
      { root, rootMargin: '120px 0px 0px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadOlder, items.length]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distance < BOTTOM_THRESHOLD_PX;
    setShowJump(distance > 400);
  };

  if (query.isLoading) {
    return (
      <div className="min-h-0 flex-1 overflow-hidden" role="status" aria-label="Loading messages">
        <MessageSkeleton />
      </div>
    );
  }

  if (query.isError) {
    const forbidden = query.error.status === 403 || query.error.status === 404;
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <AlertCircle className="h-8 w-8 text-red-500" />
        <p className="text-sm font-semibold text-slate-900">
          {forbidden ? 'You can’t view this conversation' : 'Couldn’t load messages'}
        </p>
        <p className="max-w-xs text-sm text-slate-500">{query.error.message}</p>
        {!forbidden && (
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="mt-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        role="log"
        aria-live="polite"
        aria-label={`Messages in ${conversationLabel}`}
        className="min-h-0 flex-1 overflow-y-auto pb-2 pt-3"
      >
        <div ref={topSentinelRef} />
        {hasNextPage && (
          <div className="flex justify-center py-2">
            <button
              type="button"
              onClick={loadOlder}
              disabled={isFetchingNextPage}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              {isFetchingNextPage && <Loader2 className="h-3 w-3 animate-spin" />}
              {isFetchingNextPage ? 'Loading…' : 'Load older messages'}
            </button>
          </div>
        )}

        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
            <div className="rounded-full bg-slate-100 p-3 text-slate-400">
              <MessageSquare className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-slate-900">
              {conversationType === 'dm'
                ? `This is the start of your conversation with ${conversationLabel}`
                : `Welcome to ${conversationLabel}`}
            </p>
            <p className="max-w-xs text-sm text-slate-500">
              No messages yet. Say hello and start the conversation.
            </p>
          </div>
        )}

        {!hasNextPage && messages.length > 0 && (
          <p className="py-2 text-center text-[11px] text-slate-400">Beginning of conversation</p>
        )}

        {items.map((item) =>
          item.kind === 'day' ? (
            <div key={item.key} className="my-3 flex items-center gap-3 px-4">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="rounded-full border border-slate-200 bg-white px-3 py-0.5 text-[11px] font-medium text-slate-500">
                {item.label}
              </span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
          ) : (
            <MessageItem
              key={item.key}
              message={item.message}
              showHeader={item.showHeader}
              myId={myId}
              canModerate={canModerate(item.message.sender.id)}
              handleMap={handleMap}
              nameById={nameById}
              showSeen={
                conversationType === 'dm' &&
                item.message.id === lastOwnMessageId &&
                otherLastReadAt !== null &&
                new Date(otherLastReadAt).getTime() >= new Date(item.message.createdAt).getTime()
              }
              onReply={onReply}
            />
          )
        )}
      </div>

      {showJump && (
        <button
          type="button"
          onClick={() => scrollToBottom(true)}
          className="absolute bottom-7 right-5 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-md hover:bg-slate-50"
        >
          <ArrowDown className="h-3.5 w-3.5" /> Jump to latest
        </button>
      )}
      <TypingIndicator conversationId={conversationId} />
    </div>
  );
}
