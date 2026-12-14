import { PipelineStage, Types } from 'mongoose';
import { Activity } from '../models/Activity';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { User } from '../models/User';
import { Workspace, WorkspaceRole } from '../models/Workspace';
import { AppError } from '../utils/AppError';
import { assertValidObjectId } from '../utils/validation';

/* ------------------------------------------------------------------ types */

export type RangePreset = 'all' | '7d' | '30d' | 'custom';
export type Granularity = 'week' | 'month';

export interface OwnerAnalyticsQuery {
  range?: unknown;
  from?: unknown;
  to?: unknown;
  workspaceId?: unknown;
  projectId?: unknown;
  granularity?: unknown;
}

interface Counters {
  total: number;
  done: number;
  inProgress: number;
  pending: number;
  overdue: number;
}

const pct = (done: number, total: number): number => (total > 0 ? Math.round((done / total) * 100) : 0);

const DAY_MS = 86_400_000;
const MAX_BUCKETS = 60;

/* ---------------------------------------------------------------- helpers */

const parseDay = (value: unknown, label: string): Date => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AppError(`${label} must be a date in YYYY-MM-DD format`, 400);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) throw new AppError(`${label} is not a valid date`, 400);
  return date;
};

const resolveRange = (
  query: OwnerAnalyticsQuery,
  now: Date
): { preset: RangePreset; from: Date | null; to: Date } => {
  const preset = (query.range ?? 'all') as string;
  if (preset === 'all') return { preset: 'all', from: null, to: now };
  if (preset === '7d') return { preset, from: new Date(now.getTime() - 7 * DAY_MS), to: now };
  if (preset === '30d') return { preset, from: new Date(now.getTime() - 30 * DAY_MS), to: now };
  if (preset === 'custom') {
    const from = parseDay(query.from, 'from');
    const to = new Date(parseDay(query.to, 'to').getTime() + DAY_MS - 1); // inclusive end of day
    if (from > to) throw new AppError('The start date must be before the end date', 400);
    if (to.getTime() - from.getTime() > 5 * 366 * DAY_MS) {
      throw new AppError('The date range cannot exceed 5 years', 400);
    }
    return { preset, from, to };
  }
  throw new AppError('range must be one of all, 7d, 30d, custom', 400);
};

const bucketStart = (date: Date, unit: Granularity): Date => {
  if (unit === 'month') return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  const day = (date.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day));
};

const nextBucket = (date: Date, unit: Granularity): Date =>
  unit === 'month'
    ? new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1))
    : new Date(date.getTime() + 7 * DAY_MS);

const overdueExpr = (now: Date) => ({
  $and: [
    { $ne: ['$status', 'done'] },
    { $ne: [{ $ifNull: ['$dueDate', null] }, null] },
    { $lt: ['$dueDate', now] },
  ],
});

const counterGroup = (now: Date) => ({
  total: { $sum: 1 },
  done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
  inProgress: { $sum: { $cond: [{ $in: ['$status', ['in_progress', 'review']] }, 1, 0] } },
  pending: { $sum: { $cond: [{ $eq: ['$status', 'todo'] }, 1, 0] } },
  overdue: { $sum: { $cond: [overdueExpr(now), 1, 0] } },
});

const emptyCounters = (): Counters => ({ total: 0, done: 0, inProgress: 0, pending: 0, overdue: 0 });
const toCounters = (row?: Partial<Counters>): Counters => ({ ...emptyCounters(), ...(row ?? {}) });

/* ---------------------------------------------------------------- service */

