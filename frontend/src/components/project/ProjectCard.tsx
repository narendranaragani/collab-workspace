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

interface ProjectCardProps {
  project: Project;
  workspaceName: string;
  workspaceMembers: WorkspaceMember[];
  projectTasks: Task[];
  tasksLoading: boolean;
  todayIso: string;
  canManageProjects: boolean;
  onEdit: (project: Project) => void;
  onDelete: (project: Project) => void;
}

const DEADLINE_TONE_CLASSES = {
  overdue: 'text-red-600 bg-red-50 border-red-200/70',
  soon: 'text-amber-700 bg-amber-50 border-amber-200/70',
  normal: 'text-slate-600 bg-slate-50 border-slate-200/80',
  done: 'text-emerald-700 bg-emerald-50 border-emerald-200/70',
  none: 'text-slate-400 bg-slate-50 border-slate-200/60',
} as const;

export function ProjectCard({
  project,
  workspaceName,
  workspaceMembers,
  projectTasks,
  tasksLoading,
  todayIso,
  canManageProjects,
  onEdit,
  onDelete,
}: ProjectCardProps) {
  const navigate = useNavigate();

  const progress = getProjectProgress(projectTasks);
  const deadline = getProjectDeadlineInfo(project, todayIso);
  const participants = getProjectParticipants(project, projectTasks, workspaceMembers);
  const visibleMembers = participants.slice(0, 3);
  const overflowCount = participants.length - visibleMembers.length;

  return (
    <article
      onClick={() => navigate(`/projects/${project.id}`)}
      className="group bg-white border border-slate-200 rounded-lg p-4 shadow-2xs hover:border-blue-300 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between gap-4"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-md flex items-center justify-center text-xs font-bold tracking-wide shrink-0 ${getProjectIconTone(
                project.id || project.name
              )}`}
            >
              {getProjectInitials(project.name)}
            </div>

            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 truncate transition-colors">
                {project.name}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">{workspaceName}</p>
            </div>
          </div>

          <ProjectActionMenu
            project={project}
            canManageProjects={canManageProjects}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </div>

        <p className="text-xs text-slate-600 line-clamp-2 min-h-[2rem]">
          {project.description || 'No project description provided.'}
        </p>

        <div className="flex items-center justify-between gap-2">
          <ProjectStatusBadge status={project.status} />
          <span className="text-[11px] font-medium text-slate-500">
            {tasksLoading
              ? 'Loading tasks...'
              : progress.totalTasks === 0
                ? 'No tasks yet'
                : `${progress.doneTasks}/${progress.totalTasks} tasks`}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-600">Progress</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {tasksLoading ? '—' : `${progress.percentage}%`}
            </span>
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              style={{ width: `${tasksLoading ? 0 : progress.percentage}%` }}
              className={`h-full rounded-full transition-all duration-300 ${
                progress.percentage === 100 ? 'bg-emerald-600' : 'bg-blue-600'
              }`}
            />
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <span
          title={deadline.formattedDate ? `Due ${deadline.formattedDate}` : undefined}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${DEADLINE_TONE_CLASSES[deadline.tone]}`}
        >
          {deadline.tone === 'overdue' || deadline.tone === 'soon' ? (
            <Clock className="w-3 h-3 shrink-0" />
          ) : (
            <Calendar className="w-3 h-3 shrink-0" />
          )}
          <span className="truncate max-w-[130px]">{deadline.label}</span>
        </span>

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
          <span className="text-[11px] text-slate-400">No members</span>
        )}
      </div>
    </article>
  );
}
