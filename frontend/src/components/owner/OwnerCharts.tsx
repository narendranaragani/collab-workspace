import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Cell,
} from 'recharts';
import { CHART_COLORS } from './chartColors';
import type { Granularity, OwnerAnalytics } from '../../types/ownerAnalytics';

const AXIS = { fill: 'var(--color-slate-500)', fontSize: 12 };
const GRID = 'var(--color-slate-200)';
const TOOLTIP_STYLE = {
  background: 'var(--color-canvas)',
  border: '1px solid var(--color-slate-200)',
  borderRadius: 8,
  fontSize: 12,
  boxShadow: '0 8px 24px rgb(0 0 0 / 0.12)',
  color: 'var(--color-slate-900)',
};
const LEGEND_STYLE = { fontSize: 12, color: 'var(--color-slate-600)' };
const CURSOR = { fill: 'var(--color-slate-100)', opacity: 0.6 };

export function ChartCard({
  title,
  description,
  empty,
  className = '',
  children,
}: {
  title: string;
  description?: string;
  empty: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-5 ${className}`}>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      <div className="mt-4 h-64">
        {empty ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-400">
            No data for this selection
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

const periodLabel = (date: string, granularity: Granularity): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    timeZone: 'UTC',
    month: 'short',
    ...(granularity === 'month' ? { year: '2-digit' } : { day: 'numeric' }),
  });

const truncate = (text: string, max = 14) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

const STATUS_META = {
  todo: { label: 'Pending', color: CHART_COLORS.todo },
  in_progress: { label: 'In progress', color: CHART_COLORS.inProgress },
  done: { label: 'Completed', color: CHART_COLORS.done },
} as const;

export function OwnerCharts({ data }: { data: OwnerAnalytics }) {
  const { granularity } = data.filters;
  const timeline = data.timeline.map((p) => ({ ...p, label: periodLabel(p.date, granularity) }));
  const hasTimeline = timeline.some((p) => p.completed > 0 || p.created > 0);

  const status = data.statusDistribution.map((s) => ({
    name: STATUS_META[s.status].label,
    value: s.count,
    color: STATUS_META[s.status].color,
  }));
  const totalTasks = status.reduce((n, s) => n + s.value, 0);

  const projectRows = [...data.projects]
    .filter((p) => p.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 10)
    .map((p) => ({
      name: truncate(p.name, 16),
      full: `${p.name} · ${p.workspaceName}`,
      Completed: p.done,
      'In progress': p.inProgress,
      Pending: p.pending,
    }));

  const teamRows = data.team
    .filter((m) => m.assigned > 0)
    .slice(0, 10)
    .map((m) => ({ name: truncate(m.name, 12), full: m.name, Assigned: m.assigned, Completed: m.completed }));

  const workspaceRows = data.workspaces.map((w) => ({
    name: truncate(w.name, 14),
    full: w.name,
    Projects: w.projects,
    Tasks: w.total,
    'Completion %': w.completionPercent,
  }));

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <ChartCard
        title="Tasks completed"
        description={`Completed per ${granularity}, by completion date`}
        empty={!hasTimeline}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={timeline} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={16} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip contentStyle={TOOLTIP_STYLE} cursor={CURSOR} />
            <Bar dataKey="completed" name="Completed" fill={CHART_COLORS.done} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Task status distribution" description="Current status of tasks in scope" empty={totalTasks === 0}>
        <div className="relative h-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={status}
                dataKey="value"
                nameKey="name"
                innerRadius="58%"
                outerRadius="82%"
                paddingAngle={2}
                stroke="none"
              >
                {status.map((s) => (
                  <Cell key={s.name} fill={s.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend iconType="circle" wrapperStyle={LEGEND_STYLE} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-6">
            <span className="text-2xl font-semibold tabular-nums text-slate-900">{totalTasks}</span>
            <span className="text-xs text-slate-500">tasks</span>
          </div>
        </div>
      </ChartCard>

      <ChartCard
        title="Project progress"
        description="Tasks per project by status (top 10 by size)"
        empty={projectRows.length === 0}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={projectRows} layout="vertical" margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
            <CartesianGrid stroke={GRID} horizontal={false} />
            <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
            <YAxis type="category" dataKey="name" tick={AXIS} tickLine={false} axisLine={false} width={96} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              cursor={CURSOR}
              labelFormatter={(_label, payload) => payload?.[0]?.payload?.full ?? _label}
            />
            <Legend iconType="circle" wrapperStyle={LEGEND_STYLE} />
            <Bar dataKey="Completed" stackId="a" fill={CHART_COLORS.done} />
            <Bar dataKey="In progress" stackId="a" fill={CHART_COLORS.inProgress} />
            <Bar dataKey="Pending" stackId="a" fill={CHART_COLORS.todo} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Productivity trend"
        description={`Tasks created vs completed per ${granularity}`}
        empty={!hasTimeline}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={timeline} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={16} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend iconType="circle" wrapperStyle={LEGEND_STYLE} />
            <Line type="monotone" dataKey="created" name="Created" stroke={CHART_COLORS.created} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
            <Line type="monotone" dataKey="completed" name="Completed" stroke={CHART_COLORS.done} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Team performance"
        description="Tasks assigned vs completed per member"
        empty={teamRows.length === 0}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={teamRows} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={false} interval={0} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              cursor={CURSOR}
              labelFormatter={(_label, payload) => payload?.[0]?.payload?.full ?? _label}
            />
            <Legend iconType="circle" wrapperStyle={LEGEND_STYLE} />
            <Bar dataKey="Assigned" fill={CHART_COLORS.assigned} radius={[4, 4, 0, 0]} />
            <Bar dataKey="Completed" fill={CHART_COLORS.done} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Workspace comparison"
        description="Projects and tasks (bars) with completion rate (line)"
        empty={workspaceRows.length === 0}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={workspaceRows} margin={{ top: 4, right: 0, left: -16, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={false} interval={0} />
            <YAxis yAxisId="count" tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
            <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} unit="%" tick={AXIS} tickLine={false} axisLine={false} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              cursor={CURSOR}
              labelFormatter={(_label, payload) => payload?.[0]?.payload?.full ?? _label}
            />
            <Legend iconType="circle" wrapperStyle={LEGEND_STYLE} />
            <Bar yAxisId="count" dataKey="Projects" fill={CHART_COLORS.projects} radius={[4, 4, 0, 0]} />
            <Bar yAxisId="count" dataKey="Tasks" fill={CHART_COLORS.assigned} radius={[4, 4, 0, 0]} />
            <Line yAxisId="pct" type="monotone" dataKey="Completion %" stroke={CHART_COLORS.done} strokeWidth={2} dot={{ r: 3 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}
