import { ArrowRight, AtSign, Bell, CheckCheck, Loader2, Mail, MessageSquare, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useWorkspaceActivities } from '../../hooks/useActivities';
import {
  useChatNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from '../../hooks/useChat';
import { useMyPendingInvitations } from '../../hooks/useInvitations';
import type { ActivityItem } from '../../types/activity';
import type { Workspace } from '../../types/workspace';
import { formatRelativeTime } from '../../utils/time';
import { ActivityIcon } from '../activity/ActivityIcon';
import { Avatar } from '../ui/Avatar';

interface NotificationBellProps {
  workspaces: Workspace[];
  activeWorkspaceId?: string;
}

const getActorInfo = (actor: ActivityItem['actor']) => {
  if (typeof actor === 'object' && actor !== null) {
    return { name: actor.name, email: actor.email };
  }
  return { name: 'Team Member', email: undefined };
};

export function NotificationBell({ workspaces, activeWorkspaceId }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const targetWorkspace =
    workspaces.find((ws) => ws.id === activeWorkspaceId) ?? workspaces[0] ?? null;
  const targetWorkspaceId = targetWorkspace?.id ?? '';

  const pendingInvitationsQuery = useMyPendingInvitations(true);
  const pendingInvitations = pendingInvitationsQuery.data?.data.invitations ?? [];

  const chatNotificationsQuery = useChatNotifications('');
  const chatNotifications = chatNotificationsQuery.data?.data.notifications ?? [];
  const chatUnread = chatNotificationsQuery.data?.data.unreadCount ?? 0;
  const markOneRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const activitiesQuery = useWorkspaceActivities(
    targetWorkspaceId,
    { page: 1, limit: 8 },
    open && Boolean(targetWorkspaceId)
  );

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const activities = activitiesQuery.data?.data.activities ?? [];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={
          chatUnread > 0
            ? `Notifications and recent activity, ${chatUnread} unread messages`
            : 'Notifications and recent activity'
        }
        aria-expanded={open}
        onClick={() => {
          setNowMs(Date.now());
          setOpen((prev) => !prev);
        }}
        className="relative rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
      >
        <Bell className="h-4 w-4" strokeWidth={1.75} />
        {chatUnread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-[1.1rem] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold leading-4 text-white ring-2 ring-white">
            {chatUnread > 9 ? '9+' : chatUnread}
          </span>
        )}
        {chatUnread === 0 && pendingInvitations.length > 0 && (
          <span
            aria-label={`${pendingInvitations.length} pending invitations`}
            className="absolute right-1 top-1 h-2 w-2 rounded-full bg-blue-600 ring-2 ring-white"
          />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications and activity"
          className="absolute right-0 mt-1.5 w-80 origin-top-right animate-pop overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg z-50 sm:w-96"
        >
          <div className="px-4 py-3 border-b border-slate-100 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Notifications</h3>
              <p className="text-[11px] text-slate-500">
                {targetWorkspace
                  ? `${targetWorkspace.name} · Invitations & activity`
                  : 'Pending invitations & workspace activity'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close notifications panel"
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {pendingInvitations.length > 0 && (
            <div className="bg-blue-50/70 border-b border-blue-100 px-4 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <p className="text-xs font-medium text-blue-900 truncate">
                    {pendingInvitations.length} pending workspace{' '}
                    {pendingInvitations.length === 1 ? 'invitation' : 'invitations'}
                  </p>
                </div>
                <Link
                  to="/workspaces"
                  onClick={() => setOpen(false)}
                  className="text-[11px] font-semibold text-blue-700 hover:text-blue-800 shrink-0"
                >
                  Review →
                </Link>
              </div>
            </div>
          )}

          <div className="border-b border-slate-100">
            <div className="flex items-center justify-between px-4 py-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Messages &amp; mentions
              </p>
              {chatUnread > 0 && (
                <button
                  type="button"
                  onClick={() => markAllRead.mutate()}
                  disabled={markAllRead.isPending}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800 disabled:opacity-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                </button>
              )}
            </div>
            {chatNotificationsQuery.isError && (
              <p className="px-4 pb-3 text-xs text-red-600">{chatNotificationsQuery.error.message}</p>
            )}
            {!chatNotificationsQuery.isError && chatNotifications.length === 0 && (
              <p className="px-4 pb-3 text-xs text-slate-500">
                {chatNotificationsQuery.isLoading
                  ? 'Loading…'
                  : 'No direct messages or mentions yet.'}
              </p>
            )}
            <ul className="max-h-60 divide-y divide-slate-50 overflow-y-auto">
              {chatNotifications.slice(0, 8).map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.readAt) markOneRead.mutate(n.id);
                      setOpen(false);
                      navigate(`/workspaces/${n.workspaceId}/chat/${n.conversationId}`);
                    }}
                    className={`flex w-full items-start gap-2.5 px-4 py-2.5 text-left hover:bg-slate-50 ${
                      n.readAt ? '' : 'bg-blue-50/50'
                    }`}
                  >
                    <Avatar name={n.actor.name} src={n.actor.avatarUrl} size="xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs leading-snug text-slate-700">
                        <span className="font-medium text-slate-900">{n.actor.name}</span>{' '}
                        {n.type === 'dm'
                          ? 'sent you a message'
                          : `mentioned you in #${n.channelName ?? 'chat'}`}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">{n.preview}</span>
                      <span className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                        {n.type === 'dm' ? (
                          <MessageSquare className="h-3 w-3" />
                        ) : (
                          <AtSign className="h-3 w-3" />
                        )}
                        {n.workspaceName} · {formatRelativeTime(n.createdAt, nowMs)}
                      </span>
                    </span>
                    {!n.readAt && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="Unread" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {!targetWorkspaceId && (
              <div className="p-6 text-center text-xs text-slate-500">
                Join or create a workspace to see recent activity here.
              </div>
            )}

            {targetWorkspaceId && activitiesQuery.isLoading && (
              <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span>Loading recent activity...</span>
              </div>
            )}

            {targetWorkspaceId && activitiesQuery.isError && (
              <div className="p-4 text-xs text-red-600">{activitiesQuery.error.message}</div>
            )}

            {targetWorkspaceId &&
              !activitiesQuery.isLoading &&
              !activitiesQuery.isError &&
              activities.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500">
                  No recent activity in this workspace yet.
                </div>
              )}

            {targetWorkspaceId &&
              !activitiesQuery.isLoading &&
              !activitiesQuery.isError &&
              activities.map((item) => {
                const actor = getActorInfo(item.actor);
                const destination =
                  item.task && item.action !== 'task.deleted' && item.action !== 'project.deleted'
                    ? `/tasks/${item.task}`
                    : item.project && item.action !== 'project.deleted'
                      ? `/projects/${item.project}`
                      : `/workspaces/${item.workspace}/activity`;

                return (
                  <Link
                    key={item.id}
                    to={destination}
                    onClick={() => setOpen(false)}
                    className="flex items-start gap-2.5 px-4 py-3 hover:bg-slate-50 transition-colors"
                  >
                    <Avatar name={actor.name} email={actor.email} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-slate-700 leading-snug">
                        <span className="font-medium text-slate-900">{actor.name}</span> —{' '}
                        {item.description}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                        <ActivityIcon action={item.action} />
                        <span>{formatRelativeTime(item.createdAt, nowMs)}</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
          </div>

          {targetWorkspaceId && (
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 text-right">
              <Link
                to={`/workspaces/${targetWorkspaceId}/activity`}
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                View full activity feed
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
