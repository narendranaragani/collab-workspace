import {
  AlertCircle,
  ArrowUpDown,
  Filter,
  FolderKanban,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { ProjectCard } from '../components/project/ProjectCard';
import { ProjectFormModal } from '../components/project/ProjectFormModal';
import { ProjectListTable } from '../components/project/ProjectListTable';
import { Avatar } from '../components/ui/Avatar';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/toastContext';
import { useDeleteProject, useWorkspaceProjects } from '../hooks/useProjects';
import { useWorkspace } from '../hooks/useWorkspaces';
import { useWorkspaceTasks } from '../hooks/useWorkspaceTasks';
import { useAppSelector } from '../store/hooks';
import type { Project, ProjectStatus } from '../types/project';
import { getProjectParticipants, getProjectProgress } from '../utils/projectMetrics';

type ProjectTabKey = 'all' | 'active' | 'on_hold' | 'completed';
type ProjectExtraFilter = 'all' | 'planning' | 'archived' | 'overdue' | 'due_soon' | 'has_due';
type ProjectSortKey = 'newest' | 'name_asc' | 'due_soon' | 'progress_desc';
type ViewMode = 'grid' | 'list';

export function ProjectsPage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const currentUser = useAppSelector((state) => state.auth.user);
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<ProjectTabKey>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('all');
  const [extraFilter, setExtraFilter] = useState<ProjectExtraFilter>('all');
  const [sortBy, setSortBy] = useState<ProjectSortKey>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));

  const [createOpen, setCreateOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);

  const workspaceQuery = useWorkspace(workspaceId);
  const workspace = workspaceQuery.data?.data.workspace;

  // Always fetch full list for accurate tab counts + task progress calculation
  const allProjectsQuery = useWorkspaceProjects(workspaceId, 'all');
  const tabStatusQuery = useWorkspaceProjects(
    workspaceId,
    activeTab === 'all' ? 'all' : (activeTab as ProjectStatus)
  );

  const deleteMutation = useDeleteProject(workspaceId);

  const allProjects = useMemo(
    () => allProjectsQuery.data?.data.projects ?? [],
    [allProjectsQuery.data]
  );

  const tabProjects = useMemo(() => {
    if (activeTab === 'all') {
      return allProjects;
    }
    return tabStatusQuery.data?.data.projects ?? [];
  }, [activeTab, allProjects, tabStatusQuery.data]);

  const {
    tasksByProject,
    isLoading: tasksLoading,
  } = useWorkspaceTasks(allProjects);

  const currentMemberRole = workspace?.members.find(
    (member) => member.user === currentUser?.id
  )?.role;
  const canManageProjects = currentMemberRole === 'owner' || currentMemberRole === 'admin';
  const workspaceMembers = useMemo(() => workspace?.members ?? [], [workspace?.members]);

  const tabCounts = useMemo(() => {
    let started = 0;
    let onHold = 0;
    let completed = 0;
    for (const project of allProjects) {
      if (project.status === 'active') started += 1;
      else if (project.status === 'on_hold') onHold += 1;
      else if (project.status === 'completed') completed += 1;
    }
    return {
      all: allProjects.length,
      active: started,
      on_hold: onHold,
      completed,
    };
  }, [allProjects]);

  const filteredAndSortedProjects = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    const sevenDaysLaterIso = new Date(Date.parse(`${todayIso}T00:00:00Z`) + 7 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const filtered = tabProjects.filter((project) => {
      if (normalizedSearch) {
        const nameMatch = project.name.toLowerCase().includes(normalizedSearch);
        const descMatch = project.description.toLowerCase().includes(normalizedSearch);
        if (!nameMatch && !descMatch) {
          return false;
        }
      }

      if (selectedMemberId !== 'all') {
        const projectTasks = tasksByProject[project.id] ?? [];
        const participants = getProjectParticipants(project, projectTasks, workspaceMembers);
        if (!participants.some((m) => m.user === selectedMemberId)) {
          return false;
        }
      }

      if (extraFilter === 'planning' && project.status !== 'planning') return false;
      if (extraFilter === 'archived' && project.status !== 'archived') return false;
      if (extraFilter === 'has_due' && !project.dueDate) return false;

      if (extraFilter === 'overdue') {
        if (
          !project.dueDate ||
          project.status === 'completed' ||
          project.status === 'archived' ||
          project.dueDate.slice(0, 10) >= todayIso
        ) {
          return false;
        }
      }

      if (extraFilter === 'due_soon') {
        if (
          !project.dueDate ||
          project.status === 'completed' ||
          project.status === 'archived'
        ) {
          return false;
        }
        const dueIso = project.dueDate.slice(0, 10);
        if (dueIso < todayIso || dueIso > sevenDaysLaterIso) {
          return false;
        }
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name);
      }

      if (sortBy === 'due_soon') {
        if (!a.dueDate && !b.dueDate) return b.createdAt.localeCompare(a.createdAt);
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      }

      if (sortBy === 'progress_desc') {
        const progA = getProjectProgress(tasksByProject[a.id] ?? []).percentage;
        const progB = getProjectProgress(tasksByProject[b.id] ?? []).percentage;
        if (progB !== progA) return progB - progA;
        return b.createdAt.localeCompare(a.createdAt);
      }

      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [
    tabProjects,
    searchTerm,
    selectedMemberId,
    extraFilter,
    sortBy,
    tasksByProject,
    workspaceMembers,
    todayIso,
  ]);

  const hasActiveFilters =
    activeTab !== 'all' ||
    searchTerm.trim().length > 0 ||
    selectedMemberId !== 'all' ||
    extraFilter !== 'all';

  const clearAllFilters = () => {
    setActiveTab('all');
    setSearchTerm('');
    setSelectedMemberId('all');
    setExtraFilter('all');
  };

  const handleConfirmDelete = () => {
    if (!projectToDelete || deleteMutation.isPending) return;
    const target = projectToDelete;

    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        setProjectToDelete(null);
        showToast({ message: `Deleted project "${target.name}".`, variant: 'success' });
      },
      onError: (err) => {
        setProjectToDelete(null);
        showToast({ message: err.message, variant: 'error' });
      },
    });
  };

  const activeProjectsQuery = activeTab === 'all' ? allProjectsQuery : tabStatusQuery;
  const visibleStackMembers = workspaceMembers.slice(0, 5);
  const stackOverflowCount = workspaceMembers.length - visibleStackMembers.length;

  const tabs: Array<{ key: ProjectTabKey; label: string; count: number }> = [
    { key: 'all', label: 'All Projects', count: tabCounts.all },
    { key: 'active', label: 'Started', count: tabCounts.active },
    { key: 'on_hold', label: 'On Hold', count: tabCounts.on_hold },
    { key: 'completed', label: 'Completed', count: tabCounts.completed },
  ];

  return (
    <AppLayout
      title="Projects"
      activeWorkspaceId={workspace?.id}
      hidePageHeader
      breadcrumbs={
        workspace
          ? [
              { label: 'Workspaces', to: '/workspaces' },
              { label: workspace.name, to: `/workspaces/${workspace.id}` },
              { label: 'Projects' },
            ]
          : [{ label: 'Projects' }]
      }
    >
      {workspaceQuery.isLoading && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-3.5 w-36 bg-slate-100 rounded animate-pulse" />
              <div className="h-7 w-44 bg-slate-200/80 rounded animate-pulse" />
            </div>
            <div className="h-9 w-28 bg-slate-200/80 rounded animate-pulse" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-52 rounded-lg border border-slate-200 bg-slate-50/70 animate-pulse"
              />
            ))}
          </div>
        </div>
      )}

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
            {workspaceQuery.error.status === 403 ? 'Access Denied' : 'Unable to Load Workspace'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">{workspaceQuery.error.message}</p>
          <Link
            to="/workspaces"
            className="mt-5 inline-flex px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
          >
            Back to Workspaces
          </Link>
        </div>
      )}

      {workspace && (
        <div className="">
          {/* Header Section (Jira-inspired clean white top area) */}
          <div className="px-5 sm:px-6 pt-5 pb-0 border-b border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                  <Link to="/workspaces" className="hover:text-slate-800 transition-colors">
                    Workspaces
                  </Link>
                  <span>/</span>
                  <Link
                    to={`/workspaces/${workspace.id}`}
                    className="hover:text-slate-800 transition-colors truncate max-w-[200px]"
                  >
                    {workspace.name}
                  </Link>
                </div>
                <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Projects</h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void allProjectsQuery.refetch();
                    if (activeTab !== 'all') void tabStatusQuery.refetch();
                  }}
                  disabled={activeProjectsQuery.isFetching}
                  aria-label="Refresh projects"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${activeProjectsQuery.isFetching ? 'animate-spin' : ''}`}
                  />
                  Refresh
                </button>

                {canManageProjects && (
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Project
                  </button>
                )}
              </div>
            </div>

            {/* Project Navigation Tabs */}
            <nav
              aria-label="Project status tabs"
              className="flex items-center gap-1 sm:gap-5 overflow-x-auto -mb-px"
            >
              {tabs.map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-2 py-2.5 px-1.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                      isActive
                        ? 'border-blue-600 text-blue-700'
                        : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {allProjectsQuery.isLoading ? '–' : tab.count}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Controls Bar (Search + Member Avatars + Filter/Sort + Grid/List Toggle) */}
          <div className="px-5 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-slate-100 bg-white">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Search projects by name"
                  placeholder="Search projects..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-7 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
                {searchTerm && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {workspaceMembers.length > 0 && (
                <div className="flex items-center gap-2">
                  <div className="flex items-center -space-x-1.5">
                    {visibleStackMembers.map((member) => {
                      const selected = selectedMemberId === member.user;
                      return (
                        <button
                          key={member.user}
                          type="button"
                          title={`Filter by ${member.name ?? member.email ?? 'member'}`}
                          onClick={() =>
                            setSelectedMemberId((prev) =>
                              prev === member.user ? 'all' : member.user
                            )
                          }
                          className={`rounded-full transition-transform cursor-pointer ${
                            selected
                              ? 'ring-2 ring-blue-600 z-10 scale-105'
                              : 'ring-2 ring-white hover:z-10 hover:scale-105'
                          }`}
                        >
                          <Avatar name={member.name} email={member.email} size="xs" />
                        </button>
                      );
                    })}
                    {stackOverflowCount > 0 && (
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-slate-700 border border-slate-200 ring-2 ring-white text-[10px] font-semibold">
                        +{stackOverflowCount}
                      </span>
                    )}
                  </div>
                  {selectedMemberId !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedMemberId('all')}
                      className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      Clear member
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  aria-label="Filter projects"
                  value={extraFilter}
                  onChange={(e) => setExtraFilter(e.target.value as ProjectExtraFilter)}
                  className="text-xs font-medium text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="all">Filter: All</option>
                  <option value="planning">Status: Planning</option>
                  <option value="archived">Status: Archived</option>
                  <option value="due_soon">Due within 7 days</option>
                  <option value="overdue">Overdue</option>
                  <option value="has_due">Has due date</option>
                </select>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  aria-label="Sort projects"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as ProjectSortKey)}
                  className="text-xs font-medium text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="newest">Sort: Newest</option>
                  <option value="name_asc">Sort: Name (A–Z)</option>
                  <option value="due_soon">Sort: Due date</option>
                  <option value="progress_desc">Sort: Progress</option>
                </select>
              </div>

              <div
                role="group"
                aria-label="Project view mode"
                className="inline-flex items-center rounded-md border border-slate-300 bg-slate-100/70 p-0.5"
              >
                <button
                  type="button"
                  aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white text-blue-700 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-white text-blue-700 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Content Canvas (subtle #F4F5F7 neutral surface like reference Jira board) */}
          <div className="p-5 sm:p-6 bg-canvas/75 rounded-b-lg min-h-[340px]">
            {activeProjectsQuery.isLoading && (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-52 rounded-lg border border-slate-200 bg-white animate-pulse"
                  />
                ))}
              </div>
            )}

            {activeProjectsQuery.isError && (
              <div
                role="alert"
                className="bg-white border border-red-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-red-900">Failed to load projects</p>
                    <p className="text-xs text-red-600 mt-0.5">
                      {activeProjectsQuery.error.message}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void activeProjectsQuery.refetch()}
                  className="px-3.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md cursor-pointer self-start sm:self-auto"
                >
                  Try again
                </button>
              </div>
            )}

            {!activeProjectsQuery.isLoading &&
              !activeProjectsQuery.isError &&
              filteredAndSortedProjects.length === 0 && (
                <div className="py-16 text-center">
                  <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
                    <FolderKanban className="w-5 h-5" />
                  </div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {hasActiveFilters ? 'No matching projects' : 'No projects yet'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                    {hasActiveFilters
                      ? 'Try adjusting your tab, search text, member filter, or status filter.'
                      : canManageProjects
                        ? 'Create your first project to organize tasks, deadlines, and Kanban boards.'
                        : 'Projects created by workspace owners or admins will appear here.'}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                      >
                        Clear filters
                      </button>
                    )}
                    {canManageProjects && !hasActiveFilters && (
                      <button
                        type="button"
                        onClick={() => setCreateOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Project
                      </button>
                    )}
                  </div>
                </div>
              )}

            {!activeProjectsQuery.isLoading &&
              !activeProjectsQuery.isError &&
              filteredAndSortedProjects.length > 0 &&
              (viewMode === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredAndSortedProjects.map((project) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      workspaceName={workspace.name}
                      workspaceMembers={workspaceMembers}
                      projectTasks={tasksByProject[project.id] ?? []}
                      tasksLoading={tasksLoading}
                      todayIso={todayIso}
                      canManageProjects={canManageProjects}
                      onEdit={(proj) => setEditingProject(proj)}
                      onDelete={(proj) => setProjectToDelete(proj)}
                    />
                  ))}
                </div>
              ) : (
                <ProjectListTable
                  projects={filteredAndSortedProjects}
                  workspaceName={workspace.name}
                  workspaceMembers={workspaceMembers}
                  tasksByProject={tasksByProject}
                  tasksLoading={tasksLoading}
                  todayIso={todayIso}
                  canManageProjects={canManageProjects}
                  onEdit={(proj) => setEditingProject(proj)}
                  onDelete={(proj) => setProjectToDelete(proj)}
                />
              ))}
          </div>
        </div>
      )}

      {workspace && (
        <>
          <ProjectFormModal
            open={createOpen}
            mode="create"
            workspaceId={workspace.id}
            onClose={() => setCreateOpen(false)}
            onSaved={(created) =>
              showToast({ message: `Created project "${created.name}".`, variant: 'success' })
            }
          />

          <ProjectFormModal
            open={Boolean(editingProject)}
            mode="edit"
            workspaceId={workspace.id}
            project={editingProject}
            onClose={() => setEditingProject(null)}
            onSaved={(updated) =>
              showToast({ message: `Updated project "${updated.name}".`, variant: 'success' })
            }
          />

          <ConfirmDialog
            open={Boolean(projectToDelete)}
            title="Delete Project"
            description={`Are you sure you want to delete "${projectToDelete?.name}"? All tasks inside this project will also be permanently deleted.`}
            confirmLabel="Delete Project"
            isConfirming={deleteMutation.isPending}
            onCancel={() => setProjectToDelete(null)}
            onConfirm={handleConfirmDelete}
          />
        </>
      )}
    </AppLayout>
  );
}
