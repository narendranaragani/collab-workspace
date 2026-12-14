import { ArrowLeft, Hash, Info, Lock, MessageSquare, Search, ShieldAlert } from 'lucide-react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ChannelInfoPanel } from '../components/chat/ChannelInfoPanel';
import { ChatSidebar } from '../components/chat/ChatSidebar';
import { Composer } from '../components/chat/Composer';
import { MessageList } from '../components/chat/MessageList';
import { AvatarWithPresence } from '../components/chat/PresenceDot';
import { SearchPanel } from '../components/chat/SearchPanel';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/ui/Avatar';
import { useToast } from '../components/ui/toastContext';
import {
  useConversations,
  useMarkConversationRead,
  useOpenDirectMessage,
  usePresence,
} from '../hooks/useChat';
import { useWorkspace } from '../hooks/useWorkspaces';
import { acquireSocket } from '../lib/socket';
import { useAppSelector } from '../store/hooks';
import type { ChatMessage, Conversation, SearchResult } from '../types/chat';
import type { WorkspaceMember } from '../types/workspace';

const EMPTY_SET: Set<string> = new Set();

const subscribeMedia = (query: string) => (callback: () => void) => {
  const mql = window.matchMedia(query);
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
};

const useMediaQuery = (query: string): boolean =>
  useSyncExternalStore(
    subscribeMedia(query),
    () => window.matchMedia(query).matches,
    () => false
  );

const subscribeVisibility = (callback: () => void) => {
  document.addEventListener('visibilitychange', callback);
  return () => document.removeEventListener('visibilitychange', callback);
};

const usePageVisible = (): boolean =>
  useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === 'visible',
    () => true
  );

type SidePanel = 'none' | 'info' | 'search';

interface ConversationPaneProps {
  workspaceId: string;
  workspaceName: string;
  conversation: Conversation;
  members: WorkspaceMember[];
  myId: string;
  myRole: WorkspaceMember['role'] | undefined;
  onlineIds: Set<string>;
  panel: SidePanel;
  onPanelChange: (panel: SidePanel) => void;
  onBack: () => void;
  onStartDm: (userId: string) => void;
  onOpenResult: (result: SearchResult) => void;
}

