import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';
import { fetchProjectTasks } from '../api/taskApi';
import type { Project } from '../types/project';
import type { Task } from '../types/task';
import { taskKeys } from './useTasks';

export interface WorkspaceTasksSummary {
  tasks: Task[];
  tasksByProject: Record<string, Task[]>;
  isLoading: boolean;
  isError: boolean;
}

export const useWorkspaceTasks = (projects: Project[]): WorkspaceTasksSummary => {
  const queries = useQueries({
    queries: projects.map((project) => ({
      queryKey: taskKeys.projectFiltered(project.id, {}),
      queryFn: () => fetchProjectTasks(project.id, {}),
      enabled: Boolean(project.id),
      staleTime: 30_000,
    })),
  });

  return useMemo(() => {
    const tasks: Task[] = [];
    const tasksByProject: Record<string, Task[]> = {};
    let isLoading = false;
    let isError = false;

    queries.forEach((query, index) => {
      const project = projects[index];
      if (query.isLoading) {
        isLoading = true;
      }
      if (query.isError) {
        isError = true;
      }

      const projectTasks = query.data?.data.tasks ?? [];
      if (project) {
        tasksByProject[project.id] = projectTasks;
      }
      tasks.push(...projectTasks);
    });

    return {
      tasks,
      tasksByProject,
      isLoading,
      isError,
    };
  }, [queries, projects]);
};
