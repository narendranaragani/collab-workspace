import {
  AlertCircle,
  CheckCircle2,
  Kanban,
  Loader2,
  Plus,
  Save,
  Settings,
  ShieldAlert,
  Table2,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { ProjectKanbanBoard } from '../components/task/ProjectKanbanBoard';
import { ProjectTableView } from '../components/task/ProjectTableView';
import { AvatarStack } from '../components/ui/Avatar';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DetailPageSkeleton } from '../components/ui/Skeleton';
import { ViewTabs } from '../components/ui/ViewTabs';
import { useDeleteProject, useProject, useUpdateProject } from '../hooks/useProjects';
import { useProjectTasks } from '../hooks/useTasks';
import { useWorkspace } from '../hooks/useWorkspaces';
import { useAppSelector } from '../store/hooks';
import {
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  type ProjectStatus,
} from '../types/project';
import { getProjectIconTone, getProjectInitials, getProjectProgress } from '../utils/projectMetrics';

const toDateInputValue = (isoString: string | null): string => {
  return isoString ? isoString.slice(0, 10) : '';
};

type ProjectTab = 'table' | 'board' | 'settings';

export function ProjectDetailsPage({ initialTab = 'table' }: { initialTab?: 'board' | 'list' | 'table' }) {
  const { projectId = '' } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const currentUser = useAppSelector((state) => state.auth.user);
  const [activeTab, setActiveTab] = useState<ProjectTab>(initialTab === 'board' ? 'board' : 'table');

  const projectQuery = useProject(projectId);
  const project = projectQuery.data?.data.project;

  const tasksForProgress = useProjectTasks(projectId, {});
  const progress = getProjectProgress(tasksForProgress.data?.data.tasks ?? []);

  const workspaceQuery = useWorkspace(project?.workspace ?? '');
  const workspace = workspaceQuery.data?.data.workspace;

  const updateMutation = useUpdateProject(projectId, project?.workspace);
  const deleteMutation = useDeleteProject(project?.workspace);

  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftDescription, setDraftDescription] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<ProjectStatus | null>(null);
  const [draftStartDate, setDraftStartDate] = useState<string | null>(null);
  const [draftDueDate, setDraftDueDate] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [updateSuccess, setUpdateSuccess] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const name = draftName ?? project?.name ?? '';
  const description = draftDescription ?? project?.description ?? '';
  const status = draftStatus ?? project?.status ?? 'active';
  const startDate = draftStartDate ?? toDateInputValue(project?.startDate ?? null);
  const dueDate = draftDueDate ?? toDateInputValue(project?.dueDate ?? null);

  const currentMemberRole = workspace?.members.find(
    (member) => member.user === currentUser?.id
  )?.role;
  const canManageProject = currentMemberRole === 'owner' || currentMemberRole === 'admin';

  const handleUpdateSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!canManageProject || updateMutation.isPending) {
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Project name is required');
      return;
    }
    if (trimmedName.length < 2) {
      setFormError('Project name must be at least 2 characters');
      return;
    }
    if (startDate && dueDate && dueDate < startDate) {
      setFormError('Due date cannot be earlier than start date');
      return;
    }

    setFormError(null);
    setUpdateSuccess(null);

    updateMutation.mutate(
      {
        name: trimmedName,
        description: description.trim(),
        status,
        startDate: startDate || null,
        dueDate: dueDate || null,
      },
      {
        onSuccess: () => {
          setDraftName(null);
          setDraftDescription(null);
          setDraftStatus(null);
          setDraftStartDate(null);
          setDraftDueDate(null);
          setUpdateSuccess('Project updated successfully.');
        },
      }
    );
  };

  const handleConfirmDelete = () => {
    if (!canManageProject || deleteMutation.isPending || !project) {
      return;
    }

    const targetWorkspaceId = project.workspace;
    deleteMutation.mutate(project.id, {
      onSuccess: () => {
        setConfirmDeleteOpen(false);
        navigate(`/workspaces/${targetWorkspaceId}/projects`, { replace: true });
      },
    });
  };

  const members = workspace?.members ?? [];
  const participants = members.slice(0, 4).map((m) => ({ id: m.user, name: m.name, email: m.email }));

  const tabs = (
    <ViewTabs<ProjectTab>
      label="Project views"
      value={activeTab}
      onChange={setActiveTab}
      tabs={[
        { key: 'table', label: 'Table', icon: Table2 },
        { key: 'board', label: 'Board', icon: Kanban },
        ...(canManageProject ? [{ key: 'settings' as const, label: 'Settings', icon: Settings }] : []),
      ]}
    />
  );

  return (
    <AppLayout
      title={project ? project.name : 'Project'}
      activeWorkspaceId={project?.workspace}
      headerContent={
        project ? (
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ${getProjectIconTone(project.id)}`}
              aria-hidden="true"
            >
              {getProjectInitials(project.name)}
            </span>
            <div className="min-w-0 max-w-xl flex-1">
              <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
                {project.name}
              </h1>
              <div className="mt-1.5 flex items-center gap-3">
                <div
                  role="progressbar"
                  aria-valuenow={progress.percentage}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Project progress"
                  className="h-2 w-full max-w-sm overflow-hidden rounded-full bg-slate-100"
                >
                  <div className="h-full rounded-full bg-sky-400 transition-[width] duration-300" style={{ width: `${progress.percentage}%` }} />
                </div>
                <span className="shrink-0 text-sm text-slate-500">{progress.percentage}% Completed</span>
              </div>
            </div>
          </div>
        ) : undefined
      }
      actions={
        project && (
          <div className="flex items-center gap-3">
            <span className="hidden sm:block">
              <AvatarStack people={participants} max={4} size="md" />
            </span>
            {canManageProject && (
              <Link
                to={`/workspaces/${project.workspace}`}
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
      {projectQuery.isLoading && <DetailPageSkeleton />}

      {projectQuery.isError && (
        <div role="alert" className="mx-auto max-w-md py-16 text-center">
          <div
            className={`mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full ${
              projectQuery.error.status === 403 ? 'bg-amber-50 text-amber-600' : 'bg-red-50 text-red-600'
            }`}
          >
            {projectQuery.error.status === 403 ? <ShieldAlert className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            {projectQuery.error.status === 403
              ? 'Access denied'
              : projectQuery.error.status === 404
                ? 'Project not found'
                : 'Unable to load project'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">{projectQuery.error.message}</p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <Link to="/workspaces" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
              Back to workspaces
            </Link>
            {![400, 403, 404].includes(projectQuery.error.status) && (
              <button type="button" onClick={() => void projectQuery.refetch()} className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200">
                Retry
              </button>
            )}
          </div>
        </div>
      )}

      {project && activeTab === 'table' && (
        <ProjectTableView projectId={project.id} members={members} tabs={tabs} />
      )}

      {project && activeTab === 'board' && (
        <>
          <div className="pb-3">{tabs}</div>
          <ProjectKanbanBoard projectId={project.id} members={members} />
        </>
      )}

      {project && activeTab === 'settings' && (
        <>
          <div className="pb-4">{tabs}</div>
          {canManageProject ? (
            <>
              <div className="max-w-3xl border-b border-slate-200 pb-8">
                <h3 className="text-base font-semibold text-slate-900 mb-1">Project Settings</h3>
                <p className="text-sm text-slate-500 mb-4">
                  Update project details, status, and timeline.
                </p>

                {updateSuccess && (
                  <div
                    role="status"
                    className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{updateSuccess}</span>
                  </div>
                )}

                {(formError || updateMutation.isError) && (
                  <div
                    role="alert"
                    className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 text-red-600 shrink-0" />
                    <span>
                      {formError ??
                        updateMutation.error?.errors?.name?.[0] ??
                        updateMutation.error?.errors?.dueDate?.[0] ??
                        updateMutation.error?.message ??
                        'Failed to update project'}
                    </span>
                  </div>
                )}

                <form onSubmit={handleUpdateSubmit} noValidate className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="edit-project-name"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Project Name
                      </label>
                      <input
                        id="edit-project-name"
                        type="text"
                        value={name}
                        disabled={updateMutation.isPending}
                        onChange={(e) => {
                          setDraftName(e.target.value);
                          if (formError) setFormError(null);
                          if (updateSuccess) setUpdateSuccess(null);
                          if (updateMutation.isError) updateMutation.reset();
                        }}
                        className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 disabled:bg-slate-50"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-project-status"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Status
                      </label>
                      <select
                        id="edit-project-status"
                        value={status}
                        disabled={updateMutation.isPending}
                        onChange={(e) => {
                          setDraftStatus(e.target.value as ProjectStatus);
                          if (updateSuccess) setUpdateSuccess(null);
                        }}
                        className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 disabled:bg-slate-50 cursor-pointer"
                      >
                        {PROJECT_STATUSES.map((item) => (
                          <option key={item} value={item}>
                            {PROJECT_STATUS_LABELS[item]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-project-description"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Description
                    </label>
                    <textarea
                      id="edit-project-description"
                      rows={3}
                      value={description}
                      disabled={updateMutation.isPending}
                      onChange={(e) => {
                        setDraftDescription(e.target.value);
                        if (updateSuccess) setUpdateSuccess(null);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600 disabled:bg-slate-50"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="edit-project-start"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Start Date
                      </label>
                      <input
                        id="edit-project-start"
                        type="date"
                        value={startDate}
                        disabled={updateMutation.isPending}
                        onChange={(e) => {
                          setDraftStartDate(e.target.value);
                          if (formError) setFormError(null);
                          if (updateSuccess) setUpdateSuccess(null);
                        }}
                        className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 disabled:bg-slate-50"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-project-due"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Due Date
                      </label>
                      <input
                        id="edit-project-due"
                        type="date"
                        value={dueDate}
                        disabled={updateMutation.isPending}
                        onChange={(e) => {
                          setDraftDueDate(e.target.value);
                          if (formError) setFormError(null);
                          if (updateSuccess) setUpdateSuccess(null);
                        }}
                        className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 disabled:bg-slate-50"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={updateMutation.isPending}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {updateMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      {updateMutation.isPending ? 'Saving...' : 'Save Project'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="max-w-3xl border border-red-200 rounded-xl p-5 mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-red-900">Delete Project</h3>
                  <p className="text-sm text-red-700 mt-0.5">
                    Permanently deletes this project and all of its tasks.
                  </p>
                  {deleteMutation.isError && (
                    <p className="text-xs text-red-600 mt-2">{deleteMutation.error.message}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete Project
                </button>
              </div>
            </>
          ) : (
            <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 text-sm text-slate-600">
              You have <strong>{currentMemberRole ?? 'member'}</strong> access in this workspace.
              Only workspace owners and admins can edit or delete projects.
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete project?"
        description={`Are you sure you want to permanently delete "${project?.name ?? 'this project'}"? All tasks inside this project will also be deleted.`}
        confirmLabel="Delete Project"
        isConfirming={deleteMutation.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </AppLayout>
  );
}
