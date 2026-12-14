import {
  AlertCircle,
  Mail,
  CheckCircle2,
  Loader2,
  Save,
  Settings,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { WorkspaceMark } from '../components/layout/WorkspaceSwitcher';
import { ViewTabs } from '../components/ui/ViewTabs';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { RoleBadge } from '../components/ui/RoleBadge';
import { WorkspaceInvitationsSection } from '../components/workspace/WorkspaceInvitationsSection';
import { WorkspaceMembersSection } from '../components/workspace/WorkspaceMembersSection';
import {
  useDeleteWorkspace,
  useUpdateWorkspace,
  useWorkspace,
} from '../hooks/useWorkspaces';
import { useAppSelector } from '../store/hooks';

type WorkspaceTab = 'members' | 'invitations' | 'settings';

export function WorkspaceDetailsPage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const currentUser = useAppSelector((state) => state.auth.user);

  const [tab, setTab] = useState<WorkspaceTab>(() =>
    location.hash === '#settings' ? 'settings' : 'members'
  );

  const { data, isLoading, isError, error, refetch } = useWorkspace(workspaceId);
  const updateMutation = useUpdateWorkspace(workspaceId);
  const deleteMutation = useDeleteWorkspace();

  const workspace = data?.data.workspace;


  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftDescription, setDraftDescription] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [updateSuccess, setUpdateSuccess] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const name = draftName ?? workspace?.name ?? '';
  const description = draftDescription ?? workspace?.description ?? '';

  const currentMemberRole = workspace?.members.find(
    (member) => member.user === currentUser?.id
  )?.role;

  const canEdit = currentMemberRole === 'owner' || currentMemberRole === 'admin';
  const canDelete = currentMemberRole === 'owner';

  const ownerMember = workspace?.members.find((member) => member.user === workspace.owner);

  const handleUpdateSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!canEdit || updateMutation.isPending) {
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
    setUpdateSuccess(null);

    updateMutation.mutate(
      {
        name: trimmedName,
        description: description.trim(),
      },
      {
        onSuccess: () => {
          setDraftName(null);
          setDraftDescription(null);
          setUpdateSuccess('Workspace details updated successfully.');
        },
      }
    );
  };

  const handleConfirmDelete = () => {
    if (!canDelete || deleteMutation.isPending) {
      return;
    }

    deleteMutation.mutate(workspaceId, {
      onSuccess: () => {
        setConfirmDeleteOpen(false);
        navigate('/workspaces', { replace: true });
      },
    });
  };

  const tabs = (
    <ViewTabs<WorkspaceTab>
      label="Workspace sections"
      value={tab}
      onChange={setTab}
      tabs={[
        { key: 'members', label: 'Members', icon: Users },
        ...(canEdit
          ? [
              { key: 'invitations' as const, label: 'Invitations', icon: Mail },
              { key: 'settings' as const, label: 'Settings', icon: Settings },
            ]
          : []),
      ]}
    />
  );

  return (
    <AppLayout
      title={workspace ? workspace.name : 'Workspace'}
      activeWorkspaceId={workspace?.id}
      headerContent={
        workspace ? (
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <WorkspaceMark id={workspace.id} name={workspace.name} />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
                  {workspace.name}
                </h1>
                {currentMemberRole && <RoleBadge role={currentMemberRole} />}
              </div>
              <p className="mt-0.5 truncate text-sm text-slate-500">
                {workspace.members.length} member{workspace.members.length === 1 ? '' : 's'} · Owner:{' '}
                {workspace.owner === currentUser?.id
                  ? 'You'
                  : (ownerMember?.name ?? ownerMember?.email ?? '—')}
                {workspace.description ? ` · ${workspace.description}` : ''}
              </p>
            </div>
          </div>
        ) : undefined
      }
    >
      {isLoading && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 flex items-center justify-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
          <span>Loading workspace details...</span>
        </div>
      )}

      {isError && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-lg mx-auto">
          <div
            className={`mx-auto w-11 h-11 rounded-full flex items-center justify-center mb-3 ${
              error.status === 403 ? 'bg-amber-50 text-amber-600' : 'bg-red-50 text-red-600'
            }`}
          >
            {error.status === 403 ? (
              <ShieldAlert className="w-5 h-5" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            {error.status === 403
              ? 'Access Denied'
              : error.status === 404
                ? 'Workspace Not Found'
                : 'Unable to Load Workspace'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">{error.message}</p>

          <div className="mt-5 flex items-center justify-center gap-3">
            <Link
              to="/workspaces"
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
            >
              Back to Workspaces
            </Link>
            {error.status !== 403 && error.status !== 404 && error.status !== 400 && (
              <button
                type="button"
                onClick={() => void refetch()}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        </div>
      )}

      {workspace && (
        <>
          <div className="pb-4">{tabs}</div>

          {tab === 'members' && (
            <WorkspaceMembersSection
              workspace={workspace}
              currentUserId={currentUser?.id}
              currentMemberRole={currentMemberRole}
            />
          )}

          {tab === 'invitations' && canEdit && (
            <WorkspaceInvitationsSection workspaceId={workspace.id} canManageInvites={canEdit} />
          )}

          {tab === 'settings' && (
          <>
          {canEdit ? (
            <div id="settings" className="max-w-3xl border-b border-slate-200 pb-8">
              <h3 className="text-base font-semibold text-slate-900 mb-1">Workspace Settings</h3>
              <p className="text-sm text-slate-500 mb-4">
                Update this workspace&apos;s name or description.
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
                      updateMutation.error?.message ??
                      'Failed to update workspace'}
                  </span>
                </div>
              )}

              <form onSubmit={handleUpdateSubmit} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="edit-workspace-name"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Workspace Name
                  </label>
                  <input
                    id="edit-workspace-name"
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
                    htmlFor="edit-workspace-description"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Description
                  </label>
                  <textarea
                    id="edit-workspace-description"
                    rows={3}
                    value={description}
                    disabled={updateMutation.isPending}
                    onChange={(e) => {
                      setDraftDescription(e.target.value);
                      if (updateSuccess) setUpdateSuccess(null);
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 disabled:bg-slate-50"
                  />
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
                    {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="max-w-xl rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
              You have <strong>{currentMemberRole ?? 'member'}</strong> access. Only workspace
              owners and admins can invite members or modify workspace settings.
            </div>
          )}

          {canDelete && (
            <div className="border border-red-200 rounded-xl p-5 mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-red-900">Delete Workspace</h3>
                <p className="text-sm text-red-700 mt-0.5">
                  Permanently deletes this workspace and all associated data. Only the owner can do
                  this.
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
                Delete Workspace
              </button>
            </div>
          )}
          </>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete workspace?"
        description={`Are you sure you want to permanently delete "${workspace?.name ?? 'this workspace'}"? This action cannot be undone.`}
        confirmLabel="Delete Workspace"
        isConfirming={deleteMutation.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </AppLayout>
  );
}
