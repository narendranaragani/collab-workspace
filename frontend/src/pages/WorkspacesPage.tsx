import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { WorkspaceMark } from '../components/layout/WorkspaceSwitcher';
import { IncomingInvitationsSection } from '../components/workspace/IncomingInvitationsSection';
import { RoleBadge } from '../components/ui/RoleBadge';
import { useCreateWorkspace, useWorkspaces } from '../hooks/useWorkspaces';
import { useAppSelector } from '../store/hooks';
import type { Workspace } from '../types/workspace';

export function WorkspacesPage() {
  const currentUser = useAppSelector((state) => state.auth.user);
  const { data, isLoading, isError, error, isFetching, refetch } = useWorkspaces();
  const createMutation = useCreateWorkspace();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const workspaces = data?.data.workspaces ?? [];

  const getUserRoleInWorkspace = (workspace: Workspace) => {
    return workspace.members.find((member) => member.user === currentUser?.id)?.role ?? 'member';
  };

  const handleCreateSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (createMutation.isPending) {
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Workspace name is required');
      return;
    }
    if (trimmedName.length < 2) {
      setFormError('Workspace name must be at least 2 characters');
      return;
    }

    setFormError(null);
    setSuccessMessage(null);

    createMutation.mutate(
      {
        name: trimmedName,
        description: description.trim() || undefined,
      },
      {
        onSuccess: (response) => {
          setName('');
          setDescription('');
          setShowCreateForm(false);
          setSuccessMessage(`Workspace "${response.data.workspace.name}" created successfully.`);
        },
      }
    );
  };

  return (
    <AppLayout
      title="Workspaces"
      subtitle="Create and manage the workspaces your team collaborates in."
      actions={
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => {
              setShowCreateForm((prev) => !prev);
              setFormError(null);
              createMutation.reset();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors cursor-pointer"
          >
            {showCreateForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showCreateForm ? 'Close Form' : 'New Workspace'}
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        <IncomingInvitationsSection
          onAccepted={(_wsId, wsName) =>
            setSuccessMessage(`Joined workspace "${wsName}" successfully.`)
          }
        />

        {successMessage && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {showCreateForm && (
          <div className="max-w-xl border-b border-slate-200 pb-6">
            <h2 className="text-base font-semibold text-slate-900 mb-1">Create Workspace</h2>
            <p className="text-sm text-slate-500 mb-4">
              You will automatically be assigned as the workspace owner.
            </p>

            {(formError || createMutation.isError) && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 text-red-600 shrink-0" />
                <span>
                  {formError ??
                    createMutation.error?.errors?.name?.[0] ??
                    createMutation.error?.message ??
                    'Failed to create workspace'}
                </span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="workspace-name"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Workspace Name
                </label>
                <input
                  id="workspace-name"
                  type="text"
                  placeholder="e.g. Engineering Team"
                  value={name}
                  disabled={createMutation.isPending}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError(null);
                    if (createMutation.isError) createMutation.reset();
                  }}
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label
                  htmlFor="workspace-description"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Description <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <textarea
                  id="workspace-description"
                  rows={3}
                  placeholder="What is this workspace for?"
                  value={description}
                  disabled={createMutation.isPending}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 disabled:bg-slate-50"
                />
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  disabled={createMutation.isPending}
                  className="px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {createMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  {createMutation.isPending ? 'Creating...' : 'Create Workspace'}
                </button>
              </div>
            </form>
          </div>
        )}

        {isLoading && (
          <div className="bg-white border border-slate-200 rounded-lg p-10 flex items-center justify-center gap-2.5 text-sm text-slate-600">
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
            <span>Loading your workspaces...</span>
          </div>
        )}

        {isError && (
          <div
            role="alert"
            className="bg-white border border-red-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-red-800">Failed to load workspaces</p>
                <p className="text-xs text-red-600 mt-0.5">{error.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void refetch()}
              className="px-3.5 py-2 text-sm font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              Try again
            </button>
          </div>
        )}

        {!isLoading && !isError && workspaces.length === 0 && (
          <div className="py-16 text-center">
            <div className="mx-auto w-11 h-11 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
              <Briefcase className="w-5 h-5" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">No workspaces yet</h2>
            <p className="mt-1 text-sm text-slate-500 max-w-sm mx-auto">
              Create your first workspace to organize team members, projects, and tasks.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Workspace
            </button>
          </div>
        )}

        {!isLoading && !isError && workspaces.length > 0 && (
          <div role="table" aria-label="Your workspaces" className="min-w-[640px]">
            <div
              role="row"
              className="grid h-11 grid-cols-[minmax(200px,2fr)_minmax(160px,2fr)_120px_100px_110px] items-center border-b border-slate-200 text-sm text-slate-500"
            >
              <span role="columnheader" className="px-3">Workspace</span>
              <span role="columnheader" className="px-3">Description</span>
              <span role="columnheader" className="px-3">Members</span>
              <span role="columnheader" className="px-3">Role</span>
              <span role="columnheader" className="px-3">Created</span>
            </div>
            {workspaces.map((workspace) => {
              const role = getUserRoleInWorkspace(workspace);
              return (
                <Link
                  key={workspace.id}
                  to={`/workspaces/${workspace.id}`}
                  role="row"
                  className="grid min-h-[56px] grid-cols-[minmax(200px,2fr)_minmax(160px,2fr)_120px_100px_110px] items-center border-b border-slate-100 text-sm transition-colors hover:bg-slate-50/70"
                >
                  <span role="cell" className="flex min-w-0 items-center gap-3 px-3">
                    <WorkspaceMark id={workspace.id} name={workspace.name} />
                    <span className="truncate font-semibold text-slate-900">{workspace.name}</span>
                  </span>
                  <span role="cell" className="line-clamp-1 px-3 text-slate-600">
                    {workspace.description || '—'}
                  </span>
                  <span role="cell" className="px-3 text-slate-700">
                    {workspace.members.length}
                  </span>
                  <span role="cell" className="px-3">
                    <RoleBadge role={role} />
                  </span>
                  <span role="cell" className="px-3 text-slate-600">
                    {new Date(workspace.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
