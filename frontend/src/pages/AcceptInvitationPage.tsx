import { AlertCircle, CheckCircle2, Layers, Loader2, MailCheck, X } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useAcceptInvitation, useRejectInvitation } from '../hooks/useInvitations';
import { useAppSelector } from '../store/hooks';

export function AcceptInvitationPage() {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const currentUser = useAppSelector((state) => state.auth.user);
  const acceptMutation = useAcceptInvitation();
  const rejectMutation = useRejectInvitation();

  const isBusy = acceptMutation.isPending || rejectMutation.isPending;
  const isCompleted = acceptMutation.isSuccess || rejectMutation.isSuccess;

  const handleAccept = () => {
    if (!token || isBusy || isCompleted) {
      return;
    }

    acceptMutation.mutate(token, {
      onSuccess: (response) => {
        const workspaceId = response.data.workspace.id;
        window.setTimeout(() => {
          navigate(`/workspaces/${workspaceId}`, { replace: true });
        }, 900);
      },
    });
  };

  const handleReject = () => {
    if (!token || isBusy || isCompleted) {
      return;
    }

    rejectMutation.mutate(token);
  };

  return (
    <AppLayout
      title="Workspace Invitation"
      subtitle="Accept or decline your invitation to collaborate with the team."
    >
      <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-lg shadow-2xs p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-5">
          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-md">
            <MailCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Join Workspace</h2>
            <p className="text-xs text-slate-500">
              Signed in as <span className="font-medium text-slate-700">{currentUser?.email}</span>
            </p>
          </div>
        </div>

        {acceptMutation.isSuccess && (
          <div
            role="status"
            className="mb-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
          >
            <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
            <div>
              <p className="font-medium">
                Joined &quot;{acceptMutation.data.data.workspace.name}&quot;
              </p>
              <p className="text-xs text-emerald-700 mt-0.5">
                Redirecting you to the workspace details page...
              </p>
            </div>
          </div>
        )}

        {rejectMutation.isSuccess && (
          <div
            role="status"
            className="mb-5 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800"
          >
            <X className="w-4 h-4 mt-0.5 text-slate-500 shrink-0" />
            <div>
              <p className="font-medium">Invitation declined</p>
              <p className="text-xs text-slate-600 mt-0.5">
                You have declined this workspace invitation.
              </p>
            </div>
          </div>
        )}

        {(acceptMutation.isError || rejectMutation.isError) && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 text-red-600 shrink-0" />
            <div>
              <p className="font-medium">Could not process invitation</p>
              <p className="text-xs text-red-700 mt-0.5">
                {acceptMutation.error?.message ?? rejectMutation.error?.message}
              </p>
            </div>
          </div>
        )}

        <p className="text-sm text-slate-600 mb-6">
          Choose whether to accept or decline this invitation. Your account email must match the
          email address the invitation was sent to.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/workspaces"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <Layers className="w-4 h-4" />
            My Workspaces
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReject}
              disabled={!token || isBusy || isCompleted}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              {rejectMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {rejectMutation.isPending ? 'Declining...' : 'Decline'}
            </button>

            <button
              type="button"
              onClick={handleAccept}
              disabled={!token || isBusy || isCompleted}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-60 cursor-pointer"
            >
              {acceptMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {acceptMutation.isPending
                ? 'Accepting...'
                : acceptMutation.isSuccess
                  ? 'Accepted'
                  : 'Accept Invitation'}
            </button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