export const getOwnerAnalytics = async (userId: string, query: OwnerAnalyticsQuery) => {
  const now = new Date();
  const { preset, from, to } = resolveRange(query, now);

  // Scope is derived from the database: only workspaces this user owns. Nothing from the client is trusted.
  const owned = await Workspace.find({
    $or: [{ owner: userId }, { members: { $elemMatch: { user: userId, role: 'owner' } } }],
  })
    .select('name members createdAt')
    .lean();

  if (owned.length === 0) {
    throw new AppError('Global analytics are available to workspace owners only', 403);
  }

  const ownedIds = owned.map((w) => w._id);
  const ownedIdStrings = new Set(ownedIds.map(String));

  let selectedWorkspaceId: string | null = null;
  if (query.workspaceId !== undefined && query.workspaceId !== '' && query.workspaceId !== 'all') {
    if (typeof query.workspaceId !== 'string') throw new AppError('Invalid workspace ID', 400);
    assertValidObjectId(query.workspaceId, 'workspace ID');
    if (!ownedIdStrings.has(query.workspaceId)) {
      throw new AppError('You do not own this workspace', 403);
    }
    selectedWorkspaceId = query.workspaceId;
  }

  // One query for every project of every owned workspace; scoping is then done in memory.
  const allProjects = await Project.find({ workspace: { $in: ownedIds } })
    .select('name workspace status dueDate')
    .lean();

  let selectedProjectId: string | null = null;
  if (query.projectId !== undefined && query.projectId !== '' && query.projectId !== 'all') {
    if (typeof query.projectId !== 'string') throw new AppError('Invalid project ID', 400);
    assertValidObjectId(query.projectId, 'project ID');
    const project = allProjects.find((p) => p._id.toString() === query.projectId);
    if (!project) throw new AppError('Project not found in your workspaces', 404);
    if (selectedWorkspaceId && project.workspace.toString() !== selectedWorkspaceId) {
      throw new AppError('Project does not belong to the selected workspace', 400);
    }
    selectedProjectId = query.projectId;
  }

  const scopeWorkspaces = selectedWorkspaceId
    ? owned.filter((w) => w._id.toString() === selectedWorkspaceId)
    : owned;
  const scopeWorkspaceIds = scopeWorkspaces.map((w) => w._id);
  const scopeProjects = allProjects.filter(
    (p) =>
      scopeWorkspaceIds.some((id) => id.equals(p.workspace)) &&
      (!selectedProjectId || p._id.toString() === selectedProjectId)
  );

  const baseMatch: Record<string, unknown> = { workspace: { $in: scopeWorkspaceIds } };
  if (selectedProjectId) baseMatch.project = new Types.ObjectId(selectedProjectId);

  // KPIs and breakdowns cover tasks created in the selected range; time series use event dates.
  const snapshotMatch: Record<string, unknown> = { ...baseMatch };
  if (from) snapshotMatch.createdAt = { $gte: from, $lte: to };

  const completionDate = { $ifNull: ['$completedAt', '$updatedAt'] };
  const taskCard = {
    _id: 1,
    title: 1,
    status: 1,
    priority: 1,
    dueDate: 1,
    project: 1,
    workspace: 1,
    assignedTo: 1,
    blockerNote: 1,
  };

  const snapshotPipeline: PipelineStage[] = [
    { $match: snapshotMatch },
    {
      $facet: {
        overall: [{ $group: { _id: null, ...counterGroup(now) } }],
        byProject: [{ $group: { _id: '$project', ...counterGroup(now) } }],
        byWorkspace: [{ $group: { _id: '$workspace', ...counterGroup(now) } }],
        byAssignee: [
          { $match: { assignedTo: { $ne: null } } },
          { $group: { _id: '$assignedTo', ...counterGroup(now) } },
        ],
        upcoming: [
          { $match: { status: { $ne: 'done' }, dueDate: { $gte: now } } },
          { $sort: { dueDate: 1 } },
          { $limit: 8 },
          { $project: taskCard },
        ],
        overdueTasks: [
          { $match: { status: { $ne: 'done' }, dueDate: { $lt: now } } },
          { $sort: { dueDate: 1 } },
          { $limit: 8 },
          { $project: taskCard },
        ],
        blocked: [
          { $match: { status: { $ne: 'done' }, blockerNote: { $nin: ['', null] } } },
          { $sort: { updatedAt: -1 } },
          { $limit: 6 },
          { $project: taskCard },
        ],
      },
    },
  ];

  const completedMatch: Record<string, unknown> = { ...baseMatch, status: 'done' };
  const completedPipeline = (unit: Granularity): PipelineStage[] => [
    { $match: completedMatch },
    { $addFields: { completionDate: completionDate } },
    ...(from ? [{ $match: { completionDate: { $gte: from, $lte: to } } } as PipelineStage] : []),
    {
      $group: {
        _id: { $dateTrunc: { date: '$completionDate', unit, startOfWeek: 'monday', timezone: 'UTC' } },
        count: { $sum: 1 },
      },
    },
  ];
  const createdPipeline = (unit: Granularity): PipelineStage[] => [
    { $match: snapshotMatch },
    {
      $group: {
        _id: { $dateTrunc: { date: '$createdAt', unit, startOfWeek: 'monday', timezone: 'UTC' } },
        count: { $sum: 1 },
      },
    },
  ];

  // Granularity: honour the request, but fall back to months if weekly buckets would be excessive.
  let granularity: Granularity = query.granularity === 'month' ? 'month' : 'week';
  const earliest = owned.reduce<Date | null>(
    (min, w) => (!min || w.createdAt < min ? w.createdAt : min),
    null
  );
  const spanStart = from ?? earliest ?? new Date(now.getTime() - 30 * DAY_MS);
  if (granularity === 'week' && (to.getTime() - spanStart.getTime()) / (7 * DAY_MS) > MAX_BUCKETS) {
    granularity = 'month';
  }

  const activityFilter: Record<string, unknown> = { workspace: { $in: scopeWorkspaceIds } };
  if (selectedProjectId) activityFilter.project = selectedProjectId;
  if (from) activityFilter.createdAt = { $gte: from, $lte: to };

  const memberIds = Array.from(
    new Set(scopeWorkspaces.flatMap((w) => w.members.map((m) => m.user.toString())))
  );

  const [snapshot, completedRows, createdRows, activities, users] = await Promise.all([
    Task.aggregate(snapshotPipeline),
    Task.aggregate(completedPipeline(granularity)),
    Task.aggregate(createdPipeline(granularity)),
    Activity.find(activityFilter)
      .sort({ createdAt: -1 })
      .limit(15)
      .populate<{ actor: { _id: Types.ObjectId; name: string } | null }>('actor', 'name')
      .lean(),
    User.find({ _id: { $in: memberIds } })
      .select('name email avatarUrl')
      .lean(),
  ]);

  const facet = snapshot[0] as Record<string, Array<Record<string, unknown>>>;
  const overall = toCounters(facet.overall[0] as Partial<Counters> | undefined);

  const mapBy = (rows: Array<Record<string, unknown>>) =>
    new Map(rows.map((r) => [String(r._id), toCounters(r as Partial<Counters>)]));
  const byProject = mapBy(facet.byProject);
  const byWorkspace = mapBy(facet.byWorkspace);
  const byAssignee = mapBy(facet.byAssignee);

  const wsName = new Map(owned.map((w) => [w._id.toString(), w.name]));
  const projectName = new Map(allProjects.map((p) => [p._id.toString(), p.name]));
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  /* ---- projects */
  const projects = scopeProjects.map((p) => {
    const c = byProject.get(p._id.toString()) ?? emptyCounters();
    return {
      id: p._id.toString(),
      name: p.name,
      workspaceId: p.workspace.toString(),
      workspaceName: wsName.get(p.workspace.toString()) ?? '',
      status: p.status,
      dueDate: p.dueDate ?? null,
      ...c,
      completionPercent: pct(c.done, c.total),
    };
  });

  /* ---- workspaces (comparison + filter options) */
  const workspaces = scopeWorkspaces.map((w) => {
    const c = byWorkspace.get(w._id.toString()) ?? emptyCounters();
    return {
      id: w._id.toString(),
      name: w.name,
      projects: scopeProjects.filter((p) => p.workspace.equals(w._id)).length,
      members: w.members.length,
      ...c,
      completionPercent: pct(c.done, c.total),
    };
  });

  /* ---- team */
  const roleMap = new Map<string, Array<{ workspaceId: string; workspaceName: string; role: WorkspaceRole }>>();
  for (const w of scopeWorkspaces) {
    for (const m of w.members) {
      const list = roleMap.get(m.user.toString()) ?? [];
      list.push({ workspaceId: w._id.toString(), workspaceName: w.name, role: m.role });
      roleMap.set(m.user.toString(), list);
    }
  }
  const team = memberIds
    .map((id) => {
      const u = userMap.get(id);
      const c = byAssignee.get(id) ?? emptyCounters();
      return {
        id,
        name: u?.name ?? 'Former member',
        email: u?.email ?? '',
        avatarUrl: u?.avatarUrl,
        roles: roleMap.get(id) ?? [],
        assigned: c.total,
        completed: c.done,
        inProgress: c.inProgress,
        pending: c.pending + c.inProgress,
        overdue: c.overdue,
        completionPercent: pct(c.done, c.total),
      };
    })
    .sort((a, b) => b.assigned - a.assigned || a.name.localeCompare(b.name));

  /* ---- time series (zero-filled so charts have a continuous axis) */
  const completedMap = new Map(completedRows.map((r) => [(r._id as Date).getTime(), r.count as number]));
  const createdMap = new Map(createdRows.map((r) => [(r._id as Date).getTime(), r.count as number]));
  const keys = [...completedMap.keys(), ...createdMap.keys()];
  const seriesStart = bucketStart(
    from ?? (keys.length ? new Date(Math.min(...keys)) : now),
    granularity
  );
  const seriesEnd = bucketStart(to < now ? to : now, granularity);
  const timeline: Array<{ date: string; completed: number; created: number }> = [];
  for (let d = seriesStart, i = 0; d <= seriesEnd && i < 400; d = nextBucket(d, granularity), i += 1) {
    timeline.push({
      date: d.toISOString().slice(0, 10),
      completed: completedMap.get(d.getTime()) ?? 0,
      created: createdMap.get(d.getTime()) ?? 0,
    });
  }

  /* ---- task lists */
  const toTaskDto = (t: Record<string, unknown>) => {
    const assignee = t.assignedTo ? userMap.get(String(t.assignedTo)) : undefined;
    return {
      id: String(t._id),
      title: t.title as string,
      status: t.status as string,
      priority: t.priority as string,
      dueDate: (t.dueDate as Date | null) ?? null,
      projectId: String(t.project),
      projectName: projectName.get(String(t.project)) ?? '',
      workspaceId: String(t.workspace),
      workspaceName: wsName.get(String(t.workspace)) ?? '',
      assignee: assignee ? { id: assignee._id.toString(), name: assignee.name } : null,
      blockerNote: (t.blockerNote as string) || '',
    };
  };

  /* ---- attention: projects that need a look */
  const attentionProjects = projects
    .map((p) => {
      const reasons: string[] = [];
      if (p.overdue > 0) reasons.push(`${p.overdue} overdue task${p.overdue === 1 ? '' : 's'}`);
      const pastDue =
        p.dueDate &&
        new Date(p.dueDate) < now &&
        !['completed', 'archived'].includes(p.status) &&
        p.done < p.total;
      if (pastDue) reasons.push('Past its due date');
      if (p.status === 'on_hold' && p.total - p.done > 0) reasons.push('On hold with open work');
      return { ...p, reasons, severity: pastDue || p.overdue >= 3 ? 'high' : 'medium' };
    })
    .filter((p) => p.reasons.length > 0)
    .sort((a, b) => b.overdue - a.overdue)
    .slice(0, 6);

  return {
    generatedAt: now,
    filters: {
      range: preset,
      from,
      to,
      granularity,
      workspaceId: selectedWorkspaceId,
      projectId: selectedProjectId,
      // Always all owned workspaces/projects so the UI can offer every choice.
      workspaceOptions: owned.map((w) => ({ id: w._id.toString(), name: w.name })),
      projectOptions: allProjects.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        workspaceId: p.workspace.toString(),
      })),
    },
    kpis: {
      workspaces: scopeWorkspaces.length,
      projects: scopeProjects.length,
      members: memberIds.length,
      tasks: overall.total,
      completed: overall.done,
      inProgress: overall.inProgress,
      pending: overall.pending,
      overdue: overall.overdue,
      completionPercent: pct(overall.done, overall.total),
    },
    statusDistribution: [
      { status: 'todo', count: overall.pending },
      { status: 'in_progress', count: overall.inProgress },
      { status: 'done', count: overall.done },
    ],
    timeline,
    projects,
    workspaces,
    team,
    upcomingDeadlines: facet.upcoming.map(toTaskDto),
    overdueTasks: facet.overdueTasks.map(toTaskDto),
    attention: {
      projects: attentionProjects,
      blockedTasks: facet.blocked.map(toTaskDto),
    },
    recentActivity: activities.map((a) => ({
      id: a._id.toString(),
      action: a.action,
      description: a.description,
      actor: a.actor && 'name' in a.actor ? a.actor.name : 'Former member',
      workspaceId: a.workspace.toString(),
      workspaceName: wsName.get(a.workspace.toString()) ?? '',
      projectId: a.project ? a.project.toString() : null,
      createdAt: a.createdAt,
    })),
  };
};
