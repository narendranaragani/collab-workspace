import { Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { TaskGroupTable } from '../components/task/TaskGroupTable';
import { TaskListSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/toastContext';
import { useWorkspaceProjects } from '../hooks/useProjects';
import { useUpdateTask } from '../hooks/useTasks';
import { useWorkspaces } from '../hooks/useWorkspaces';
import { useWorkspaceTasks } from '../hooks/useWorkspaceTasks';
import { useAppSelector } from '../store/hooks';
import { TASK_STATUS_LABELS } from '../types/task';
import { downloadCsv, toCsv } from '../utils/csv';

export function MyTasksPage() {
  const currentUser = useAppSelector((state) => state.auth.user);
  const storedWorkspaceId = useAppSelector((state) => state.workspace.activeWorkspaceId);
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));

  const workspacesQuery = useWorkspaces();
  const workspaces = workspacesQuery.data?.data.workspaces ?? [];
  const workspace = workspaces.find((w) => w.id === storedWorkspaceId) ?? workspaces[0] ?? null;
  const members = workspace?.members ?? [];
  const role = members.find((m) => m.user === currentUser?.id)?.role ?? 'member';
  const canManage = role === 'owner' || role === 'admin';

  const projectsQuery = useWorkspaceProjects(workspace?.id ?? '', 'all');
  const projects = useMemo(() => projectsQuery.data?.data.projects ?? [], [projectsQuery.data]);
  const projectNames = useMemo(() => Object.fromEntries(projects.map((p) => [p.id, p.name])), [projects]);
  const { tasks, isLoading: tasksLoading } = useWorkspaceTasks(projects);
  const updateTask = useUpdateTask();

  const myTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => t.assignedTo === currentUser?.id)
      .filter((t) => !q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q));
  }, [tasks, currentUser?.id, search]);

  const exportCsv = () =>
    downloadCsv(
      `my-tasks-${todayIso}.csv`,
      toCsv(
        ['Title', 'Project', 'Status', 'Priority', 'Due date', 'Labels'],
        myTasks.map((t) => [
          t.title,
          projectNames[t.project] ?? '',
          TASK_STATUS_LABELS[t.status],
          t.priority,
          t.dueDate ? t.dueDate.slice(0, 10) : '',
          (t.labels ?? []).join('; '),
        ])
      )
    );

  const isLoading = workspacesQuery.isLoading || projectsQuery.isLoading || tasksLoading;

  return (
    <AppLayout
      title="My Tasks"
      subtitle={workspace ? `Assigned to you in ${workspace.name}` : undefined}
      activeWorkspaceId={workspace?.id}
      actions={
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks"
              aria-label="Search my tasks"
              className="h-9 w-44 rounded-lg border border-slate-200 bg-white pl-8 pr-2 text-sm placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
          </div>
          <button
            type="button"
            onClick={exportCsv}
            disabled={myTasks.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" strokeWidth={1.75} />
            Export CSV
          </button>
        </div>
      }
    >
      {isLoading ? (
        <TaskListSkeleton rows={6} />
      ) : !workspace ? (
        <div className="mx-auto max-w-sm py-16 text-center">
          <p className="text-base font-semibold text-slate-900">No workspace selected</p>
          <Link to="/workspaces" className="mt-4 inline-flex h-10 items-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">
            Go to workspaces
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <TaskGroupTable
            tasks={myTasks}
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
                {search ? 'No tasks match your search.' : 'No tasks assigned to you.'}
              </p>
            }
          />
        </div>
      )}
    </AppLayout>
  );
}
