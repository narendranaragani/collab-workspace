import { Calendar, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Project } from '../../types/project';
import type { Task } from '../../types/task';
import type { WorkspaceMember } from '../../types/workspace';
import {
  getProjectDeadlineInfo,
  getProjectIconTone,
  getProjectInitials,
  getProjectParticipants,
  getProjectProgress,
} from '../../utils/projectMetrics';
import { Avatar } from '../ui/Avatar';
import { ProjectStatusBadge } from '../ui/ProjectStatusBadge';
import { ProjectActionMenu } from './ProjectActionMenu';

interface ProjectListTableProps {
  projects: Project[];
  workspaceName: string;
  workspaceMembers: WorkspaceMember[];
  tasksByProject: Record<string, Task[]>;
  tasksLoading: boolean;
  todayIso: string;
  canManageProjects: boolean;
  onEdit: (project: Project) => void;
  onDelete: (project: Project) => void;
}

const DEADLINE_TEXT_CLASSES = {
  overdue: 'text-red-600',
  soon: 'text-amber-700',
  normal: 'text-slate-600',
  done: 'text-emerald-700',
  none: 'text-slate-400',
} as const;

export function ProjectListTable({
  projects,
  workspaceName,
  workspaceMembers,
  tasksByProject,
  tasksLoading,
  todayIso,
  canManageProjects,
  onEdit,
  onDelete,
}: ProjectListTableProps) {
  const navigate = useNavigate();

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-4">Project</th>
              <th className="py-2.5 px-4">Status</th>
              <th className="py-2.5 px-4">Progress</th>
              <th className="py-2.5 px-4">Team</th>
              <th className="py-2.5 px-4">Deadline</th>
              <th className="py-2.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {projects.map((project) => {
              const projectTasks = tasksByProject[project.id] ?? [];
              const progress = getProjectProgress(projectTasks);
              const deadline = getProjectDeadlineInfo(project, todayIso);
              const participants = getProjectParticipants(
                project,
                projectTasks,
                workspaceMembers
              );
              const visibleMembers = participants.slice(0, 3);
              const overflowCount = participants.length - visibleMembers.length;

              return (
                <tr
                  key={project.id}
                  onClick={() => navigate(`/projects/${project.id}`)}
                  className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                >
                  <td className="py-3 px-4 max-w-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 ${getProjectIconTone(
                          project.id || project.name
                        )}`}
                      >
                        {getProjectInitials(project.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {project.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {project.description || workspaceName}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-4 whitespace-nowrap">
                    <ProjectStatusBadge status={project.status} />
                  </td>

                  <td className="py-3 px-4 min-w-[160px]">
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden min-w-[72px]">
                        <div
                          style={{ width: `${tasksLoading ? 0 : progress.percentage}%` }}
                          className={`h-full rounded-full ${
                            progress.percentage === 100 ? 'bg-emerald-600' : 'bg-blue-600'
                          }`}
                        />
                      </div>
                      <span className="text-xs font-medium text-slate-700 tabular-nums shrink-0">
                        {tasksLoading ? '—' : `${progress.percentage}%`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {tasksLoading
                        ? 'Loading...'
                        : progress.totalTasks === 0
                          ? 'No tasks'
                          : `${progress.doneTasks}/${progress.totalTasks} done`}
                    </p>
                  </td>

                  <td className="py-3 px-4 whitespace-nowrap">
                    {participants.length > 0 ? (
                      <div className="flex items-center -space-x-1.5">
                        {visibleMembers.map((member) => (
                          <div key={member.user} className="ring-2 ring-white rounded-full">
                            <Avatar name={member.name} email={member.email} size="xs" />
                          </div>
                        ))}
                        {overflowCount > 0 && (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-slate-700 border border-slate-200 ring-2 ring-white text-[10px] font-semibold">
                            +{overflowCount}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>

                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      title={deadline.formattedDate ? `Due ${deadline.formattedDate}` : undefined}
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${DEADLINE_TEXT_CLASSES[deadline.tone]}`}
                    >
                      {deadline.tone === 'overdue' || deadline.tone === 'soon' ? (
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{deadline.label}</span>
                    </span>
                  </td>

                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex justify-end">
                      <ProjectActionMenu
                        project={project}
                        canManageProjects={canManageProjects}
                        onEdit={onEdit}
                        onDelete={onDelete}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
