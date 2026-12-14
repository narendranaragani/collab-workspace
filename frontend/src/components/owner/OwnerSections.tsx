import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  FolderKanban,
  Layers,
  ListChecks,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { OwnerAnalytics, OwnerProject, OwnerTask } from '../../types/ownerAnalytics';
import { formatRelativeTime } from '../../utils/time';
import { Avatar } from '../ui/Avatar';
import { ProjectStatusBadge } from '../ui/ProjectStatusBadge';
import { RoleBadge } from '../ui/RoleBadge';
import { CHART_COLORS } from './chartColors';

/* ------------------------------------------------------------------ KPIs */

function KpiCard({
  label,
  value,
  icon: Icon,
  tone,
  hint,
}: {
  label: string;
  value: number | string;
  icon: LucideIcon;
  tone: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <span className={`rounded-lg p-1.5 ${tone}`}>
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function KpiGrid({ kpis }: { kpis: OwnerAnalytics['kpis'] }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Workspaces" value={kpis.workspaces} icon={Layers} tone="bg-indigo-50 text-indigo-600" />
        <KpiCard label="Projects" value={kpis.projects} icon={FolderKanban} tone="bg-violet-50 text-violet-600" />
        <KpiCard label="Team members" value={kpis.members} icon={Users} tone="bg-sky-50 text-sky-600" hint="Unique across workspaces" />
        <KpiCard label="Total tasks" value={kpis.tasks} icon={ListChecks} tone="bg-slate-100 text-slate-600" />
        <KpiCard label="Completed" value={kpis.completed} icon={CheckCircle2} tone="bg-emerald-50 text-emerald-600" />
        <KpiCard label="In progress" value={kpis.inProgress} icon={Clock} tone="bg-amber-50 text-amber-600" hint="Includes in review" />
        <KpiCard label="Pending" value={kpis.pending} icon={ListChecks} tone="bg-slate-100 text-slate-600" hint="Not started" />
        <KpiCard label="Overdue" value={kpis.overdue} icon={AlertTriangle} tone="bg-red-50 text-red-600" hint="Open past due date" />
      </div>
      <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-medium text-slate-900">Overall completion</p>
          <p className="text-2xl font-semibold tabular-nums text-slate-900">{kpis.completionPercent}%</p>
        </div>
        <div
          className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={kpis.completionPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Overall completion"
        >
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${kpis.completionPercent}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-slate-500">
          {kpis.completed} of {kpis.tasks} tasks completed
        </p>
      </div>
    </>
  );
}

/* --------------------------------------------------------------- helpers */

function Panel({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="px-5 py-8 text-center text-sm text-slate-400">{children}</p>
);

function ProgressBar({ done, inProgress, total }: { done: number; inProgress: number; total: number }) {
  const donePct = total ? (done / total) * 100 : 0;
  const progPct = total ? (inProgress / total) * 100 : 0;
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
      <div style={{ width: `${donePct}%`, background: CHART_COLORS.done }} />
      <div style={{ width: `${progPct}%`, background: CHART_COLORS.inProgress }} />
    </div>
  );
}

const dueLabel = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'No due date';

/* ------------------------------------------ workspaces & projects section */

export function WorkspaceProjects({ data }: { data: OwnerAnalytics }) {
  const byWorkspace = data.workspaces.map((w) => ({
    workspace: w,
    projects: data.projects.filter((p) => p.workspaceId === w.id),
  }));

  return (
    <Panel title="Workspaces & projects" description="Your workspaces with project progress, grouped">
      {byWorkspace.length === 0 ? (
        <Empty>No workspaces in this selection.</Empty>
      ) : (
        <div className="divide-y divide-slate-100">
          {byWorkspace.map(({ workspace: w, projects }) => (
            <div key={w.id} className="px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <Link to={`/workspaces/${w.id}`} className="text-sm font-semibold text-slate-900 hover:text-blue-700">
                    {w.name}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {w.projects} {w.projects === 1 ? 'project' : 'projects'} · {w.members} {w.members === 1 ? 'member' : 'members'} · {w.total} {w.total === 1 ? 'task' : 'tasks'} · {w.completionPercent}% complete
                    {w.overdue > 0 && <span className="text-red-600"> · {w.overdue} overdue</span>}
                  </p>
                </div>
                <Link
                  to={`/workspaces/${w.id}/projects`}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  All projects →
                </Link>
              </div>

              {projects.length === 0 ? (
                <p className="mt-3 text-xs text-slate-400">No projects yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-50 rounded-lg border border-slate-100">
                  {projects.map((p) => (
                    <li key={p.id}>
                      <Link
                        to={`/projects/${p.id}`}
                        className="grid grid-cols-1 items-center gap-2 px-3 py-2.5 hover:bg-slate-50 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_auto]"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-medium text-slate-800">{p.name}</span>
                          <ProjectStatusBadge status={p.status} />
                        </span>
                        <span className="min-w-0">
                          <ProgressBar done={p.done} inProgress={p.inProgress} total={p.total} />
                          <span className="mt-1 block text-[11px] text-slate-500">
                            {p.done}/{p.total} done · {p.completionPercent}%
                          </span>
                        </span>
                        <span className="flex items-center gap-2 text-xs text-slate-500">
                          {p.overdue > 0 && (
                            <span className="rounded-full bg-red-50 px-2 py-0.5 font-medium text-red-700">
                              {p.overdue} overdue
                            </span>
                          )}
                          <span>{p.dueDate ? `Due ${dueLabel(p.dueDate)}` : 'No due date'}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ team */

export function TeamInsights({ team }: { team: OwnerAnalytics['team'] }) {
  return (
    <Panel title="Team insights" description="Assignments and completions per member">
      {team.length === 0 ? (
        <Empty>No team members in this selection.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr className="border-b border-slate-100">
                <th className="px-5 py-2 font-medium">Member</th>
                <th className="px-3 py-2 font-medium">Role</th>
                <th className="px-3 py-2 text-right font-medium">Assigned</th>
                <th className="px-3 py-2 text-right font-medium">Completed</th>
                <th className="px-3 py-2 text-right font-medium">Pending</th>
                <th className="px-3 py-2 text-right font-medium">Overdue</th>
                <th className="w-32 px-5 py-2 font-medium">Completion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {team.map((m) => {
                const roles = Array.from(new Set(m.roles.map((r) => r.role)));
                return (
                  <tr key={m.id}>
                    <td className="px-5 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={m.name} email={m.email} src={m.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">{m.name}</p>
                          <p className="truncate text-xs text-slate-500">{m.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {roles.map((r) => (
                          <RoleBadge key={r} role={r} />
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{m.assigned}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">{m.completed}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{m.pending}</td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${m.overdue ? 'font-semibold text-red-600' : 'text-slate-400'}`}>
                      {m.overdue}
                    </td>
                    <td className="px-5 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${m.completionPercent}%` }} />
                        </div>
                        <span className="w-9 text-right text-xs tabular-nums text-slate-500">{m.completionPercent}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------ deadlines & attention */

function TaskRow({ task, overdue }: { task: OwnerTask; overdue?: boolean }) {
  return (
    <li>
      <Link to={`/tasks/${task.id}`} className="flex items-start gap-3 px-5 py-2.5 hover:bg-slate-50">
        <CalendarClock className={`mt-0.5 h-4 w-4 shrink-0 ${overdue ? 'text-red-500' : 'text-slate-400'}`} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-slate-800">{task.title}</span>
          <span className="block truncate text-xs text-slate-500">
            {task.workspaceName} · {task.projectName}
            {task.assignee ? ` · ${task.assignee.name}` : ' · Unassigned'}
          </span>
        </span>
        <span className={`shrink-0 text-xs font-medium ${overdue ? 'text-red-600' : 'text-slate-500'}`}>
          {dueLabel(task.dueDate)}
        </span>
      </Link>
    </li>
  );
}

export function Deadlines({ data }: { data: OwnerAnalytics }) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Panel title="Upcoming deadlines" description="Next open tasks due">
        {data.upcomingDeadlines.length === 0 ? (
          <Empty>No upcoming deadlines.</Empty>
        ) : (
          <ul className="divide-y divide-slate-50 py-1">
            {data.upcomingDeadlines.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Overdue tasks" description="Open tasks past their due date">
        {data.overdueTasks.length === 0 ? (
          <Empty>Nothing is overdue. 🎉</Empty>
        ) : (
          <ul className="divide-y divide-slate-50 py-1">
            {data.overdueTasks.map((t) => (
              <TaskRow key={t.id} task={t} overdue />
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

export function NeedsAttention({ attention }: { attention: OwnerAnalytics['attention'] }) {
  const empty = attention.projects.length === 0 && attention.blockedTasks.length === 0;
  return (
    <Panel title="Needs attention" description="Projects and tasks at risk">
      {empty ? (
        <Empty>Everything looks healthy.</Empty>
      ) : (
        <ul className="divide-y divide-slate-50 py-1">
          {attention.projects.map((p: OwnerProject & { reasons: string[]; severity: string }) => (
            <li key={p.id}>
              <Link to={`/projects/${p.id}`} className="flex items-start gap-3 px-5 py-2.5 hover:bg-slate-50">
                <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${p.severity === 'high' ? 'text-red-500' : 'text-amber-500'}`} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-800">
                    {p.name} <span className="font-normal text-slate-400">· {p.workspaceName}</span>
                  </span>
                  <span className="block text-xs text-slate-500">{p.reasons.join(' · ')}</span>
                </span>
              </Link>
            </li>
          ))}
          {attention.blockedTasks.map((t) => (
            <li key={t.id}>
              <Link to={`/tasks/${t.id}`} className="flex items-start gap-3 px-5 py-2.5 hover:bg-slate-50">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-800">
                    Blocked: {t.title}
                  </span>
                  <span className="block truncate text-xs text-slate-500">{t.blockerNote}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function RecentActivity({ items }: { items: OwnerAnalytics['recentActivity'] }) {
  const [nowMs] = useState(() => Date.now());
  return (
    <Panel title="Recent activity" description="Across your workspaces">
      {items.length === 0 ? (
        <Empty>No activity in this period.</Empty>
      ) : (
        <ul className="divide-y divide-slate-50 py-1">
          {items.map((a) => (
            <li key={a.id}>
              <Link
                to={a.projectId ? `/projects/${a.projectId}` : `/workspaces/${a.workspaceId}/activity`}
                className="flex items-start gap-2.5 px-5 py-2.5 hover:bg-slate-50"
              >
                <Avatar name={a.actor} size="xs" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs leading-snug text-slate-700">
                    <span className="font-medium text-slate-900">{a.actor}</span> — {a.description}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {a.workspaceName} · {formatRelativeTime(a.createdAt, nowMs)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