/** Everything that belongs to one open conversation. Remounted per conversation (see `key`). */
function ConversationPane({
  workspaceId,
  workspaceName,
  conversation,
  members,
  myId,
  myRole,
  onlineIds,
  panel,
  onPanelChange,
  onBack,
  onStartDm,
  onOpenResult,
}: ConversationPaneProps) {
  const { showToast } = useToast();
  const accessToken = useAppSelector((state) => state.auth.accessToken);
  const markRead = useMarkConversationRead();
  const visible = usePageVisible();
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);

  const conversationId = conversation.id;
  const unread = conversation.unreadCount;

  // Join the realtime room for this conversation (the server re-checks access before joining).
  useEffect(() => {
    if (!accessToken) return;
    const socket = acquireSocket(accessToken);
    const join = () => {
      socket.emit('chat:join', conversationId, (ack?: { ok: boolean; error?: string }) => {
        if (ack && !ack.ok) {
          showToast({ variant: 'error', message: ack.error ?? 'Live updates unavailable here.' });
        }
      });
    };
    if (socket.connected) join();
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
      socket.emit('chat:leave', conversationId);
    };
  }, [accessToken, conversationId, showToast]);

  // Anything that arrives while this conversation is open and visible counts as read.
  const { mutate: markConversationRead } = markRead;
  useEffect(() => {
    if (!visible || unread === 0) return;
    const timer = setTimeout(() => markConversationRead(conversationId), 400);
    return () => clearTimeout(timer);
  }, [visible, unread, conversationId, markConversationRead]);

  const isDm = conversation.type === 'dm';
  const other = conversation.otherUser;
  const otherOnline = Boolean(other && onlineIds.has(other.id));

  const mentionable = useMemo(() => {
    const pool = isDm ? members.filter((m) => m.user === other?.id) : members;
    return pool.filter((m) => m.user !== myId);
  }, [members, isDm, other?.id, myId]);

  const togglePanel = (target: Exclude<SidePanel, 'none'>) =>
    onPanelChange(panel === target ? 'none' : target);

  return (
    <>
      <section className="flex min-w-0 flex-1 flex-col" aria-label={`Conversation ${conversation.name}`}>
        <header className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-2.5 sm:px-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          {isDm ? (
            <AvatarWithPresence online={otherOnline}>
              <Avatar name={other?.name} email={other?.email} src={other?.avatarUrl} size="sm" />
            </AvatarWithPresence>
          ) : (
            <Hash className="h-5 w-5 shrink-0 text-slate-400" />
          )}

          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-1.5 truncate text-sm font-semibold text-slate-900">
              {conversation.name}
              {isDm && <Lock className="h-3 w-3 text-slate-400" aria-label="Private" />}
            </h2>
            <p className="truncate text-xs text-slate-500">
              {isDm
                ? otherOnline
                  ? 'Online'
                  : 'Offline'
                : conversation.type === 'project'
                  ? 'Project channel'
                  : `${members.length} members · ${members.filter((m) => onlineIds.has(m.user)).length} online`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => togglePanel('search')}
            aria-label="Search messages"
            aria-pressed={panel === 'search'}
            className={`rounded-lg p-2 hover:bg-slate-100 ${panel === 'search' ? 'bg-slate-100 text-blue-700' : 'text-slate-500'}`}
          >
            <Search className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => togglePanel('info')}
            aria-label="Channel details and members"
            aria-pressed={panel === 'info'}
            className={`rounded-lg p-2 hover:bg-slate-100 ${panel === 'info' ? 'bg-slate-100 text-blue-700' : 'text-slate-500'}`}
          >
            <Info className="h-[18px] w-[18px]" />
          </button>
        </header>

        <MessageList
          conversationId={conversationId}
          conversationType={conversation.type}
          conversationLabel={isDm ? conversation.name : `#${conversation.name}`}
          members={members}
          myId={myId}
          myRole={myRole}
          otherLastReadAt={conversation.otherLastReadAt}
          onReply={setReplyTo}
        />

        <Composer
          conversationId={conversationId}
          placeholder={isDm ? `Message ${conversation.name}` : `Message #${conversation.name}`}
          mentionable={mentionable}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
        />
      </section>

      {panel !== 'none' && (
        <>
          <div className="fixed inset-0 z-30 bg-black/30 xl:hidden" onClick={() => onPanelChange('none')} aria-hidden="true" />
          <aside
            aria-label={panel === 'search' ? 'Message search' : 'Details'}
            className="fixed inset-y-0 right-0 z-40 w-80 max-w-full border-l border-slate-200 bg-white shadow-xl xl:static xl:z-auto xl:shrink-0 xl:shadow-none"
          >
            {panel === 'search' ? (
              <SearchPanel workspaceId={workspaceId} onClose={() => onPanelChange('none')} onOpenResult={onOpenResult} />
            ) : (
              <ChannelInfoPanel
                conversation={conversation}
                workspaceName={workspaceName}
                members={members}
                myId={myId}
                onlineIds={onlineIds}
                onStartDm={onStartDm}
                onClose={() => onPanelChange('none')}
              />
            )}
          </aside>
        </>
      )}
    </>
  );
}

