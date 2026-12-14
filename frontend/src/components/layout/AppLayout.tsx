import { Menu, X } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useWorkspaceProjects } from '../../hooks/useProjects';
import { useWorkspaces } from '../../hooks/useWorkspaces';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { setActiveWorkspaceId } from '../../store/workspaceSlice';
import { DashboardCreateTaskModal } from '../task/DashboardCreateTaskModal';
import { useToast } from '../ui/toastContext';
import { CommandPalette } from './CommandPalette';
import { NotificationBell } from './NotificationBell';
import { ShortcutsDialog } from './ShortcutsDialog';
import { Sidebar } from './Sidebar';
import { ThemeToggle } from './ThemeToggle';
import { UserProfileMenu } from './UserProfileMenu';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface AppLayoutProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** Replaces the default title/subtitle block (e.g. project icon + progress). */
  headerContent?: ReactNode;
  /** @deprecated breadcrumbs are no longer rendered; accepted for compatibility */
  breadcrumbs?: BreadcrumbItem[];
  activeWorkspaceId?: string;
  hidePageHeader?: boolean;
  children: ReactNode;
}

const COLLAPSE_KEY = 'collab.sidebar.collapsed';

const isTypingTarget = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
};

export function AppLayout({
  title,
  subtitle,
  actions,
  headerContent,
  activeWorkspaceId: propWorkspaceId,
  hidePageHeader = false,
  children,
}: AppLayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const { showToast } = useToast();
  useDocumentTitle(title);

  const user = useAppSelector((state) => state.auth.user);
  const storedWorkspaceId = useAppSelector((state) => state.workspace.activeWorkspaceId);
  const { data: workspacesData } = useWorkspaces();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);

  const workspaces = useMemo(() => workspacesData?.data.workspaces ?? [], [workspacesData]);

  const resolvedWorkspaceId =
    propWorkspaceId ||
    (storedWorkspaceId && workspaces.some((w) => w.id === storedWorkspaceId)
      ? storedWorkspaceId
      : (workspaces[0]?.id ?? ''));

  useEffect(() => {
    if (
      resolvedWorkspaceId &&
      resolvedWorkspaceId !== storedWorkspaceId &&
      workspaces.some((w) => w.id === resolvedWorkspaceId)
    ) {
      dispatch(setActiveWorkspaceId(resolvedWorkspaceId));
    }
  }, [resolvedWorkspaceId, storedWorkspaceId, workspaces, dispatch]);

  const currentWorkspace = workspaces.find((w) => w.id === resolvedWorkspaceId) ?? null;
  const currentMemberRole = currentWorkspace?.members.find((m) => m.user === user?.id)?.role;
  const canManageWorkspace = currentMemberRole === 'owner' || currentMemberRole === 'admin';

  const projectsQuery = useWorkspaceProjects(resolvedWorkspaceId, 'all');
  const projects = useMemo(() => projectsQuery.data?.data.projects ?? [], [projectsQuery.data]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const openCreateTask = useCallback(() => {
    if (!canManageWorkspace) return;
    if (projects.length === 0) {
      showToast({ variant: 'info', message: 'Create a project before adding tasks.' });
      navigate(`/workspaces/${resolvedWorkspaceId}/projects`);
      return;
    }
    setCreateTaskOpen(true);
  }, [canManageWorkspace, projects.length, showToast, navigate, resolvedWorkspaceId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (mod && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        toggleCollapsed();
      } else if (!mod && !event.altKey && !isTypingTarget(event.target)) {
        if (event.key === '?') {
          event.preventDefault();
          setShortcutsOpen(true);
        } else if (event.key.toLowerCase() === 'c') {
          event.preventDefault();
          openCreateTask();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleCollapsed, openCreateTask]);

  const handleWorkspaceSwitch = (nextWorkspaceId: string) => {
    if (!nextWorkspaceId) return;
    dispatch(setActiveWorkspaceId(nextWorkspaceId));
    setMobileMenuOpen(false);

    if (
      location.pathname.startsWith('/workspaces/') ||
      location.pathname.startsWith('/projects/') ||
      location.pathname.startsWith('/tasks/')
    ) {
      navigate(`/workspaces/${nextWorkspaceId}`);
    }
  };

  const sidebar = (isCollapsed: boolean, onNavigate?: () => void) => (
    <Sidebar
      collapsed={isCollapsed}
      workspaces={workspaces}
      currentWorkspace={currentWorkspace}
      canManage={canManageWorkspace}
      onSwitchWorkspace={handleWorkspaceSwitch}
      onToggleCollapsed={onNavigate ? undefined : toggleCollapsed}
      onHelp={() => {
        onNavigate?.();
        setShortcutsOpen(true);
      }}
      onNavigate={onNavigate}
    />
  );

  return (
    <div className="flex h-screen overflow-hidden bg-canvas">
      <aside
        className={`hidden h-full shrink-0 border-r border-slate-200 bg-sidebar transition-[width] duration-150 lg:block ${
          collapsed ? 'w-[76px]' : 'w-[272px]'
        }`}
      >
        {sidebar(collapsed)}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40 animate-fade-in"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 h-full w-72 max-w-full border-r border-slate-200 bg-sidebar animate-fade-in">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close menu"
              className="absolute right-2 top-2 z-10 rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
            {sidebar(false, () => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {paletteOpen && (
        <CommandPalette onClose={() => setPaletteOpen(false)} workspaceId={resolvedWorkspaceId} />
      )}
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {createTaskOpen && projects.length > 0 && (
        <DashboardCreateTaskModal
          open={createTaskOpen}
          projects={projects}
          members={currentWorkspace?.members ?? []}
          defaultAssigneeId={user?.id ?? ''}
          onClose={() => setCreateTaskOpen(false)}
          onCreated={(taskTitle) =>
            showToast({ variant: 'success', message: `Created "${taskTitle}".` })
          }
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-4 px-5 pb-3 pt-5 sm:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.75} />
            </button>
            {!hidePageHeader &&
              (headerContent ?? (
                <div className="min-w-0">
                  <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
                    {title}
                  </h1>
                  {subtitle && <p className="mt-0.5 truncate text-sm text-slate-500">{subtitle}</p>}
                </div>
              ))}
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {!hidePageHeader && actions}
            <div className={`flex items-center gap-0.5 ${hidePageHeader ? '' : 'border-l border-slate-200 pl-3'}`}>
              <ThemeToggle />
              <NotificationBell workspaces={workspaces} activeWorkspaceId={resolvedWorkspaceId} />
              <UserProfileMenu />
            </div>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 focus:outline-none sm:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
