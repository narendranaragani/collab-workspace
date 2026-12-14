import { AlertCircle, Hash, Loader2, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Conversation, ConversationListData } from '../../types/chat';
import type { WorkspaceMember } from '../../types/workspace';
import { Avatar } from '../ui/Avatar';
import { AvatarWithPresence } from './PresenceDot';

interface ChatSidebarProps {
  workspaceName: string;
  data: ConversationListData | undefined;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  members: WorkspaceMember[];
  myId: string;
  onlineIds: Set<string>;
  activeId: string;
  onSelect: (conversation: Conversation) => void;
  onStartDm: (userId: string) => void;
  startingDm: boolean;
}

function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      aria-label={`${count} unread`}
      className="ml-auto inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-blue-600 px-1.5 text-[11px] font-semibold leading-5 text-white"
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

function SectionHeading({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mt-4 flex items-center justify-between px-3 pb-1">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{children}</h3>
      {action}
    </div>
  );
}

export function ChatSidebar({
  workspaceName,
  data,
  isLoading,
  error,
  onRetry,
  members,
  myId,
  onlineIds,
  activeId,
  onSelect,
  onStartDm,
  startingDm,
}: ChatSidebarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) setPickerOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setPickerOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [pickerOpen]);

  const channelRow = (conversation: Conversation) => {
    const active = conversation.id === activeId;
    const unread = conversation.unreadCount > 0;
    return (
      <li key={conversation.id}>
        <button
          type="button"
          onClick={() => onSelect(conversation)}
          aria-current={active ? 'page' : undefined}
          className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm ${
            active
              ? 'bg-blue-600 text-white'
              : unread
                ? 'font-semibold text-slate-900 hover:bg-slate-100'
                : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Hash className="h-4 w-4 shrink-0 opacity-70" />
          <span className="truncate">{conversation.name}</span>
          {!active && <UnreadBadge count={conversation.unreadCount} />}
        </button>
      </li>
    );
  };

  const dmRow = (conversation: Conversation) => {
    const active = conversation.id === activeId;
    const other = conversation.otherUser;
    const unread = conversation.unreadCount > 0;
    return (
      <li key={conversation.id}>
        <button
          type="button"
          onClick={() => onSelect(conversation)}
          aria-current={active ? 'page' : undefined}
          className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-sm ${
            active
              ? 'bg-blue-600 text-white'
              : unread
                ? 'font-semibold text-slate-900 hover:bg-slate-100'
                : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <AvatarWithPresence online={Boolean(other && onlineIds.has(other.id))}>
            <Avatar name={other?.name} email={other?.email} src={other?.avatarUrl} size="xs" />
          </AvatarWithPresence>
          <span className="min-w-0 flex-1">
            <span className="block truncate">{conversation.name}</span>
            {conversation.lastMessagePreview && !active && (
              <span className="block truncate text-[11px] font-normal text-slate-400">
                {conversation.lastMessagePreview}
              </span>
            )}
          </span>
          {!active && <UnreadBadge count={conversation.unreadCount} />}
        </button>
      </li>
    );
  };

  const others = members.filter((m) => m.user !== myId);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-slate-200 px-4 py-3">
        <h2 className="truncate text-sm font-semibold text-slate-900">{workspaceName}</h2>
        <p className="text-xs text-slate-500">Team communication</p>
      </div>

      <nav aria-label="Conversations" className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {isLoading && (
          <div className="flex items-center gap-2 px-3 py-6 text-xs text-slate-500" role="status">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" /> Loading conversations…
          </div>
        )}

        {error && (
          <div className="m-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <p className="flex items-center gap-1.5 font-medium">
              <AlertCircle className="h-3.5 w-3.5" /> Couldn’t load conversations
            </p>
            <p className="mt-1">{error.message}</p>
            <button type="button" onClick={onRetry} className="mt-2 font-semibold underline">
              Retry
            </button>
          </div>
        )}

        {data && (
          <>
            <SectionHeading>Channels</SectionHeading>
            <ul className="space-y-0.5">{channelRow(data.workspaceChannel)}</ul>

            <SectionHeading>Project channels</SectionHeading>
            {data.projectChannels.length === 0 ? (
              <p className="px-3 py-1 text-xs text-slate-400">
                Every project gets a channel automatically.{' '}
                <Link to={`/workspaces/${data.workspaceChannel.workspaceId}/projects`} className="font-medium text-blue-700 hover:underline">
                  Create a project
                </Link>
              </p>
            ) : (
              <ul className="space-y-0.5">{data.projectChannels.map(channelRow)}</ul>
            )}

            <SectionHeading
              action={
                <div ref={pickerRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setPickerOpen((open) => !open)}
                    aria-label="Start a direct message"
                    aria-expanded={pickerOpen}
                    disabled={startingDm}
                    className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    {startingDm ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  </button>
                  {pickerOpen && (
                    <div className="absolute right-0 top-full z-30 mt-1 w-64 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg animate-pop">
                      <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Message a teammate
                      </p>
                      {others.length === 0 && (
                        <p className="px-3 py-3 text-xs text-slate-500">
                          Invite teammates to this workspace to message them.
                        </p>
                      )}
                      <ul className="max-h-64 overflow-y-auto">
                        {others.map((member) => (
                          <li key={member.user}>
                            <button
                              type="button"
                              onClick={() => {
                                setPickerOpen(false);
                                onStartDm(member.user);
                              }}
                              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm hover:bg-slate-50"
                            >
                              <AvatarWithPresence online={onlineIds.has(member.user)}>
                                <Avatar name={member.name} email={member.email} size="xs" />
                              </AvatarWithPresence>
                              <span className="min-w-0 flex-1 truncate text-slate-800">
                                {member.name ?? member.email}
                              </span>
                              <span className="text-[11px] capitalize text-slate-400">{member.role}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              }
            >
              Direct messages
            </SectionHeading>
            {data.directMessages.length === 0 ? (
              <p className="px-3 py-1 text-xs text-slate-400">
                No direct messages yet. Use + to message a teammate privately.
              </p>
            ) : (
              <ul className="space-y-0.5">{data.directMessages.map(dmRow)}</ul>
            )}
          </>
        )}
      </nav>
    </div>
  );
}
