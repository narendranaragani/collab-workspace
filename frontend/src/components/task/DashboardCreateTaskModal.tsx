import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import type { ApiError } from '../../api/client';
import { createTask } from '../../api/taskApi';
import { taskKeys } from '../../hooks/useTasks';
import type { Project } from '../../types/project';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type CreateTaskPayload,
  type TaskDetailResponse,
  type TaskPriority,
  type TaskStatus,
} from '../../types/task';
import type { WorkspaceMember } from '../../types/workspace';

interface DashboardCreateTaskModalProps {
  open: boolean;
  projects: Project[];
  members: WorkspaceMember[];
  defaultAssigneeId?: string;
  onClose: () => void;
  onCreated?: (taskTitle: string) => void;
}

export function DashboardCreateTaskModal({
  open,
  projects,
  members,
  defaultAssigneeId = '',
  onClose,
  onCreated,
}: DashboardCreateTaskModalProps) {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState(() => projects[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [assignedTo, setAssignedTo] = useState(defaultAssigneeId);
  const [dueDate, setDueDate] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const mutation = useMutation<
    TaskDetailResponse,
    ApiError,
    { targetProjectId: string; payload: CreateTaskPayload }
  >({
    mutationFn: ({ targetProjectId, payload }) => createTask(targetProjectId, payload),
    onSuccess: (res, { targetProjectId }) => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.projectAll(targetProjectId) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.boardAll(targetProjectId) });
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[2] === 'activities' });
      onCreated?.(res.data.task.title);
      onClose();
    },
  });

  useEffect(() => {
    if (!open || mutation.isPending) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, mutation.isPending, onClose]);

  if (!open) {
    return null;
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;

    if (!projectId) {
      setValidationError('Please select a project');
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setValidationError('Task title is required');
      return;
    }
    if (trimmedTitle.length < 2) {
      setValidationError('Task title must be at least 2 characters');
      return;
    }

    setValidationError(null);

    mutation.mutate({
      targetProjectId: projectId,
      payload: {
        title: trimmedTitle,
        description: description.trim(),
        status,
        priority,
        assignedTo: assignedTo || null,
        dueDate: dueDate || null,
      },
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Create Task</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose a project and assign the task to a team member.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          {(validationError || mutation.isError) && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 text-red-600 shrink-0" />
              <span>
                {validationError ??
                  mutation.error?.errors?.title?.[0] ??
                  mutation.error?.message ??
                  'Failed to create task'}
              </span>
            </div>
          )}

          <div>
            <label
              htmlFor="dash-task-project"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Project
            </label>
            <select
              id="dash-task-project"
              value={projectId}
              disabled={mutation.isPending}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600 cursor-pointer"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="dash-task-title"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Title
            </label>
            <input
              id="dash-task-title"
              type="text"
              placeholder="e.g. Finalize sprint backlog"
              value={title}
              disabled={mutation.isPending}
              onChange={(e) => {
                setTitle(e.target.value);
                if (validationError) setValidationError(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600"
            />
          </div>

          <div>
            <label
              htmlFor="dash-task-description"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Description <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <textarea
              id="dash-task-description"
              rows={2}
              placeholder="Task notes or acceptance criteria..."
              value={description}
              disabled={mutation.isPending}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="dash-task-status"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Status
              </label>
              <select
                id="dash-task-status"
                value={status}
                disabled={mutation.isPending}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600 cursor-pointer"
              >
                {TASK_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {TASK_STATUS_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="dash-task-priority"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Priority
              </label>
              <select
                id="dash-task-priority"
                value={priority}
                disabled={mutation.isPending}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600 cursor-pointer"
              >
                {TASK_PRIORITIES.map((item) => (
                  <option key={item} value={item}>
                    {TASK_PRIORITY_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="dash-task-assignee"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Assignee
              </label>
              <select
                id="dash-task-assignee"
                value={assignedTo}
                disabled={mutation.isPending}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600 cursor-pointer"
              >
                <option value="">Unassigned</option>
                {members.map((member) => (
                  <option key={member.user} value={member.user}>
                    {member.name ? `${member.name} (${member.role})` : member.user}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="dash-task-due"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Due Date
              </label>
              <input
                id="dash-task-due"
                type="date"
                value={dueDate}
                disabled={mutation.isPending}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={mutation.isPending}
              className="px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-60 cursor-pointer"
            >
              {mutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {mutation.isPending ? 'Creating...' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
