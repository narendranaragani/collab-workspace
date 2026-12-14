import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  Mail,
  Send,
  UserPlus,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useCreateInvitation, useWorkspaceInvitations } from '../../hooks/useInvitations';
import type { InvitationRole, InvitationStatus } from '../../types/workspace';
import { RoleBadge } from '../ui/RoleBadge';

interface WorkspaceInvitationsSectionProps {
  workspaceId: string;
  canManageInvites: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STATUS_BADGE_STYLES: Record<InvitationStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-slate-100 text-slate-600 border-slate-200',
  expired: 'bg-slate-100 text-slate-600 border-slate-200',
  revoked: 'bg-red-50 text-red-700 border-red-200',
};

export function WorkspaceInvitationsSection({
  workspaceId,
  canManageInvites,
}: WorkspaceInvitationsSectionProps) {
  const invitationsQuery = useWorkspaceInvitations(workspaceId, canManageInvites);
  const createInvitationMutation = useCreateInvitation(workspaceId);

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InvitationRole>('member');
  const [formError, setFormError] = useState<string | null>(null);

  if (!canManageInvites) {
    return null;
  }

  const invitations = invitationsQuery.data?.data.invitations ?? [];
  const lastCreated = createInvitationMutation.data?.data;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (createInvitationMutation.isPending) {
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setFormError('Email address is required');
      return;
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setFormError('Please enter a valid email address');
      return;
    }

    setFormError(null);

    createInvitationMutation.mutate(
      { email: trimmedEmail, role },
      {
        onSuccess: () => {
          setEmail('');
          setRole('member');
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <UserPlus className="w-4 h-4 text-blue-600" />
          <h3 className="text-base font-semibold text-slate-900">Invite Members</h3>
        </div>
        <p className="text-sm text-slate-500">
          Invite teammates by email to join this workspace as a member or admin.
        </p>

        {(formError || createInvitationMutation.isError) && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 text-red-600 shrink-0" />
            <span>
              {formError ??
                createInvitationMutation.error?.errors?.email?.[0] ??
                createInvitationMutation.error?.message ??
                'Failed to create invitation'}
            </span>
          </div>
        )}

        {createInvitationMutation.isSuccess && lastCreated && (
          <div
            role="status"
            className={`mt-4 rounded-lg border p-3.5 text-sm space-y-2 ${
              lastCreated.emailDelivery.delivered
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-2">
              {lastCreated.emailDelivery.delivered ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
              ) : (
                <Info className="w-4 h-4 mt-0.5 text-amber-600 shrink-0" />
              )}
              <div>
                <p className="font-medium">
                  Invitation created for {lastCreated.invitation.email}
                </p>
                <p className="text-xs mt-0.5">
                  {lastCreated.emailDelivery.delivered
                    ? `Invitation email sent to ${lastCreated.invitation.email}.`
                    : `${lastCreated.emailDelivery.reason ?? 'No email was sent.'} The invitee can still accept it from the bell or Workspaces page after signing in with ${lastCreated.invitation.email}.`}
                </p>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="email"
              aria-label="Invitee email"
              placeholder="teammate@example.com"
              value={email}
              disabled={createInvitationMutation.isPending}
              onChange={(e) => {
                setEmail(e.target.value);
                if (formError) setFormError(null);
                if (createInvitationMutation.isError) createInvitationMutation.reset();
              }}
              className="w-full rounded-md border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 disabled:bg-slate-50"
            />
          </div>

          <select
            aria-label="Invitation role"
            value={role}
            disabled={createInvitationMutation.isPending}
            onChange={(e) => setRole(e.target.value as InvitationRole)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 disabled:bg-slate-50 cursor-pointer"
          >
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>

          <button
            type="submit"
            disabled={createInvitationMutation.isPending}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-60 cursor-pointer shrink-0"
          >
            {createInvitationMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            {createInvitationMutation.isPending ? 'Inviting...' : 'Send Invite'}
          </button>
        </form>
      </div>

      <div className="pt-5 border-t border-slate-100">
        <h4 className="text-sm font-semibold text-slate-900 mb-3">
          Invitations ({invitations.length})
        </h4>

        {invitationsQuery.isLoading && (
          <div className="flex items-center gap-2 text-sm text-slate-500 py-3">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            <span>Loading invitations...</span>
          </div>
        )}

        {invitationsQuery.isError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 flex items-center justify-between gap-3">
            <span>{invitationsQuery.error.message}</span>
            <button
              type="button"
              onClick={() => void invitationsQuery.refetch()}
              className="text-xs font-medium underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {!invitationsQuery.isLoading && !invitationsQuery.isError && invitations.length === 0 && (
          <p className="text-sm text-slate-500 py-2">No invitations sent for this workspace yet.</p>
        )}

        {!invitationsQuery.isLoading && !invitationsQuery.isError && invitations.length > 0 && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {invitations.map((invitation) => (
              <div
                key={invitation.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 truncate">{invitation.email}</p>
                  <p className="text-xs text-slate-500 inline-flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3" />
                    {invitation.status === 'accepted' && invitation.acceptedAt
                      ? `Accepted ${new Date(invitation.acceptedAt).toLocaleDateString()}`
                      : `Expires ${new Date(invitation.expiresAt).toLocaleDateString()}`}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <RoleBadge role={invitation.role} />
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${STATUS_BADGE_STYLES[invitation.status]}`}
                  >
                    {invitation.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
