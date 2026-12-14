import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  GripVertical,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { type DragEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  useCreateTask,
  useMoveTaskStatus,
  useProjectBoard,
  useUpdateTask,
} from '../../hooks/useTasks';
import { useAppSelector } from '../../store/hooks';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type BoardFilters,
  type CreateTaskPayload,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '../../types/task';
import type { WorkspaceMember } from '../../types/workspace';
import { resolveMemberDisplay } from '../../utils/userDisplay';
import { Avatar } from '../ui/Avatar';
import { TaskCardMeta } from './TaskCardMeta';
import { TaskPriorityBadge, TaskStatusBadge, TaskStatusIcon } from '../ui/TaskBadges';
import { TaskFormModal } from './TaskFormModal';

interface ProjectKanbanBoardProps {
  projectId: string;
  members: WorkspaceMember[];
}

interface DragState {
  taskId: string;
  sourceStatus: TaskStatus;
}

interface DropTargetState {
  status: TaskStatus;
  index: number;
}

const COLUMN_ACCENTS: Record<TaskStatus, string> = {
  todo: 'border-t-slate-400',
  in_progress: 'border-t-blue-600',
  review: 'border-t-violet-500',
  done: 'border-t-emerald-500',
};

export function ProjectKanbanBoard({ projectId, members }: ProjectKanbanBoardProps) {
  const currentUser = useAppSelector((state) => state.auth.user);
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));

  const currentMemberRole =
    members.find((m) => m.user === currentUser?.id)?.role ?? 'member';
  const canManageTasks = currentMemberRole === 'owner' || currentMemberRole === 'admin';

  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filters: BoardFilters = useMemo(
    () => ({
      priority: priorityFilter,
      assignedTo: assigneeFilter,
    }),
    [priorityFilter, assigneeFilter]
  );

  const boardQuery = useProjectBoard(projectId, filters);
  const moveMutation = useMoveTaskStatus(projectId);
  const createMutation = useCreateTask(projectId);
  const updateMutation = useUpdateTask(projectId);

  const [dragState, setDragState] = useState<DragState | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTargetState | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [modalState, setModalState] = useState<
    | { open: false }
    | { open: true; mode: 'create'; defaultStatus: TaskStatus }
    | { open: true; mode: 'edit'; task: Task }
  >({ open: false });

  const rawColumns = boardQuery.data?.data.columns;

  const filteredColumns = useMemo(() => {
    const empty: Record<TaskStatus, Task[]> = {
      todo: [],
      in_progress: [],
      review: [],
      done: [],
    };
    if (!rawColumns) return empty;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return rawColumns;

    for (const status of TASK_STATUSES) {
      empty[status] = rawColumns[status].filter(
        (task) =>
          task.title.toLowerCase().includes(q) || task.description.toLowerCase().includes(q)
      );
    }
    return empty;
  }, [rawColumns, searchQuery]);

  const clearDrag = () => {
    setDragState(null);
    setDropTarget(null);
  };

  const handleDragStart = (event: DragEvent<HTMLDivElement>, task: Task) => {
    const canDragTask =
      canManageTasks || (task.assignedTo === currentUser?.id && task.status !== 'done');
    if (!canDragTask) {
      event.preventDefault();
      return;
    }

    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', task.id);
    setDragState({ taskId: task.id, sourceStatus: task.status });
    setToast(null);
  };

  const isTargetStatusAllowedForDrag = (targetStatus: TaskStatus): boolean => {
    if (canManageTasks) return true;
    return targetStatus !== 'done';
  };

  const handleCardDragOver = (
    event: DragEvent<HTMLDivElement>,
    columnStatus: TaskStatus,
    cardIndex: number
  ) => {
    if (!dragState || !isTargetStatusAllowedForDrag(columnStatus)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';

    const rect = event.currentTarget.getBoundingClientRect();
    const isTopHalf = event.clientY < rect.top + rect.height / 2;
    const nextIndex = isTopHalf ? cardIndex : cardIndex + 1;

    setDropTarget((prev) => {
      if (prev && prev.status === columnStatus && prev.index === nextIndex) {
        return prev;
      }
      return { status: columnStatus, index: nextIndex };
    });
  };

  const handleColumnDragOver = (
    event: DragEvent<HTMLDivElement>,
    columnStatus: TaskStatus,
    columnLength: number
  ) => {
    if (!dragState || !isTargetStatusAllowedForDrag(columnStatus)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';

    setDropTarget((prev) => {
      if (prev && prev.status === columnStatus && prev.index === columnLength) {
        return prev;
      }
      return { status: columnStatus, index: columnLength };
    });
  };

  const handleDrop = (
    event: DragEvent<HTMLDivElement>,
    targetStatus: TaskStatus,
    fallbackIndex: number
  ) => {
    event.preventDefault();
    event.stopPropagation();

    if (!dragState || !rawColumns) {
      clearDrag();
      return;
    }

    if (!TASK_STATUSES.includes(targetStatus)) {
      clearDrag();
      return;
    }

    if (!isTargetStatusAllowedForDrag(targetStatus)) {
      clearDrag();
      setToast({
        type: 'error',
        message: 'Only workspace owners or admins can move tasks to Done. Submit to Review instead.',
      });
      return;
    }

    const sourceList = rawColumns[dragState.sourceStatus] ?? [];
    const sourceIndex = sourceList.findIndex((t) => t.id === dragState.taskId);
    if (sourceIndex === -1) {
      clearDrag();
      return;
    }

    const rawIndex =
      dropTarget && dropTarget.status === targetStatus ? dropTarget.index : fallbackIndex;

    const finalPosition =
      dragState.sourceStatus === targetStatus && sourceIndex < rawIndex
        ? Math.max(0, rawIndex - 1)
        : rawIndex;

    const taskId = dragState.taskId;
    const sourceStatus = dragState.sourceStatus;
    clearDrag();

    if (sourceStatus === targetStatus && finalPosition === sourceIndex) {
      return;
    }

    moveMutation.mutate(
      {
        taskId,
        payload: {
          status: targetStatus,
          position: finalPosition,
        },
      },
      {
        onError: (err) => {
          setToast({
            type: 'error',
            message: `${err.message}. Board state has been restored.`,
          });
        },
      }
    );
  };

  const handleModalSubmit = (payload: CreateTaskPayload) => {
    if (!modalState.open) return;
    setToast(null);

    if (modalState.mode === 'create') {
      createMutation.mutate(payload, {
        onSuccess: (res) => {
          setModalState({ open: false });
          setToast({ type: 'success', message: `Task "${res.data.task.title}" created.` });
        },
      });
    } else {
      updateMutation.mutate(
        { taskId: modalState.task.id, payload },
        {
          onSuccess: (res) => {
            setModalState({ open: false });
            setToast({ type: 'success', message: `Task "${res.data.task.title}" updated.` });
          },
        }
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="pb-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Filter board tasks"
              placeholder="Filter board cards..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-slate-50 focus:bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
            />
          </div>

          <select
            aria-label="Board priority filter"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
          >
            <option value="all">All priorities</option>
            {TASK_PRIORITIES.map((item) => (
              <option key={item} value={item}>
                {TASK_PRIORITY_LABELS[item]}
              </option>
            ))}
          </select>

          <select
            aria-label="Board assignee filter"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
          >
            <option value="all">All assignees</option>
            {members.map((member) => (
              <option key={member.user} value={member.user}>
                {member.name ?? member.email ?? member.user}
              </option>
            ))}
          </select>
        </div>

        {canManageTasks && (
          <button
            type="button"
            onClick={() => {
              createMutation.reset();
              setModalState({ open: true, mode: 'create', defaultStatus: 'todo' });
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Quick Create Task
          </button>
        )}
      </div>

      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-sm ${
            toast.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {boardQuery.isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {TASK_STATUSES.map((col) => (
            <div
              key={col}
              className="bg-slate-100/80 border border-slate-200 rounded-xl p-3.5 h-64 animate-pulse"
            />
          ))}
        </div>
      )}

      {boardQuery.isError && (
        <div className="bg-white border border-red-200 rounded-xl p-5 flex items-center justify-between gap-3 text-sm text-red-700">
          <span>{boardQuery.error.message}</span>
          <button
            type="button"
            onClick={() => void boardQuery.refetch()}
            className="text-xs font-medium underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {!boardQuery.isLoading && !boardQuery.isError && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {TASK_STATUSES.map((columnStatus) => {
            const tasks = filteredColumns[columnStatus];
            const isColumnActive = dropTarget?.status === columnStatus;

            return (
              <div
                key={columnStatus}
                onDragOver={(e) => handleColumnDragOver(e, columnStatus, tasks.length)}
                onDrop={(e) => handleDrop(e, columnStatus, tasks.length)}
                className={`rounded-lg border border-t-2 ${COLUMN_ACCENTS[columnStatus]} transition-colors p-3 flex flex-col gap-2.5 min-h-60 ${
                  isColumnActive
                    ? 'bg-blue-50/40 border-blue-300 ring-1 ring-blue-200'
                    : 'bg-[#EBECF0]/70 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between px-1 pb-1">
                  <div className="flex items-center gap-2">
                    <TaskStatusIcon status={columnStatus} />
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                      {TASK_STATUS_LABELS[columnStatus]}
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-white border border-slate-200 text-slate-600">
                    {tasks.length}
                  </span>
                </div>

                {tasks.length === 0 ? (
                  <div className="flex-1 rounded-lg border border-dashed border-slate-300/80 bg-white/40 p-6 flex flex-col items-center justify-center text-center">
                    <p className="text-xs font-medium text-slate-500">
                      No tasks in {TASK_STATUS_LABELS[columnStatus]}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {dragState ? 'Drop card here' : 'Drag a task or add one below'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {tasks.map((task, idx) => {
                      const assignee = resolveMemberDisplay(members, task.assignedTo, currentUser);
                      const isDragging = dragState?.taskId === task.id;
                      const isDraggable =
                        canManageTasks ||
                        (task.assignedTo === currentUser?.id && task.status !== 'done');
                      const showInsertBefore =
                        dropTarget?.status === columnStatus && dropTarget.index === idx;
                      const showInsertAfter =
                        dropTarget?.status === columnStatus &&
                        idx === tasks.length - 1 &&
                        dropTarget.index === tasks.length;
                      const isOverdue =
                        Boolean(task.dueDate) &&
                        task.status !== 'done' &&
                        task.dueDate!.slice(0, 10) < todayIso;

                      return (
                        <div key={task.id} className="space-y-2">
                          {showInsertBefore && (
                            <div className="h-0.5 bg-blue-600 rounded-full mx-1" />
                          )}

                          <div
                            draggable={isDraggable}
                            onDragStart={(e) => handleDragStart(e, task)}
                            onDragOver={(e) => handleCardDragOver(e, columnStatus, idx)}
                            onDrop={(e) => handleDrop(e, columnStatus, idx)}
                            onDragEnd={clearDrag}
                            className={`group rounded-md border bg-white p-3.5 shadow-2xs transition-all ${
                              isDraggable
                                ? 'cursor-grab active:cursor-grabbing'
                                : 'cursor-default'
                            } ${
                              isDragging
                                ? 'opacity-45 border-blue-300 ring-2 ring-blue-100 scale-[0.99]'
                                : 'border-slate-200 hover:border-blue-300 hover:shadow-xs'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                to={`/tasks/${task.id}`}
                                className="text-sm font-medium text-slate-900 hover:text-blue-700 leading-snug line-clamp-2 break-words min-w-0 flex-1"
                              >
                                {task.title}
                              </Link>
                              <div className="flex items-center gap-0.5 shrink-0">
                                {canManageTasks && (
                                  <button
                                    type="button"
                                    aria-label={`Edit ${task.title}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      updateMutation.reset();
                                      setModalState({ open: true, mode: 'edit', task });
                                    }}
                                    className="p-1.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {isDraggable && (
                                  <GripVertical className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-400 mt-0.5" />
                                )}
                              </div>
                            </div>

                            <TaskCardMeta task={task} />

                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              <TaskPriorityBadge priority={task.priority} />
                              <TaskStatusBadge status={task.status} />
                              {task.blockerNote && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-50 text-red-700 border border-red-200">
                                  <AlertTriangle className="w-3 h-3" />
                                  Blocker
                                </span>
                              )}
                              {task.comments && task.comments.length > 0 && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium text-slate-500 bg-slate-100">
                                  <MessageSquare className="w-3 h-3" />
                                  {task.comments.length}
                                </span>
                              )}
                            </div>

                            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                              {task.dueDate ? (
                                <span
                                  className={`inline-flex items-center gap-1 ${
                                    isOverdue ? 'text-red-600 font-medium' : 'text-slate-500'
                                  }`}
                                >
                                  <Calendar className="w-3 h-3" />
                                  {new Date(task.dueDate).toLocaleDateString()}
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400">No due date</span>
                              )}

                              {assignee ? (
                                <div className="inline-flex items-center gap-1.5 min-w-0">
                                  <Avatar name={assignee.name} email={assignee.email} size="xs" />
                                  <span className="text-[11px] text-slate-600 truncate max-w-20">
                                    {assignee.name}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">Unassigned</span>
                              )}
                            </div>
                          </div>

                          {showInsertAfter && (
                            <div className="h-0.5 bg-blue-600 rounded-full mx-1" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {canManageTasks ? (
                  <button
                    type="button"
                    onClick={() => {
                      createMutation.reset();
                      setModalState({
                        open: true,
                        mode: 'create',
                        defaultStatus: columnStatus,
                      });
                    }}
                    className="mt-auto w-full py-1.5 px-2 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-white/80 transition-colors inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add task
                  </button>
                ) : (
                  dragState &&
                  columnStatus === 'done' && (
                    <p className="mt-auto text-center text-[11px] text-slate-400 py-1">
                      Owner/Admin sign-off required
                    </p>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      {modalState.open && (
        <TaskFormModal
          key={
            modalState.mode === 'edit'
              ? modalState.task.id
              : `create-${modalState.defaultStatus}`
          }
          open={modalState.open}
          mode={modalState.mode}
          initialTask={modalState.mode === 'edit' ? modalState.task : null}
          defaultStatus={modalState.mode === 'create' ? modalState.defaultStatus : 'todo'}
          members={members}
          isSubmitting={
            modalState.mode === 'create' ? createMutation.isPending : updateMutation.isPending
          }
          serverError={modalState.mode === 'create' ? createMutation.error : updateMutation.error}
          onClose={() => setModalState({ open: false })}
          onSubmit={handleModalSubmit}
        />
      )}
    </div>
  );
}
