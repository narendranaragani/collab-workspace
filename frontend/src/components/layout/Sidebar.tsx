import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  CircleHelp,
  FolderKanban,
  History,
  LayoutDashboard,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Users,
} from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAppSelector } from '../../store/hooks';
import { useConversations } from '../../hooks/useChat';
import type { Workspace } from '../../types/workspace';
import { Avatar } from '../ui/Avatar';
import { LogoMark } from '../ui/Logo';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';

interface SidebarProps {
  collapsed: boolean;
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  canManage: boolean;
  onSwitchWorkspace: (workspaceId: string) => void;
  onToggleCollapsed?: () => void;
  onHelp: () => void;
  onNavigate?: () => void;
}

const ICON = { className: 'h-[18px] w-[18px] shrink-0', strokeWidth: 1.75 } as const;

const menuClass = (active: boolean, collapsed: boolean) =>
  `flex h-10 items-center rounded-xl text-sm font-medium transition-colors ${
    collapsed ? 'justify-center' : 'gap-3 px-3.5'
  } ${
    active
      ? 'bg-blue-600 text-white'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

const LABEL = 'px-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500';

export function Sidebar({
  collapsed,
  workspaces,
  currentWorkspace,
  canManage,
  onSwitchWorkspace,
  onToggleCollapsed,
  onHelp,
  onNavigate,
}: SidebarProps) {
  const location = useLocation();
  const userId = useAppSelector((state) => state.auth.user?.id);
  const ownsWorkspace = workspaces.some((w) => w.owner === userId);
  const workspaceId = currentWorkspace?.id ?? '';
  const members = currentWorkspace?.members ?? [];
  const conversationsQuery = useConversations(workspaceId);
  const chatData = conversationsQuery.data?.data;
  const chatUnread = chatData
    ? [chatData.workspaceChannel, ...chatData.projectChannels, ...chatData.directMessages].reduce(
        (sum, c) => sum + c.unreadCount,
        0
      )
    : 0;

  const link = (
    to: string,
    label: string,
    icon: React.ReactNode,
    opts?: { end?: boolean; active?: boolean; badge?: number }
  ) => (
    <NavLink
      key={label}
      to={to}
      end={opts?.end}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      className={({ isActive }) => menuClass(opts?.active ?? isActive, collapsed)}
    >
      <span className="relative flex">
        {icon}
        {collapsed && (opts?.badge ?? 0) > 0 && (
          <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-blue-600 ring-2 ring-white" />
        )}
      </span>
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && (opts?.badge ?? 0) > 0 && (
        <span
          aria-label={`${opts?.badge} unread chat messages`}
          className="ml-auto inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-blue-600 px-1.5 text-[11px] font-semibold leading-5 text-white"
        >
          {(opts?.badge ?? 0) > 99 ? '99+' : opts?.badge}
        </span>
      )}
    </NavLink>
  );

  const projectsActive =
    location.pathname.startsWith('/projects/') ||
    (workspaceId !== '' && location.pathname === `/workspaces/${workspaceId}/projects`);
  const membersActive =
    workspaceId !== '' &&
    location.pathname === `/workspaces/${workspaceId}` &&
    location.hash !== '#settings';

  return (
    <div className="flex h-full flex-col px-3 pb-3 pt-5">
      <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5 px-2'}`}>
        <Link to="/dashboard" onClick={onNavigate} className="flex items-center gap-2.5" aria-label="Collab home">
          <LogoMark className="h-8 w-8" />
          {!collapsed && (
            <span className="text-xl font-semibold tracking-tight text-slate-900">Collab</span>
          )}
        </Link>
      </div>

      <div className="mt-4 border-t border-slate-200 pt-3">
        <WorkspaceSwitcher
          workspaces={workspaces}
          current={currentWorkspace}
          collapsed={collapsed}
          onSwitch={onSwitchWorkspace}
        />
      </div>

      {!collapsed && <p className={`${LABEL} mb-2 mt-5`}>Menu</p>}
      <nav aria-label="Primary" className={`space-y-1 ${collapsed ? 'mt-4' : ''}`}>
        {link('/dashboard', 'Dashboard', <LayoutDashboard {...ICON} />)}
        {ownsWorkspace && link('/owner', 'Owner Dashboard', <BarChart3 {...ICON} />)}
        {link(
          workspaceId ? `/workspaces/${workspaceId}/projects` : '/workspaces',
          'Projects',
          <FolderKanban {...ICON} />,
          { active: projectsActive }
        )}
        {link('/my-tasks', 'My Tasks', <CheckSquare {...ICON} />)}
        {link('/calendar', 'Calendar', <CalendarDays {...ICON} />)}
        {workspaceId &&
          link(`/workspaces/${workspaceId}/chat`, 'Chat', <MessageSquare {...ICON} />, {
            badge: chatUnread,
          })}
        {workspaceId &&
          link(`/workspaces/${workspaceId}/activity`, 'Activity', <History {...ICON} />)}
        {workspaceId &&
          link(`/workspaces/${workspaceId}`, 'Members', <Users {...ICON} />, {
            end: true,
            active: membersActive,
          })}
      </nav>

      {!collapsed ? (
        <>
          <p className={`${LABEL} mb-2 mt-5`}>Team</p>
          <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
            {members.length === 0 && (
              <li className="px-3.5 text-sm text-slate-400">No members yet</li>
            )}
            {members.map((member) => (
              <li key={member.user}>
                <Link
                  to={workspaceId ? `/workspaces/${workspaceId}` : '/workspaces'}
                  onClick={onNavigate}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2 transition-colors hover:bg-slate-50"
                >
                  <Avatar
                    name={member.name}
                    email={member.email}
                    src={member.avatarUrl}
                    gravatar
                    size="md"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900">
                      {member.name ?? member.email ?? 'Member'}
                    </span>
                    <span className="block truncate text-xs capitalize text-slate-500">
                      {member.role}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="flex-1" />
      )}

      <div
        className={`mt-3 flex items-center border-t border-slate-200 pt-3 ${
          collapsed ? 'flex-col gap-1' : 'justify-between px-1'
        }`}
      >
        <div className={`flex ${collapsed ? 'flex-col' : ''} gap-1`}>
          {canManage && workspaceId && (
            <Link
              to={`/workspaces/${workspaceId}#settings`}
              onClick={onNavigate}
              aria-label="Workspace settings"
              title="Workspace settings"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Settings className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </Link>
          )}
          <button
            type="button"
            onClick={onHelp}
            aria-label="Help and shortcuts"
            title="Help and shortcuts (?)"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <CircleHelp className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>
        {onToggleCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title="Toggle sidebar (Ctrl B)"
            className="hidden rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:block"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />
            ) : (
              <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.75} />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
