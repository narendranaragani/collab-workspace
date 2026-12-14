import { AlertCircle, CheckCircle2, Loader2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useRemoveMember, useUpdateMemberRole } from '../../hooks/useWorkspaces';
import type { InvitationRole, Workspace, WorkspaceMember, WorkspaceRole } from '../../types/workspace';
import { Avatar } from '../ui/Avatar';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { RoleBadge } from '../ui/RoleBadge';
import { useToast } from '../ui/toastContext';

interface WorkspaceMembersSectionProps {
  workspace: Workspace;
  currentUserId?: string;
  currentMemberRole?: WorkspaceRole;
}

export function WorkspaceMembersSection({
  workspace,
  currentUserId,
  currentMemberRole,
}: WorkspaceMembersSectionProps) {
  const { showToast } = useToast();
  const updateRoleMutation = useUpdateMemberRole(workspace.id);
  const removeMemberMutation = useRemoveMember(workspace.id);

  const [pendingRoleMemberId, setPendingRoleMemberId] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<WorkspaceMember | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const isOwner = currentMemberRole === 'owner';
  const isAdmin = currentMemberRole === 'admin';
  const ownerCount = workspace.members.filter((member) => member.role === 'owner').length;

  const handleRoleChange = (member: WorkspaceMember, nextRole: InvitationRole) => {
    if (!isOwner || updateRoleMutation.isPending || member.role === nextRole) {
      return;
    }

    setFeedback(null);
    setPendingRoleMemberId(member.user);

    updateRoleMutation.mutate(
      { memberId: member.user, payload: { role: nextRole } },
      {
        onSuccess: () => {
          const msg = `Updated ${member.name ?? member.email ?? 'member'} to ${nextRole}.`;
          setFeedback({ type: 'success', message: msg });
          showToast({ message: msg, variant: 'success' });
        },
        onError: (err) => {
          setFeedback({ type: 'error', message: err.message });
          showToast({ message: err.message, variant: 'error' });
        },
        onSettled: () => {
          setPendingRoleMemberId(null);
        },
      }
    );
  };

  const handleConfirmRemove = () => {
    if (!memberToRemove || removeMemberMutation.isPending) {
      return;
    }

    const target = memberToRemove;
    setFeedback(null);

    removeMemberMutation.mutate(target.user, {
      onSuccess: () => {
        setMemberToRemove(null);
        const msg = `Removed ${target.name ?? target.email ?? 'member'} from workspace.`;
        setFeedback({ type: 'success', message: msg });
        showToast({ message: msg, variant: 'success' });
      },
      onError: (err) => {
        setMemberToRemove(null);
        setFeedback({ type: 'error', message: err.message });
        showToast({ message: err.message, variant: 'error' });
      },
    });
  };

  return (
    <div id="members">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Team Members ({workspace.members.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isOwner
              ? 'Owners can change member roles and remove members.'
              : isAdmin
                ? 'Admins can remove non-owner members.'
                : 'Workspace members and their current roles.'}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`mb-4 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
        {workspace.members.map((member) => {
          const isSelf = member.user === currentUserId;
          const isLastOwner = member.role === 'owner' && ownerCount <= 1;
          const canChangeRole = isOwner && !isLastOwner;
          const canRemove =
            (isOwner && !isLastOwner) || (isAdmin && member.role !== 'owner');
          const isUpdatingThisRole = pendingRoleMemberId === member.user;

          return (
            <div
              key={member.user}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3.5 text-sm"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  name={member.name}
                  email={member.email}
                  src={member.avatarUrl}
                  gravatar
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-slate-900 truncate">
                      {member.name ?? 'Team Member'}
                    </p>
                    {isSelf && (
                      <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        You
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 truncate">{member.email ?? member.user}</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
                {canChangeRole ? (
                  <div className="inline-flex items-center gap-1.5">
                    {isUpdatingThisRole && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                    )}
                    <select
                      aria-label={`Role for ${member.name ?? member.email ?? member.user}`}
                      value={member.role === 'owner' ? 'admin' : member.role}
                      disabled={isUpdatingThisRole || updateRoleMutation.isPending}
                      onChange={(e) =>
                        handleRoleChange(member, e.target.value as InvitationRole)
                      }
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 disabled:opacity-60 cursor-pointer"
                    >
                      <option value="admin">Admin</option>
                      <option value="member">Member</option>
                    </select>
                  </div>
                ) : (
                  <RoleBadge role={member.role} />
                )}

                {canRemove && (
                  <button
                    type="button"
                    aria-label={`Remove ${member.name ?? member.email ?? 'member'}`}
                    onClick={() => setMemberToRemove(member)}
                    disabled={removeMemberMutation.isPending}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(memberToRemove)}
        title="Remove workspace member?"
        description={`Are you sure you want to remove ${
          memberToRemove?.name ?? memberToRemove?.email ?? 'this member'
        } from "${workspace.name}"? They will lose access immediately.`}
        confirmLabel="Remove Member"
        isConfirming={removeMemberMutation.isPending}
        onCancel={() => setMemberToRemove(null)}
        onConfirm={handleConfirmRemove}
      />
    </div>
  );
}
