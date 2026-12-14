import {
  Briefcase,
  CheckSquare,
  CornerDownLeft,
  FolderKanban,
  History,
  LayoutDashboard,
  CalendarDays,
  LogOut,
  Moon,
  Search,
  User,
} from 'lucide-react';
import { type ComponentType, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLogout } from '../../hooks/useLogout';
import { useWorkspaceProjects } from '../../hooks/useProjects';
import { useTheme } from '../../hooks/useTheme';
import { useWorkspaceTasks } from '../../hooks/useWorkspaceTasks';

interface Command {
  id: string;
  label: string;
  hint?: string;
  group: 'Navigate' | 'Projects' | 'Tasks' | 'Actions';
  icon: ComponentType<{ className?: string }>;
  run: () => void;
}

export function CommandPaletteTrigger({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open command palette"
      className="hidden md:inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer"
    >
      <Search className="w-3.5 h-3.5" />
      Search
      <kbd className="rounded border border-slate-300 bg-white px-1.5 text-[10px] font-semibold text-slate-500">
        Ctrl K
      </kbd>
    </button>
  );
}

export function CommandPalette({
  onClose,
  workspaceId,
}: {
  onClose: () => void;
  workspaceId: string;
}) {
  const navigate = useNavigate();
  const { logout } = useLogout();
  const { toggle } = useTheme();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const projectsQuery = useWorkspaceProjects(workspaceId, 'all');
  const projects = useMemo(() => projectsQuery.data?.data.projects ?? [], [projectsQuery.data]);
  const { tasks } = useWorkspaceTasks(projects);

  const commands = useMemo<Command[]>(() => {
    const go = (path: string) => () => navigate(path);
    const base: Command[] = [
      { id: 'nav-dashboard', label: 'Go to Dashboard', group: 'Navigate', icon: LayoutDashboard, run: go('/dashboard') },
      { id: 'nav-my-tasks', label: 'Go to My Tasks', group: 'Navigate', icon: CheckSquare, run: go('/my-tasks') },
      { id: 'nav-calendar', label: 'Go to Calendar', group: 'Navigate', icon: CalendarDays, run: go('/calendar') },
      { id: 'nav-workspaces', label: 'Go to Workspaces', group: 'Navigate', icon: Briefcase, run: go('/workspaces') },
      { id: 'nav-profile', label: 'Profile & settings', group: 'Navigate', icon: User, run: go('/profile') },
      ...(workspaceId
        ? [
            { id: 'nav-projects', label: 'Go to Projects', group: 'Navigate' as const, icon: FolderKanban, run: go(`/workspaces/${workspaceId}/projects`) },
            { id: 'nav-activity', label: 'Go to Activity', group: 'Navigate' as const, icon: History, run: go(`/workspaces/${workspaceId}/activity`) },
          ]
        : []),
      { id: 'act-theme', label: 'Toggle dark mode', group: 'Actions', icon: Moon, run: toggle },
      { id: 'act-logout', label: 'Sign out', group: 'Actions', icon: LogOut, run: logout },
    ];
    const projectCommands: Command[] = projects.map((p) => ({
      id: `p-${p.id}`,
      label: p.name,
      hint: 'Project',
      group: 'Projects',
      icon: FolderKanban,
      run: go(`/projects/${p.id}`),
    }));
    const taskCommands: Command[] = tasks.slice(0, 200).map((t) => ({
      id: `t-${t.id}`,
      label: t.title,
      hint: 'Task',
      group: 'Tasks',
      icon: CheckSquare,
      run: go(`/tasks/${t.id}`),
    }));
    return [...base, ...projectCommands, ...taskCommands];
  }, [navigate, workspaceId, projects, tasks, toggle, logout]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? commands.filter((c) => c.label.toLowerCase().includes(q)) : commands.filter((c) => c.group === 'Navigate' || c.group === 'Actions');
    return list.slice(0, 12);
  }, [commands, query]);

  const execute = (command: Command | undefined) => {
    if (!command) return;
    onClose();
    command.run();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((i) => Math.min(i + 1, filtered.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      execute(filtered[active]);
    } else if (event.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[15vh]">
      <div className="fixed inset-0 bg-slate-900/40 animate-fade-in" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={onKeyDown}
        className="relative w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-pop animate-slide-up"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-4">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="Search tasks, projects, or run a command…"
            aria-label="Search commands"
            className="w-full bg-transparent py-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <ul role="listbox" className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-slate-500">No results found.</li>
          )}
          {filtered.map((command, index) => {
            const Icon = command.icon;
            return (
              <li key={command.id} role="option" aria-selected={index === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => execute(command)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm cursor-pointer ${
                    index === active ? 'bg-blue-50 text-blue-700' : 'text-slate-700'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="flex-1 truncate">{command.label}</span>
                  <span className="text-[11px] text-slate-400">{command.hint ?? command.group}</span>
                  {index === active && <CornerDownLeft className="w-3.5 h-3.5" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
