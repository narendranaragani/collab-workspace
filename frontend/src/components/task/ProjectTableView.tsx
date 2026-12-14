import { ArrowUpDown, Plus, Search } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { useCreateTask, useDeleteTask, useProjectTasks, useUpdateTask } from '../../hooks/useTasks';
import { useAppSelector } from '../../store/hooks';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  type CreateTaskPayload,
  type Task,
  type TaskFilters,
  type TaskPriority,
  type TaskStatus,
} from '../../types/task';
import type { WorkspaceMember } from '../../types/workspace';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/toastContext';
import { TaskListSkeleton } from '../ui/Skeleton';
import { TaskFormModal } from './TaskFormModal';
import { TaskGroupTable } from './TaskGroupTable';

interface ProjectTableViewProps {
  projectId: string;
  members: WorkspaceMember[];
  /** View switcher rendered at the left of the toolbar. */
  tabs: ReactNode;
}

const SELECT =
  'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 hover:bg-slate-50 focus:outline-none focus:border-blue-600';

export function ProjectTableView({ projectId, members, tabs }: ProjectTableViewProps) {
  const currentUser = useAppSelector((state) => state.auth.user);
  const { showToast } = useToast();

  const role = members.find((m) => m.user === currentUser?.id)?.role ?? 'member';
  const canManage = role === 'owner' || role === 'admin';

  const [priority, setPriority] = useState<TaskPriority | 'all'>('all');
  const [label, setLabel] = useState('all');
  const [sortBy, setSortBy] = useState<'position' | 'dueDate' | 'createdAt'>('position');
  const [search, setSearch] = useState('');

  const filters: TaskFilters = useMemo(
    () => ({ priority, sortBy, order: sortBy === 'createdAt' ? 'desc' : 'asc' }),
    [priority, sortBy]
  );
  const tasksQuery = useProjectTasks(projectId, filters);
  const createMutation = useCreateTask(projectId);
  const updateMutation = useUpdateTask(projectId);
  const deleteMutation = useDeleteTask(projectId);

  const [modal, setModal] = useState<
    { open: false } | { open: true; mode: 'create'; status: TaskStatus } | { open: true; mode: 'edit'; task: Task }
  >({ open: false });
  const [toDelete, setToDelete] = useState<Task | null>(null);

  const allTasks = useMemo(() => tasksQuery.data?.data.tasks ?? [], [tasksQuery.data]);
  const labels = useMemo(
    () => Array.from(new Set(allTasks.flatMap((t) => t.labels ?? []))).sort(),
    [allTasks]
  );
  const tasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTasks.filter(
      (t) =>
        (label === 'all' || (t.labels ?? []).includes(label)) &&
        (!q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q))
    );
  }, [allTasks, label, search]);

  const submit = (payload: CreateTaskPayload) => {
    if (!modal.open) return;
    if (modal.mode === 'create') {
      createMutation.mutate(payload, {
        onSuccess: (res) => {
          setModal({ open: false });
          showToast({ variant: 'success', message: `Created "${res.data.task.title}".` });
        },
      });
    } else {
      updateMutation.mutate(
        { taskId: modal.task.id, payload },
        {
          onSuccess: (res) => {
            setModal({ open: false });
            showToast({ variant: 'success', message: `Saved "${res.data.task.title}".` });
          },
        }
      );
    }
  };

  const toggle = (task: Task) =>
    updateMutation.mutate(
      { taskId: task.id, payload: { status: task.status === 'done' ? 'todo' : 'done' } },
      { onError: (err) => showToast({ variant: 'error', message: err.message }) }
    );

  const confirmDelete = () => {
    if (!toDelete) return;
    const target = toDelete;
    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        setToDelete(null);
        showToast({ variant: 'success', message: `Deleted "${target.title}".` });
      },
      onError: (err) => {
        setToDelete(null);
        showToast({ variant: 'error', message: err.message });
      },
    });
  };

  return (
    <>
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 bg-canvas pb-3">
        {tabs}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.75} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks"
              aria-label="Search tasks"
              className="h-9 w-44 rounded-lg border border-slate-200 bg-white pl-8 pr-2 text-sm placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
          </div>
          <label className="flex items-center gap-1.5 text-sm text-slate-500">
            <ArrowUpDown className="h-4 w-4" strokeWidth={1.75} />
            <span className="sr-only">Sort</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className={SELECT}>
              <option value="position">Manual</option>
              <option value="dueDate">Deadline</option>
              <option value="createdAt">Newest</option>
            </select>
          </label>
          <select
            aria-label="Filter by label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className={SELECT}
            disabled={labels.length === 0}
          >
            <option value="all">{labels.length === 0 ? 'No labels' : 'All labels'}</option>
            {labels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority | 'all')}
            className={SELECT}
          >
            <option value="all">All priorities</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {TASK_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
          {canManage && (
            <button
              type="button"
              onClick={() => setModal({ open: true, mode: 'create', status: 'todo' })}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-sm font-medium text-white transition-colors hover:bg-slate-700"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
              Add Task
            </button>
          )}
        </div>
      </div>

      {tasksQuery.isLoading ? (
        <TaskListSkeleton rows={6} />
      ) : tasksQuery.isError ? (
        <div role="alert" className="py-10 text-center text-sm text-slate-600">
          {tasksQuery.error.message}{' '}
          <button type="button" onClick={() => void tasksQuery.refetch()} className="font-medium text-blue-700 hover:underline">
            Retry
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <TaskGroupTable
            tasks={tasks}
            members={members}
            currentUser={currentUser}
            canToggle={() => canManage}
            onToggle={toggle}
            onAdd={canManage ? (status) => setModal({ open: true, mode: 'create', status }) : undefined}
            onEdit={canManage ? (task) => setModal({ open: true, mode: 'edit', task }) : undefined}
            onDelete={canManage ? setToDelete : undefined}
          />
          {allTasks.length > 0 && tasks.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-500">No tasks match your filters.</p>
          )}
        </div>
      )}

      {modal.open && (
        <TaskFormModal
          open
          mode={modal.mode}
          initialTask={modal.mode === 'edit' ? modal.task : null}
          defaultStatus={modal.mode === 'create' ? modal.status : undefined}
          members={members}
          isSubmitting={createMutation.isPending || updateMutation.isPending}
          serverError={(modal.mode === 'create' ? createMutation.error : updateMutation.error) ?? null}
          onClose={() => setModal({ open: false })}
          onSubmit={submit}
        />
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete task?"
        description={`"${toDelete?.title ?? ''}" will be permanently deleted.`}
        confirmLabel="Delete task"
        isConfirming={deleteMutation.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
