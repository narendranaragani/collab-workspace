import {
  AlertCircle,
  Briefcase,
  Calendar,
  Check,
  Loader2,
  Mail,
  RefreshCw,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  useAcceptInvitationById,
  useMyPendingInvitations,
  useRejectInvitationById,
} from '../../hooks/useInvitations';
import type { PendingInvitation } from '../../types/workspace';
import { RoleBadge } from '../ui/RoleBadge';
import { useToast } from '../ui/toastContext';

interface IncomingInvitationsSectionProps {
  onAccepted?: (workspaceId: string, workspaceName: string) => void;
  showWhenEmpty?: boolean;
}

export function IncomingInvitationsSection({
  onAccepted,
  showWhenEmpty = false,
}: IncomingInvitationsSectionProps) {
  const { showToast } = useToast();
  const pendingQuery = useMyPendingInvitations(true);
  const acceptMutation = useAcceptInvitationById();
  const rejectMutation = useRejectInvitationById();

  const [pendingAction, setPendingAction] = useState<{
    id: string;
    type: 'accept' | 'reject';
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const invitations = pendingQuery.data?.data.invitations ?? [];
  const isBusy = acceptMutation.isPending || rejectMutation.isPending;

  if (!showWhenEmpty && !pendingQuery.isError && invitations.length === 0) {
    return null;
  }

  const handleAccept = (invitation: PendingInvitation) => {
    if (isBusy) return;
    setActionError(null);
    setPendingAction({ id: invitation.id, type: 'accept' });

    acceptMutation.mutate(invitation.id, {
      onSuccess: (response) => {
        const ws = response.data.workspace;
        showToast({
          message: `Joined "${ws.name}" as ${invitation.role}.`,
          variant: 'success',
        });
        onAccepted?.(ws.id, ws.name);
      },
      onError: (err) => {
        setActionError(err.message);
        showToast({ message: err.message, variant: 'error' });
      },
      onSettled: () => {
        setPendingAction(null);
      },
    });
  };

  const handleReject = (invitation: PendingInvitation) => {
    if (isBusy) return;
    setActionError(null);
    setPendingAction({ id: invitation.id, type: 'reject' });

    rejectMutation.mutate(invitation.id, {
      onSuccess: () => {
        showToast({
          message: `Declined invitation to "${invitation.workspace.name}".`,
          variant: 'info',
        });
      },
      onError: (err) => {
        setActionError(err.message);
        showToast({ message: err.message, variant: 'error' });
      },
      onSettled: () => {
        setPendingAction(null);
      },
    });
  };

  return (
    <section
      aria-label="Incoming workspace invitations"
      className="bg-white border border-blue-200/80 rounded-lg shadow-2xs p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-md bg-blue-50 text-blue-600">
            <Mail className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Pending Workspace Invitations
              {invitations.length > 0 && (
                <span className="ml-2 inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full bg-blue-100 text-blue-700">
                  {invitations.length}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500">
              Invitations sent to your account email appear here so you can join or decline.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void pendingQuery.refetch()}
          disabled={pendingQuery.isFetching}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${pendingQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {(actionError || pendingQuery.isError) && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 text-red-600 shrink-0" />
          <span>{actionError ?? pendingQuery.error?.message ?? 'Failed to load invitations'}</span>
        </div>
      )}

      {pendingQuery.isLoading && (
        <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
          <span>Checking pending invitations...</span>
        </div>
      )}

      {!pendingQuery.isLoading && !pendingQuery.isError && invitations.length === 0 && (
        <p className="text-xs text-slate-500 py-1">
          No pending workspace invitations right now.
        </p>
      )}

      {invitations.length > 0 && (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
          {invitations.map((invitation) => {
            const isAccepting =
              pendingAction?.id === invitation.id && pendingAction.type === 'accept';
            const isRejecting =
              pendingAction?.id === invitation.id && pendingAction.type === 'reject';

            return (
              <div
                key={invitation.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Briefcase className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {invitation.workspace.name}
                    </span>
                    <RoleBadge role={invitation.role} />
                  </div>
                  {invitation.workspace.description && (
                    <p className="text-xs text-slate-500 line-clamp-1">
                      {invitation.workspace.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span>
                      Invited by{' '}
                      <span className="font-medium text-slate-700">
                        {invitation.invitedBy?.name ?? invitation.invitedBy?.email ?? 'Workspace admin'}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      Expires {new Date(invitation.expiresAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleReject(invitation)}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isRejecting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <X className="w-3.5 h-3.5" />
                    )}
                    {isRejecting ? 'Declining...' : 'Decline'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAccept(invitation)}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isAccepting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    {isAccepting ? 'Joining...' : 'Accept & Join'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
