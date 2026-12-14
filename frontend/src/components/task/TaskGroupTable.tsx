import {
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Flag,
  Gauge,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Text,
  Trash2,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '../../types/task';
import type { WorkspaceMember } from '../../types/workspace';
import { resolveMemberDisplay } from '../../utils/userDisplay';
import type { AuthUser } from '../../types/auth';
import { AvatarStack } from '../ui/Avatar';
import { formatDeadline, getTaskProgress } from '../../utils/taskDisplay';

const GROUP_BAR: Record<TaskStatus, string> = {
  todo: 'bg-emerald-500',
  in_progress: 'bg-amber-400',
  review: 'bg-violet-500',
  done: 'bg-red-500',
};

const PRIORITY_STYLE: Record<TaskPriority, { pill: string; dot: string }> = {
  low: { pill: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  medium: { pill: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  high: { pill: 'bg-red-50 text-red-600', dot: 'bg-red-500' },
  urgent: { pill: 'bg-red-100 text-red-700', dot: 'bg-red-600' },
};

const GRID = 'grid grid-cols-[40px_minmax(160px,1.2fr)_minmax(180px,2fr)_132px_108px_140px_112px_44px] items-center';
const GRID_PROJECT = 'grid grid-cols-[40px_minmax(160px,1.4fr)_minmax(120px,1fr)_132px_108px_140px_112px_44px] items-center';

interface TaskGroupTableProps {
  tasks: Task[];
  members: WorkspaceMember[];
  currentUser: AuthUser | null;
  /** When set, shows a Project column instead of Description. */
  projectNames?: Record<string, string>;
  /** Statuses to render (default: all, empty ones included when `showEmpty`). */
  statuses?: readonly TaskStatus[];
  showEmpty?: boolean;
  canToggle: (task: Task) => boolean;
  onToggle: (task: Task) => void;
  onAdd?: (status: TaskStatus) => void;
  onEdit?: (task: Task) => void;
  onDelete?: (task: Task) => void;
  empty?: ReactNode;
}

function RowMenu({ task, onEdit, onDelete }: { task: Task; onEdit?: (t: Task) => void; onDelete?: (t: Task) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={`Actions for ${task.title}`}
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      >
        <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-9 z-30 w-40 origin-top-right animate-pop rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
        >
          <Link
            to={`/tasks/${task.id}`}
            role="menuitem"
            className="flex h-8 items-center gap-2 rounded-md px-2 text-sm text-slate-700 hover:bg-slate-100"
          >
            <CheckSquare className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
            Open
          </Link>
          {onEdit && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onEdit(task);
              }}
              className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-sm text-slate-700 hover:bg-slate-100"
            >
              <Pencil className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
              Edit
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onDelete(task);
              }}
              className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-sm text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
              Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function TaskGroupTable({
  tasks,
  members,
  currentUser,
  projectNames,
  statuses = TASK_STATUSES,
  showEmpty = true,
  canToggle,
  onToggle,
  onAdd,
  onEdit,
  onDelete,
  empty,
}: TaskGroupTableProps) {
  const [collapsed, setCollapsed] = useState<Partial<Record<TaskStatus, boolean>>>({});
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const grid = projectNames ? GRID_PROJECT : GRID;

  const groups = useMemo(
    () => statuses.map((status) => ({ status, items: tasks.filter((t) => t.status === status) })),
    [tasks, statuses]
  );

  if (tasks.length === 0 && empty) return <>{empty}</>;

  return (
    <div className="min-w-[860px]">
      {groups
        .filter((g) => showEmpty || g.items.length > 0)
        .map(({ status, items }) => {
          const isCollapsed = collapsed[status];
          return (
            <section key={status} className="mb-4" aria-label={TASK_STATUS_LABELS[status]}>
              <div className="flex h-11 items-center justify-between rounded-xl bg-slate-50 px-3">
                <button
                  type="button"
                  onClick={() => setCollapsed((p) => ({ ...p, [status]: !p[status] }))}
                  aria-expanded={!isCollapsed}
                  className="flex items-center gap-2.5 text-sm font-semibold text-slate-900"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-4 w-4 text-slate-500" strokeWidth={2} />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-500" strokeWidth={2} />
                  )}
                  <span className={`h-5 w-[3px] rounded-full ${GROUP_BAR[status]}`} aria-hidden="true" />
                  {TASK_STATUS_LABELS[status]}
                  <span className="rounded bg-blue-100 px-1.5 text-xs font-semibold text-blue-700">
                    {items.length}
                  </span>
                </button>
                {onAdd && (
                  <button
                    type="button"
                    onClick={() => onAdd(status)}
                    aria-label={`Add task to ${TASK_STATUS_LABELS[status]}`}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                )}
              </div>

              {!isCollapsed && (
                <div role="table" aria-label={`${TASK_STATUS_LABELS[status]} tasks`}>
                  <div
                    role="row"
                    className={`${grid} h-11 border-b border-slate-200 text-sm text-slate-500`}
                  >
                    <span />
                    <span role="columnheader" className="flex items-center gap-2 px-3">
                      <Layers className="h-4 w-4" strokeWidth={1.75} /> Task Name
                    </span>
                    <span role="columnheader" className="flex items-center gap-2 px-3">
                      <Text className="h-4 w-4" strokeWidth={1.75} />
                      {projectNames ? 'Project' : 'Description'}
                    </span>
                    <span role="columnheader" className="flex items-center gap-2 px-3">
                      <Calendar className="h-4 w-4" strokeWidth={1.75} /> Deadline
                    </span>
                    <span role="columnheader" className="flex items-center gap-2 px-3">
                      <Users className="h-4 w-4" strokeWidth={1.75} /> People
                    </span>
                    <span role="columnheader" className="flex items-center gap-2 px-3">
                      <Gauge className="h-4 w-4" strokeWidth={1.75} /> Progress
                    </span>
                    <span role="columnheader" className="flex items-center gap-2 px-3">
                      <Flag className="h-4 w-4" strokeWidth={1.75} /> Priority
                    </span>
                    <span />
                  </div>

                  {items.length === 0 && (
                    <p className="px-12 py-4 text-sm text-slate-400">No tasks here yet.</p>
                  )}

                  {items.map((task) => {
                    const assignee = resolveMemberDisplay(members, task.assignedTo, currentUser);
                    const progress = getTaskProgress(task);
                    const overdue =
                      Boolean(task.dueDate) && task.status !== 'done' && task.dueDate!.slice(0, 10) < todayIso;
                    const priority = PRIORITY_STYLE[task.priority];
                    return (
                      <div
                        key={task.id}
                        role="row"
                        className={`${grid} min-h-[52px] border-b border-slate-100 text-sm text-slate-800 transition-colors hover:bg-slate-50/70`}
                      >
                        <span className="flex justify-center">
                          <input
                            type="checkbox"
                            checked={task.status === 'done'}
                            disabled={!canToggle(task)}
                            onChange={() => onToggle(task)}
                            aria-label={`Mark "${task.title}" as ${task.status === 'done' ? 'not done' : 'done'}`}
                            className="h-[18px] w-[18px] cursor-pointer rounded border-slate-300 accent-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
                          />
                        </span>
                        <span role="cell" className="min-w-0 px-3 py-2">
                          <Link
                            to={`/tasks/${task.id}`}
                            title={task.title}
                            className={`line-clamp-2 font-semibold hover:text-blue-700 ${
                              task.status === 'done' ? 'text-slate-400 line-through' : 'text-slate-900'
                            }`}
                          >
                            {task.title}
                          </Link>
                        </span>
                        <span role="cell" className="min-w-0 px-3 py-2 text-slate-600">
                          {projectNames ? (
                            <Link
                              to={`/projects/${task.project}`}
                              className="truncate hover:text-blue-700"
                            >
                              {projectNames[task.project] ?? 'Project'}
                            </Link>
                          ) : (
                            <span className="line-clamp-2" title={task.description || undefined}>
                              {task.description || '—'}
                            </span>
                          )}
                        </span>
                        <span
                          role="cell"
                          className={`px-3 font-medium ${overdue ? 'text-red-600' : 'text-slate-800'}`}
                          title={overdue ? 'Overdue' : undefined}
                        >
                          {formatDeadline(task.dueDate)}
                        </span>
                        <span role="cell" className="px-3">
                          <AvatarStack
                            people={assignee ? [{ id: assignee.id, name: assignee.name, email: assignee.email }] : []}
                          />
                        </span>
                        <span role="cell" className="flex items-center gap-2 px-3">
                          <span
                            role="progressbar"
                            aria-valuenow={progress}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label="Task progress"
                            className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"
                          >
                            <span
                              className="block h-full rounded-full bg-sky-400 transition-[width] duration-300"
                              style={{ width: `${progress}%` }}
                            />
                          </span>
                          <span className="w-9 text-right text-xs font-semibold text-slate-700">
                            {progress}%
                          </span>
                        </span>
                        <span role="cell" className="px-3">
                          <span
                            className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium ${priority.pill}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${priority.dot}`} aria-hidden="true" />
                            {TASK_PRIORITY_LABELS[task.priority]}
                          </span>
                        </span>
                        <span role="cell" className="flex justify-center">
                          <RowMenu task={task} onEdit={onEdit} onDelete={onDelete} />
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
    </div>
  );
}
