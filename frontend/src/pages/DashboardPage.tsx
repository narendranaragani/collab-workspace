import { Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { WorkspaceMark } from '../components/layout/WorkspaceSwitcher';
import { DashboardCreateTaskModal } from '../components/task/DashboardCreateTaskModal';
import { TaskGroupTable } from '../components/task/TaskGroupTable';
import { AvatarStack } from '../components/ui/Avatar';
import { TaskListSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/toastContext';
import { ViewTabs } from '../components/ui/ViewTabs';
import { useWorkspaceProjects } from '../hooks/useProjects';
import { useUpdateTask } from '../hooks/useTasks';
import { useWorkspaces } from '../hooks/useWorkspaces';
import { useWorkspaceTasks } from '../hooks/useWorkspaceTasks';
import { useAppSelector } from '../store/hooks';

type Scope = 'mine' | 'all';

function Stat({ label, value, tone = '' }: { label: string; value: number; tone?: string }) {
  return (
    <div className="flex items-baseline gap-2 pr-6">
      <span className={`text-2xl font-semibold tabular-nums text-slate-900 ${tone}`}>{value}</span>
      <span className="text-sm text-slate-500">{label}</span>
    </div>
  );
}

export function DashboardPage() {
  const currentUser = useAppSelector((state) => state.auth.user);
  const storedWorkspaceId = useAppSelector((state) => state.workspace.activeWorkspaceId);
  const { showToast } = useToast();

  const [scope, setScope] = useState<Scope>('mine');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [now] = useState(() => new Date());

  const workspacesQuery = useWorkspaces();
  const workspaces = workspacesQuery.data?.data.workspaces ?? [];
  const workspace = workspaces.find((w) => w.id === storedWorkspaceId) ?? workspaces[0] ?? null;
  const workspaceId = workspace?.id ?? '';
  const members = workspace?.members ?? [];
  const role = members.find((m) => m.user === currentUser?.id)?.role ?? 'member';
  const canManage = role === 'owner' || role === 'admin';

  const projectsQuery = useWorkspaceProjects(workspaceId, 'all');
  const projects = useMemo(() => projectsQuery.data?.data.projects ?? [], [projectsQuery.data]);
  const { tasks, isLoading: tasksLoading } = useWorkspaceTasks(projects);
  const updateTask = useUpdateTask();

  const projectNames = useMemo(
    () => Object.fromEntries(projects.map((p) => [p.id, p.name])),
    [projects]
  );

  const stats = useMemo(() => {
    const todayIso = now.toISOString().slice(0, 10);
    const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const mine = tasks.filter((t) => t.assignedTo === currentUser?.id);
    const open = mine.filter((t) => t.status !== 'done');
    return {
      open: open.length,
      dueToday: open.filter((t) => t.dueDate?.slice(0, 10) === todayIso).length,
      overdue: open.filter((t) => t.dueDate && t.dueDate.slice(0, 10) < todayIso).length,
      doneWeek: mine.filter((t) => t.status === 'done' && new Date(t.updatedAt).getTime() >= weekAgo).length,
      percent: tasks.length ? Math.round((tasks.filter((t) => t.status === 'done').length / tasks.length) * 100) : 0,
    };
  }, [tasks, currentUser?.id, now]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => (scope === 'all' ? true : t.assignedTo === currentUser?.id))
      .filter((t) => !q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q));
  }, [tasks, scope, search, currentUser?.id]);

  const isLoading = workspacesQuery.isLoading || projectsQuery.isLoading || tasksLoading;
  const participants = members.slice(0, 4).map((m) => ({ id: m.user, name: m.name, email: m.email }));

  const emptyState = !workspace ? (
    <div className="mx-auto max-w-sm py-16 text-center">
      <p className="text-base font-semibold text-slate-900">No workspace yet</p>
      <p className="mt-1 text-sm text-slate-500">Create or join a workspace to get started.</p>
      <Link to="/workspaces" className="mt-4 inline-flex h-10 items-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">
        Go to workspaces
      </Link>
    </div>
  ) : projects.length === 0 ? (
    <div className="mx-auto max-w-sm py-16 text-center">
      <p className="text-base font-semibold text-slate-900">No projects yet</p>
      <p className="mt-1 text-sm text-slate-500">Create a project to start tracking work.</p>
      <Link to={`/workspaces/${workspaceId}/projects`} className="mt-4 inline-flex h-10 items-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">
        Create project
      </Link>
    </div>
  ) : null;

  return (
    <AppLayout
      title="Dashboard"
      activeWorkspaceId={workspaceId}
      headerContent={
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <span className="shrink-0">
            <WorkspaceMark id={workspaceId} name={workspace?.name ?? 'W'} />
          </span>
          <div className="min-w-0 max-w-xl flex-1">
            <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
              {workspace ? `${workspace.name} Dashboard` : 'Dashboard'}
            </h1>
            <div className="mt-1.5 flex items-center gap-3">
              <div
                role="progressbar"
                aria-valuenow={stats.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Workspace progress"
                className="h-2 w-full max-w-sm overflow-hidden rounded-full bg-slate-100"
              >
                <div className="h-full rounded-full bg-sky-400 transition-[width] duration-300" style={{ width: `${stats.percent}%` }} />
              </div>
              <span className="shrink-0 text-sm text-slate-500">{stats.percent}% Completed</span>
            </div>
          </div>
        </div>
      }
      actions={
        workspace && (
          <div className="flex items-center gap-3">
            <span className="hidden sm:block">
              <AvatarStack people={participants} max={4} size="md" />
            </span>
            {canManage && (
              <Link
                to={`/workspaces/${workspaceId}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 hover:bg-slate-50"
              >
                <Plus className="h-4 w-4" strokeWidth={2} />
                Add Member
              </Link>
            )}
          </div>
        )
      }
    >
      {!isLoading && emptyState}

      {isLoading && <TaskListSkeleton rows={6} />}

      {!isLoading && !emptyState && (
        <>
          <div className="sticky top-0 z-10 bg-canvas pb-3">
            <div className="mb-3 flex flex-wrap items-baseline gap-y-1 border-b border-slate-200 pb-3">
              <Stat label="Open" value={stats.open} />
              <Stat label="Due today" value={stats.dueToday} />
              <Stat label="Overdue" value={stats.overdue} tone={stats.overdue > 0 ? 'text-red-600' : ''} />
              <Stat label="Done this week" value={stats.doneWeek} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ViewTabs<Scope>
                label="Task scope"
                value={scope}
                onChange={setScope}
                tabs={[
                  { key: 'mine', label: 'Assigned to me' },
                  ...(canManage ? [{ key: 'all' as const, label: 'All tasks' }] : []),
                ]}
              />
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search tasks"
                    aria-label="Search tasks"
                    className="h-9 w-48 rounded-lg border border-slate-200 bg-white pl-8 pr-2 text-sm placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                  />
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-sm font-medium text-white hover:bg-slate-700"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2} />
                    Add Task
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <TaskGroupTable
              tasks={visible}
              members={members}
              currentUser={currentUser}
              projectNames={projectNames}
              showEmpty={false}
              canToggle={() => canManage}
              onToggle={(task) =>
                updateTask.mutate(
                  { taskId: task.id, payload: { status: task.status === 'done' ? 'todo' : 'done' } },
                  { onError: (err) => showToast({ variant: 'error', message: err.message }) }
                )
              }
              empty={
                <p className="py-16 text-center text-sm text-slate-500">
                  {search ? 'No tasks match your search.' : scope === 'mine' ? 'Nothing assigned to you. Enjoy the quiet.' : 'No tasks yet.'}
                </p>
              }
            />
          </div>
        </>
      )}

      {createOpen && projects.length > 0 && (
        <DashboardCreateTaskModal
          open
          projects={projects}
          members={members}
          defaultAssigneeId={currentUser?.id ?? ''}
          onClose={() => setCreateOpen(false)}
          onCreated={(title) => showToast({ variant: 'success', message: `Created "${title}".` })}
        />
      )}
    </AppLayout>
  );
}
