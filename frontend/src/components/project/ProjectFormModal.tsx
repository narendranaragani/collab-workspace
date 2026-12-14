import { AlertCircle, Loader2, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { useCreateProject, useUpdateProject } from '../../hooks/useProjects';
import {
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  type Project,
  type ProjectStatus,
} from '../../types/project';

interface ProjectFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  workspaceId: string;
  project?: Project | null;
  onClose: () => void;
  onSaved?: (project: Project, mode: 'create' | 'edit') => void;
}

const toDateInput = (iso: string | null | undefined): string => {
  return iso ? iso.slice(0, 10) : '';
};

function ProjectFormModalContent({
  mode,
  workspaceId,
  project = null,
  onClose,
  onSaved,
}: Omit<ProjectFormModalProps, 'open'>) {
  const createMutation = useCreateProject(workspaceId);
  const updateMutation = useUpdateProject(project?.id ?? '', workspaceId);

  const isEdit = mode === 'edit' && Boolean(project);
  const activeMutation = isEdit ? updateMutation : createMutation;

  const [name, setName] = useState(() => (isEdit && project ? project.name : ''));
  const [description, setDescription] = useState(() =>
    isEdit && project ? project.description ?? '' : ''
  );
  const [status, setStatus] = useState<ProjectStatus>(() =>
    isEdit && project ? project.status : 'active'
  );
  const [startDate, setStartDate] = useState(() =>
    isEdit && project ? toDateInput(project.startDate) : ''
  );
  const [dueDate, setDueDate] = useState(() =>
    isEdit && project ? toDateInput(project.dueDate) : ''
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (activeMutation.isPending) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [activeMutation.isPending, onClose]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (activeMutation.isPending) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError('Project name is required');
      return;
    }
    if (trimmedName.length < 2) {
      setValidationError('Project name must be at least 2 characters');
      return;
    }
    if (startDate && dueDate && dueDate < startDate) {
      setValidationError('Due date cannot be earlier than start date');
      return;
    }

    setValidationError(null);

    if (isEdit && project) {
      updateMutation.mutate(
        {
          name: trimmedName,
          description: description.trim(),
          status,
          startDate: startDate || null,
          dueDate: dueDate || null,
        },
        {
          onSuccess: (res) => {
            onSaved?.(res.data.project, 'edit');
            onClose();
          },
        }
      );
      return;
    }

    createMutation.mutate(
      {
        name: trimmedName,
        description: description.trim() || undefined,
        status,
        startDate: startDate || null,
        dueDate: dueDate || null,
      },
      {
        onSuccess: (res) => {
          onSaved?.(res.data.project, 'create');
          onClose();
        },
      }
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]"
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="project-modal-title" className="text-base font-semibold text-slate-900">
              {isEdit ? 'Edit Project' : 'Create Project'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEdit
                ? 'Update project details, status, and schedule.'
                : 'Start a new project inside your active workspace.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={activeMutation.isPending}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          {(validationError || activeMutation.isError) && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 text-red-600 shrink-0" />
              <span>
                {validationError ??
                  activeMutation.error?.errors?.name?.[0] ??
                  activeMutation.error?.errors?.dueDate?.[0] ??
                  activeMutation.error?.message ??
                  (isEdit ? 'Failed to update project' : 'Failed to create project')}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="modal-project-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Project Name
              </label>
              <input
                id="modal-project-name"
                type="text"
                placeholder="e.g. Customer Portal v2"
                value={name}
                disabled={activeMutation.isPending}
                onChange={(e) => {
                  setName(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="modal-project-status"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Status
              </label>
              <select
                id="modal-project-status"
                value={status}
                disabled={activeMutation.isPending}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
              >
                {PROJECT_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {item === 'active' ? 'Started (Active)' : PROJECT_STATUS_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="modal-project-description"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Description <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <textarea
              id="modal-project-description"
              rows={3}
              placeholder="Project goals and scope..."
              value={description}
              disabled={activeMutation.isPending}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="modal-project-start"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Start Date
              </label>
              <input
                id="modal-project-start"
                type="date"
                value={startDate}
                disabled={activeMutation.isPending}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="modal-project-due"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Due Date
              </label>
              <input
                id="modal-project-due"
                type="date"
                value={dueDate}
                disabled={activeMutation.isPending}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={activeMutation.isPending}
              className="px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={activeMutation.isPending}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md disabled:opacity-60 cursor-pointer"
            >
              {activeMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {activeMutation.isPending
                ? isEdit
                  ? 'Saving...'
                  : 'Creating...'
                : isEdit
                  ? 'Save Changes'
                  : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ProjectFormModal(props: ProjectFormModalProps) {
  if (!props.open) {
    return null;
  }

  const formKey =
    props.mode === 'edit' && props.project
      ? `edit-${props.project.id}`
      : `create-${props.workspaceId}`;

  return (
    <ProjectFormModalContent
      key={formKey}
      mode={props.mode}
      workspaceId={props.workspaceId}
      project={props.project}
      onClose={props.onClose}
      onSaved={props.onSaved}
    />
  );
}
