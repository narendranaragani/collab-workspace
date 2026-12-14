import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  FolderKanban,
  CheckSquare,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWorkspaceActivities } from '../../hooks/useActivities';
import type { ActivityCategory, ActivityItem } from '../../types/activity';
import { formatRelativeTime } from '../../utils/time';
import { Avatar } from '../ui/Avatar';
import { TaskListSkeleton } from '../ui/Skeleton';
import { ActivityIcon } from './ActivityIcon';

interface WorkspaceActivityFeedProps {
  workspaceId: string;
  compact?: boolean;
}

const CATEGORY_OPTIONS: Array<{ value: ActivityCategory; label: string }> = [
  { value: 'all', label: 'All Activity' },
  { value: 'workspace', label: 'Workspace' },
  { value: 'member', label: 'Members' },
  { value: 'project', label: 'Projects' },
  { value: 'task', label: 'Tasks' },
];

const getActorInfo = (actor: ActivityItem['actor']) => {
  if (typeof actor === 'object' && actor !== null) {
    return { name: actor.name, email: actor.email };
  }
  return { name: 'Team Member', email: undefined };
};

export function WorkspaceActivityFeed({
  workspaceId,
  compact = false,
}: WorkspaceActivityFeedProps) {
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState<ActivityCategory>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const limit = compact ? 6 : 15;
  const activitiesQuery = useWorkspaceActivities(workspaceId, { page, limit, category });

  const activities = activitiesQuery.data?.data.activities ?? [];
  const pagination = activitiesQuery.data?.data.pagination;

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              {compact ? 'Recent Activity' : 'Activity Timeline'}
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Track workspace updates, membership changes, projects, and tasks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!compact && (
            <select
              aria-label="Filter activities by category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as ActivityCategory);
                setPage(1);
              }}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          {compact && (
            <Link
              to={`/workspaces/${workspaceId}/activity`}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Full Activity
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {activitiesQuery.isLoading && <TaskListSkeleton rows={compact ? 3 : 5} />}

      {activitiesQuery.isError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-center justify-between gap-3">
          <span>{activitiesQuery.error.message}</span>
          <button
            type="button"
            onClick={() => void activitiesQuery.refetch()}
            className="text-xs font-medium underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {!activitiesQuery.isLoading && !activitiesQuery.isError && activities.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
          <Activity className="w-7 h-7 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-900">No activity recorded yet</p>
          <p className="text-xs text-slate-500 mt-1">
            {category === 'all'
              ? 'Actions taken in this workspace will appear here.'
              : `No ${category} activities found.`}
          </p>
        </div>
      )}

      {!activitiesQuery.isLoading && !activitiesQuery.isError && activities.length > 0 && (
        <div className="relative divide-y divide-slate-100 border-y border-slate-200">
          {activities.map((item) => {
            const actor = getActorInfo(item.actor);
            const canLinkProject = Boolean(item.project) && item.action !== 'project.deleted';
            const canLinkTask =
              Boolean(item.task) &&
              item.action !== 'task.deleted' &&
              item.action !== 'project.deleted';

            return (
              <div
                key={item.id}
                className="px-2 py-3.5 hover:bg-slate-50/70 transition-colors flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 p-1.5 rounded-lg bg-slate-100 shrink-0">
                    <ActivityIcon action={item.action} />
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Avatar name={actor.name} email={actor.email} size="xs" />
                      <span className="text-sm font-medium text-slate-900">{actor.name}</span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs text-slate-500">
                        {formatRelativeTime(item.createdAt, nowMs)}
                      </span>
                    </div>

                    <p className="text-sm text-slate-600">{item.description}</p>

                    {(canLinkProject || canLinkTask) && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {canLinkProject && (
                          <Link
                            to={`/projects/${item.project}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                          >
                            <FolderKanban className="w-3 h-3" />
                            View Project
                            <ChevronRight className="w-3 h-3" />
                          </Link>
                        )}
                        {canLinkTask && (
                          <Link
                            to={`/tasks/${item.task}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                          >
                            <CheckSquare className="w-3 h-3" />
                            View Task
                            <ChevronRight className="w-3 h-3" />
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!compact && pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || activitiesQuery.isFetching}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || activitiesQuery.isFetching}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              Next
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
