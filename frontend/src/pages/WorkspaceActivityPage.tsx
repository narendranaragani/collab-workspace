import { AlertCircle, ArrowLeft, ShieldAlert } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { WorkspaceActivityFeed } from '../components/activity/WorkspaceActivityFeed';
import { AppLayout } from '../components/layout/AppLayout';
import { DetailPageSkeleton } from '../components/ui/Skeleton';
import { useWorkspace } from '../hooks/useWorkspaces';

export function WorkspaceActivityPage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const workspaceQuery = useWorkspace(workspaceId);
  const workspace = workspaceQuery.data?.data.workspace;

  return (
    <AppLayout
      title={workspace ? `${workspace.name} — Activity` : 'Workspace Activity'}
      subtitle="Full audit timeline of workspace, member, project, and task changes."
      activeWorkspaceId={workspace?.id ?? workspaceId}
      breadcrumbs={
        workspace
          ? [
              { label: 'Workspaces', to: '/workspaces' },
              { label: workspace.name, to: `/workspaces/${workspace.id}` },
              { label: 'Activity' },
            ]
          : undefined
      }
      actions={
        <Link
          to={`/workspaces/${workspaceId}`}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Workspace Details
        </Link>
      }
    >
      {workspaceQuery.isLoading && <DetailPageSkeleton />}

      {workspaceQuery.isError && (
        <div className="py-16 text-center max-w-lg mx-auto">
          <div
            className={`mx-auto w-11 h-11 rounded-full flex items-center justify-center mb-3 ${
              workspaceQuery.error.status === 403
                ? 'bg-amber-50 text-amber-600'
                : 'bg-red-50 text-red-600'
            }`}
          >
            {workspaceQuery.error.status === 403 ? (
              <ShieldAlert className="w-5 h-5" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            {workspaceQuery.error.status === 403
              ? 'Access Denied'
              : 'Unable to Load Workspace Activity'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">{workspaceQuery.error.message}</p>
          <Link
            to="/workspaces"
            className="mt-5 inline-flex px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            Back to Workspaces
          </Link>
        </div>
      )}

      {workspace && <WorkspaceActivityFeed workspaceId={workspace.id} />}
    </AppLayout>
  );
}