export function ChatPage() {
  const { workspaceId = '', conversationId = '' } = useParams<{
    workspaceId: string;
    conversationId?: string;
  }>();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const user = useAppSelector((state) => state.auth.user);
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const workspaceQuery = useWorkspace(workspaceId);
  const workspace = workspaceQuery.data?.data.workspace;
  const members = useMemo(() => workspace?.members ?? [], [workspace]);
  const myId = user?.id ?? '';
  const myRole = members.find((m) => m.user === myId)?.role;

  const conversationsQuery = useConversations(workspaceId);
  const presenceQuery = usePresence(workspaceId);
  const onlineIds = presenceQuery.data ?? EMPTY_SET;
  const openDm = useOpenDirectMessage(workspaceId);

  const [panel, setPanel] = useState<SidePanel>('none');

  const listData = conversationsQuery.data?.data;
  const active = useMemo(() => {
    if (!listData || !conversationId) return undefined;
    return [listData.workspaceChannel, ...listData.projectChannels, ...listData.directMessages].find(
      (c) => c.id === conversationId
    );
  }, [listData, conversationId]);

  const goTo = (id: string) => navigate(`/workspaces/${workspaceId}/chat/${id}`);

  const startDm = (userId: string) =>
    openDm.mutate(userId, {
      onSuccess: (conversation) => {
        setPanel('none');
        goTo(conversation.id);
      },
      onError: (error) => showToast({ variant: 'error', message: error.message }),
    });

  // Desktop: land on #general like Slack does. Mobile keeps the conversation list.
  if (isDesktop && !conversationId && listData) {
    return <Navigate to={`/workspaces/${workspaceId}/chat/${listData.workspaceChannel.id}`} replace />;
  }

  const forbidden = workspaceQuery.isError && workspaceQuery.error.status === 403;
  const showListOnMobile = !conversationId;

  return (
    <AppLayout title="Chat" activeWorkspaceId={workspaceId} hidePageHeader>
      <div className="flex h-full min-h-[480px] overflow-hidden rounded-xl border border-slate-200 bg-white">
        {forbidden ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
            <ShieldAlert className="h-8 w-8 text-amber-500" />
            <h1 className="text-base font-semibold text-slate-900">Access denied</h1>
            <p className="max-w-sm text-sm text-slate-600">
              You are not a member of this workspace, so its conversations are not available to you.
            </p>
          </div>
        ) : (
          <>
            <aside
              className={`${showListOnMobile ? 'flex' : 'hidden'} w-full shrink-0 flex-col border-r border-slate-200 bg-slate-50/50 lg:flex lg:w-72`}
            >
              <ChatSidebar
                workspaceName={workspace?.name ?? 'Workspace'}
                data={listData}
                isLoading={conversationsQuery.isLoading}
                error={conversationsQuery.error}
                onRetry={() => void conversationsQuery.refetch()}
                members={members}
                myId={myId}
                onlineIds={onlineIds}
                activeId={conversationId}
                onSelect={(c) => goTo(c.id)}
                onStartDm={startDm}
                startingDm={openDm.isPending}
              />
            </aside>

            <div className={`${showListOnMobile ? 'hidden lg:flex' : 'flex'} min-w-0 flex-1`}>
              {active && workspace ? (
                <ConversationPane
                  key={active.id}
                  workspaceId={workspaceId}
                  workspaceName={workspace.name}
                  conversation={active}
                  members={members}
                  myId={myId}
                  myRole={myRole}
                  onlineIds={onlineIds}
                  panel={panel}
                  onPanelChange={setPanel}
                  onBack={() => navigate(`/workspaces/${workspaceId}/chat`)}
                  onStartDm={startDm}
                  onOpenResult={(result) => {
                    setPanel('none');
                    goTo(result.conversation.id);
                  }}
                />
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
                  <div className="rounded-full bg-slate-100 p-3 text-slate-400">
                    <MessageSquare className="h-6 w-6" />
                  </div>
                  {conversationId && listData ? (
                    <>
                      <p className="text-sm font-semibold text-slate-900">Conversation not found</p>
                      <p className="max-w-xs text-sm text-slate-500">
                        It may have been removed, or you may not have access to it.
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-slate-500" role="status">
                      {conversationsQuery.isError ? 'Conversations could not be loaded.' : 'Select a conversation to start chatting.'}
                    </p>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
