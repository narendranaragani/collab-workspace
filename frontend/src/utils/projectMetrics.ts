import type { Project } from '../types/project';
import type { Task } from '../types/task';
import type { WorkspaceMember } from '../types/workspace';

export interface ProjectProgress {
  totalTasks: number;
  doneTasks: number;
  percentage: number;
}

export interface ProjectDeadlineInfo {
  label: string;
  tone: 'overdue' | 'soon' | 'normal' | 'done' | 'none';
  daysRemaining: number | null;
  formattedDate: string | null;
}

const ICON_TONE_CLASSES = [
  'bg-blue-600 text-white',
  'bg-indigo-600 text-white',
  'bg-emerald-600 text-white',
  'bg-violet-600 text-white',
  'bg-amber-600 text-white',
  'bg-cyan-600 text-white',
] as const;

export const getProjectIconTone = (seed: string): string => {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return ICON_TONE_CLASSES[Math.abs(hash) % ICON_TONE_CLASSES.length];
};

export const getProjectInitials = (name: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'PR';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
};

export const getProjectProgress = (projectTasks: Task[]): ProjectProgress => {
  const totalTasks = projectTasks.length;
  if (totalTasks === 0) {
    return { totalTasks: 0, doneTasks: 0, percentage: 0 };
  }

  const doneTasks = projectTasks.filter((task) => task.status === 'done').length;
  return {
    totalTasks,
    doneTasks,
    percentage: Math.round((doneTasks / totalTasks) * 100),
  };
};

export const getProjectDeadlineInfo = (
  project: Project,
  todayIso: string
): ProjectDeadlineInfo => {
  if (!project.dueDate) {
    return {
      label: 'No due date',
      tone: 'none',
      daysRemaining: null,
      formattedDate: null,
    };
  }

  const dueDateIso = project.dueDate.slice(0, 10);
  const formattedDate = new Date(project.dueDate).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  if (project.status === 'completed' || project.status === 'archived') {
    return {
      label: project.status === 'completed' ? `Completed · ${formattedDate}` : formattedDate,
      tone: 'done',
      daysRemaining: null,
      formattedDate,
    };
  }

  const dueUtc = Date.parse(`${dueDateIso}T00:00:00Z`);
  const todayUtc = Date.parse(`${todayIso}T00:00:00Z`);
  const daysRemaining = Math.round((dueUtc - todayUtc) / 86_400_000);

  if (daysRemaining < 0) {
    const overdueDays = Math.abs(daysRemaining);
    return {
      label: `${overdueDays} ${overdueDays === 1 ? 'day' : 'days'} overdue`,
      tone: 'overdue',
      daysRemaining,
      formattedDate,
    };
  }

  if (daysRemaining === 0) {
    return {
      label: 'Due today',
      tone: 'soon',
      daysRemaining: 0,
      formattedDate,
    };
  }

  if (daysRemaining <= 3) {
    return {
      label: `${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} left`,
      tone: 'soon',
      daysRemaining,
      formattedDate,
    };
  }

  return {
    label: `${daysRemaining} days left`,
    tone: 'normal',
    daysRemaining,
    formattedDate,
  };
};

export const getProjectParticipants = (
  project: Project,
  projectTasks: Task[],
  workspaceMembers: WorkspaceMember[]
): WorkspaceMember[] => {
  const memberMap = new Map<string, WorkspaceMember>();
  for (const member of workspaceMembers) {
    memberMap.set(member.user, member);
  }

  const participantIds: string[] = [];
  const seen = new Set<string>();

  for (const task of projectTasks) {
    if (task.assignedTo && !seen.has(task.assignedTo)) {
      seen.add(task.assignedTo);
      participantIds.push(task.assignedTo);
    }
  }

  if (project.createdBy && !seen.has(project.createdBy)) {
    seen.add(project.createdBy);
    participantIds.push(project.createdBy);
  }

  const participants: WorkspaceMember[] = [];
  for (const userId of participantIds) {
    const member = memberMap.get(userId);
    if (member) {
      participants.push(member);
    }
  }

  return participants;
};
