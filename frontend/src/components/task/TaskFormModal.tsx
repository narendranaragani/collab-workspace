import { AlertCircle, Loader2, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import type { ApiError } from '../../api/client';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type CreateTaskPayload,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '../../types/task';
import type { WorkspaceMember } from '../../types/workspace';

interface TaskFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialTask?: Task | null;
  defaultStatus?: TaskStatus;
  members: WorkspaceMember[];
  isSubmitting: boolean;
  serverError: ApiError | null;
  onClose: () => void;
  onSubmit: (payload: CreateTaskPayload) => void;
}

export function TaskFormModal({
  open,
  mode,
  initialTask,
  defaultStatus = 'todo',
  members,
  isSubmitting,
  serverError,
  onClose,
  onSubmit,
}: TaskFormModalProps) {
  const [title, setTitle] = useState(() => initialTask?.title ?? '');
  const [description, setDescription] = useState(() => initialTask?.description ?? '');
  const [status, setStatus] = useState<TaskStatus>(() => initialTask?.status ?? defaultStatus);
  const [priority, setPriority] = useState<TaskPriority>(() => initialTask?.priority ?? 'medium');
  const [assignedTo, setAssignedTo] = useState<string>(() => initialTask?.assignedTo ?? '');
  const [dueDate, setDueDate] = useState<string>(() =>
    initialTask?.dueDate ? initialTask.dueDate.slice(0, 10) : ''
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || isSubmitting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) {
    return null;
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting) {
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

    onSubmit({
      title: trimmedTitle,
      description: description.trim(),
      status,
      priority,
      assignedTo: assignedTo || null,
      dueDate: dueDate || null,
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
            <h2 className="text-base font-semibold text-slate-900">
              {mode === 'create' ? 'Create Task' : 'Edit Task'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'create'
                ? 'Add a task and assign it to a workspace member.'
                : 'Update task details, status, priority, or assignee.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          {(validationError || serverError) && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 text-red-600 shrink-0" />
              <span>
                {validationError ??
                  serverError?.errors?.title?.[0] ??
                  serverError?.message ??
                  'Failed to save task'}
              </span>
            </div>
          )}

          <div>
            <label
              htmlFor="modal-task-title"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Title
            </label>
            <input
              id="modal-task-title"
              type="text"
              placeholder="e.g. Implement OAuth callback handler"
              value={title}
              disabled={isSubmitting}
              onChange={(e) => {
                setTitle(e.target.value);
                if (validationError) setValidationError(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label
              htmlFor="modal-task-description"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Description <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <textarea
              id="modal-task-description"
              rows={3}
              placeholder="Add acceptance criteria, links, or notes..."
              value={description}
              disabled={isSubmitting}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600 disabled:bg-slate-50"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="modal-task-status"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Status
              </label>
              <select
                id="modal-task-status"
                value={status}
                disabled={isSubmitting}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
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
                htmlFor="modal-task-priority"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Priority
              </label>
              <select
                id="modal-task-priority"
                value={priority}
                disabled={isSubmitting}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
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
                htmlFor="modal-task-assignee"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Assignee
              </label>
              <select
                id="modal-task-assignee"
                value={assignedTo}
                disabled={isSubmitting}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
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
                htmlFor="modal-task-due"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Due Date <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="modal-task-due"
                type="date"
                value={dueDate}
                disabled={isSubmitting}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'create'
                ? isSubmitting
                  ? 'Creating...'
                  : 'Create Task'
                : isSubmitting
                  ? 'Saving...'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
