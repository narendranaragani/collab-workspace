import { AlertCircle, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { OwnerCharts } from '../components/owner/OwnerCharts';
import {
  Deadlines,
  KpiGrid,
  NeedsAttention,
  RecentActivity,
  TeamInsights,
  WorkspaceProjects,
} from '../components/owner/OwnerSections';
import { useOwnerAnalytics } from '../hooks/useOwnerAnalytics';
import { useWorkspaces } from '../hooks/useWorkspaces';
import { useAppSelector } from '../store/hooks';
import type { Granularity, OwnerFilters, RangePreset } from '../types/ownerAnalytics';

const toDay = (offsetDays: number): string =>
  new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

const RANGES: Array<{ key: RangePreset; label: string }> = [
  { key: 'all', label: 'All time' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'custom', label: 'Custom' },
];

const SELECT =
  'rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none';

function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-4" role="status" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl border border-slate-200 bg-slate-50" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-80 rounded-xl border border-slate-200 bg-slate-50" />
        ))}
      </div>
    </div>
  );
}

export function OwnerDashboardPage() {
  const user = useAppSelector((state) => state.auth.user);
  const workspacesQuery = useWorkspaces();
  const ownsWorkspace = (workspacesQuery.data?.data.workspaces ?? []).some(
    (w) => w.owner === user?.id
  );

  const [filters, setFilters] = useState<OwnerFilters>(() => ({
    range: 'all',
    from: toDay(-30),
    to: toDay(0),
    workspaceId: '',
    projectId: '',
    granularity: 'week',
  }));

  const customInvalid =
    filters.range === 'custom' && (!filters.from || !filters.to || filters.from > filters.to);

  // Only owners are allowed to call this; the server enforces it regardless of this check.
  const analytics = useOwnerAnalytics(
    filters,
    !workspacesQuery.isLoading && ownsWorkspace && !customInvalid
  );
  const data = analytics.data?.data;

  const projectOptions = useMemo(
    () =>
      (data?.filters.projectOptions ?? []).filter(
        (p) => !filters.workspaceId || p.workspaceId === filters.workspaceId
      ),
    [data, filters.workspaceId]
  );

  const update = (patch: Partial<OwnerFilters>) => setFilters((prev) => ({ ...prev, ...patch }));

  const notOwner =
    (!workspacesQuery.isLoading && !ownsWorkspace) ||
    (analytics.isError && analytics.error.status === 403);

  return (
    <AppLayout
      title="Owner Dashboard"
      subtitle="Analytics across every workspace you own"
      actions={
        <button
          type="button"
          onClick={() => void analytics.refetch()}
          disabled={analytics.isFetching || notOwner}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${analytics.isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      }
    >
      {notOwner ? (
        <div className="mx-auto max-w-md py-16 text-center">
          <ShieldAlert className="mx-auto h-9 w-9 text-amber-500" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">Owner access only</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            The global dashboard is available to people who own at least one workspace. Create a workspace to get started.
          </p>
          <Link to="/workspaces" className="mt-4 inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            Go to workspaces
          </Link>
        </div>
      ) : (
        <div className="space-y-4 pb-6">
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
            <div role="group" aria-label="Date range" className="inline-flex rounded-lg border border-slate-200 p-0.5">
              {RANGES.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  aria-pressed={filters.range === r.key}
                  onClick={() => update({ range: r.key })}
                  className={`rounded-md px-3 py-1 text-sm font-medium ${
                    filters.range === r.key ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {filters.range === 'custom' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label="From date"
                  value={filters.from}
                  max={filters.to || undefined}
                  onChange={(e) => update({ from: e.target.value })}
                  className={SELECT}
                />
                <span className="text-slate-400">–</span>
                <input
                  type="date"
                  aria-label="To date"
                  value={filters.to}
                  min={filters.from || undefined}
                  onChange={(e) => update({ to: e.target.value })}
                  className={SELECT}
                />
              </div>
            )}

            <select
              aria-label="Workspace"
              value={filters.workspaceId}
              onChange={(e) => update({ workspaceId: e.target.value, projectId: '' })}
              className={SELECT}
            >
              <option value="">All workspaces</option>
              {(data?.filters.workspaceOptions ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Project"
              value={filters.projectId}
              onChange={(e) => update({ projectId: e.target.value })}
              className={SELECT}
            >
              <option value="">All projects</option>
              {projectOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <div role="group" aria-label="Chart interval" className="ml-auto inline-flex rounded-lg border border-slate-200 p-0.5">
              {(['week', 'month'] as Granularity[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={filters.granularity === g}
                  onClick={() => update({ granularity: g })}
                  className={`rounded-md px-3 py-1 text-sm font-medium capitalize ${
                    filters.granularity === g ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {g === 'week' ? 'Weekly' : 'Monthly'}
                </button>
              ))}
            </div>
            {analytics.isFetching && data && <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-label="Updating" />}
          </div>

          {customInvalid && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800" role="alert">
              Choose a valid date range: the start date must be on or before the end date.
            </p>
          )}

          {analytics.isError && !notOwner && (
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="flex-1">
                <p className="font-medium">Couldn’t load analytics</p>
                <p className="mt-0.5">{analytics.error.message}</p>
              </div>
              <button type="button" onClick={() => void analytics.refetch()} className="font-semibold underline">
                Retry
              </button>
            </div>
          )}

          {!data && !analytics.isError && (workspacesQuery.isLoading || analytics.isLoading) && <DashboardSkeleton />}

          {data && (
            <div className={`space-y-4 transition-opacity ${analytics.isFetching ? 'opacity-70' : ''}`}>
              {data.kpis.tasks === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
                  No tasks match this selection. Widen the date range or filters, or add tasks to your projects to see analytics.
                </div>
              )}
              <KpiGrid kpis={data.kpis} />
              <OwnerCharts data={data} />
              <WorkspaceProjects data={data} />
              <TeamInsights team={data.team} />
              <Deadlines data={data} />
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <NeedsAttention attention={data.attention} />
                <RecentActivity items={data.recentActivity} />
              </div>
              <p className="text-right text-[11px] text-slate-400">
                Updated {new Date(data.generatedAt).toLocaleTimeString()} · KPIs cover tasks created in the selected range; charts use completion and creation dates.
              </p>
            </div>
          )}
        </div>
      )}
    </AppLayout>
  );
}
