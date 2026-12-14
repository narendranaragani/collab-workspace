import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Save,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/ui/Avatar';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DetailPageSkeleton } from '../components/ui/Skeleton';
import { TaskPriorityBadge, TaskStatusBadge } from '../components/ui/TaskBadges';
import { useProject } from '../hooks/useProjects';
import {
  useAddTaskComment,
  useDeleteTask,
  useTask,
  useUpdateTask,
} from '../hooks/useTasks';
import { useWorkspace } from '../hooks/useWorkspaces';
import { useAppSelector } from '../store/hooks';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type TaskCommentKind,
  type TaskPriority,
  type TaskStatus,
} from '../types/task';
import { resolveMemberDisplay } from '../utils/userDisplay';
import { TaskChecklistLabels } from '../components/task/TaskChecklistLabels';

const MEMBER_ALLOWED_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'review'];

const COMMENT_KIND_LABELS: Record<TaskCommentKind, string> = {
  comment: 'Comment',
  note: 'Implementation Note',
  blocker: 'Blocker',
};

const COMMENT_KIND_BADGE_STYLES: Record<TaskCommentKind, string> = {
  comment: 'bg-slate-100 text-slate-700 border-slate-200',
  note: 'bg-blue-50 text-blue-700 border-blue-200',
  blocker: 'bg-red-50 text-red-700 border-red-200',
};

export function TaskDetailsPage() {
  const { taskId = '' } = useParams<{ taskId: string }>();
  const navigate = useNavigate();
  const currentUser = useAppSelector((state) => state.auth.user);

  const taskQuery = useTask(taskId);
  const task = taskQuery.data?.data.task;

  const projectQuery = useProject(task?.project ?? '');
  const project = projectQuery.data?.data.project;

  const workspaceQuery = useWorkspace(task?.workspace ?? '');
  const workspace = workspaceQuery.data?.data.workspace;

  const updateMutation = useUpdateTask(task?.project);
  const deleteMutation = useDeleteTask(task?.project);
  const commentMutation = useAddTaskComment(task?.project);

  const [draftTitle, setDraftTitle] = useState<string | null>(null);
  const [draftDescription, setDraftDescription] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<TaskStatus | null>(null);
  const [draftPriority, setDraftPriority] = useState<TaskPriority | null>(null);
  const [draftAssignedTo, setDraftAssignedTo] = useState<string | null | undefined>(undefined);
  const [draftDueDate, setDraftDueDate] = useState<string | null>(null);
  const [draftImplementationNotes, setDraftImplementationNotes] = useState<string | null>(null);
  const [draftBlockerNote, setDraftBlockerNote] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [commentBody, setCommentBody] = useState('');
  const [commentKind, setCommentKind] = useState<TaskCommentKind>('comment');
  const [commentError, setCommentError] = useState<string | null>(null);

  const title = draftTitle ?? task?.title ?? '';
  const description = draftDescription ?? task?.description ?? '';
  const status = draftStatus ?? task?.status ?? 'todo';
  const priority = draftPriority ?? task?.priority ?? 'medium';
  const assignedTo =
    draftAssignedTo !== undefined ? draftAssignedTo ?? '' : task?.assignedTo ?? '';
  const dueDate = draftDueDate ?? (task?.dueDate ? task.dueDate.slice(0, 10) : '');
  const implementationNotes = draftImplementationNotes ?? task?.implementationNotes ?? '';
  const blockerNote = draftBlockerNote ?? task?.blockerNote ?? '';

  const members = workspace?.members ?? [];
  const currentMemberRole =
    members.find((member) => member.user === currentUser?.id)?.role ?? 'member';
  const canManageTask = currentMemberRole === 'owner' || currentMemberRole === 'admin';
  const isAssignedMember =
    currentMemberRole === 'member' && Boolean(task && task.assignedTo === currentUser?.id);

  const creator = resolveMemberDisplay(members, task?.createdBy, currentUser);
  const assignee = resolveMemberDisplay(members, task?.assignedTo, currentUser);

  const handleAdminSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!task || !canManageTask || updateMutation.isPending) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Task title is required');
      return;
    }
    if (trimmedTitle.length < 2) {
      setFormError('Task title must be at least 2 characters');
      return;
    }

    setFormError(null);
    setSaveSuccess(null);

    updateMutation.mutate(
      {
        taskId: task.id,
        payload: {
          title: trimmedTitle,
          description: description.trim(),
          status,
          priority,
          assignedTo: assignedTo || null,
          dueDate: dueDate || null,
          implementationNotes: implementationNotes.trim(),
          blockerNote: blockerNote.trim(),
        },
      },
      {
        onSuccess: () => {
          setDraftTitle(null);
          setDraftDescription(null);
          setDraftStatus(null);
          setDraftPriority(null);
          setDraftAssignedTo(undefined);
          setDraftDueDate(null);
          setDraftImplementationNotes(null);
          setDraftBlockerNote(null);
          setSaveSuccess('Task changes saved.');
        },
      }
    );
  };

  const handleMemberSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!task || !isAssignedMember || updateMutation.isPending) return;

    setFormError(null);
    setSaveSuccess(null);

    updateMutation.mutate(
      {
        taskId: task.id,
        payload: {
          ...(task.status !== 'done' ? { status } : {}),
          implementationNotes: implementationNotes.trim(),
          blockerNote: blockerNote.trim(),
        },
      },
      {
        onSuccess: () => {
          setDraftStatus(null);
          setDraftImplementationNotes(null);
          setDraftBlockerNote(null);
          setSaveSuccess('Your task update has been saved.');
        },
      }
    );
  };

  const handleQuickStatus = (nextStatus: TaskStatus, message: string) => {
    if (!task || updateMutation.isPending) return;
    setFormError(null);
    setSaveSuccess(null);
    updateMutation.mutate(
      { taskId: task.id, payload: { status: nextStatus } },
      {
        onSuccess: () => {
          setDraftStatus(null);
          setSaveSuccess(message);
        },
      }
    );
  };

  const handleAddComment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!task || commentMutation.isPending) return;

    const trimmed = commentBody.trim();
    if (!trimmed) {
      setCommentError('Please enter a message before posting');
      return;
    }

    setCommentError(null);
    commentMutation.mutate(
      {
        taskId: task.id,
        payload: { body: trimmed, kind: commentKind },
      },
      {
        onSuccess: () => {
          setCommentBody('');
          setCommentKind('comment');
        },
      }
    );
  };

  const handleConfirmDelete = () => {
    if (!task || !canManageTask || deleteMutation.isPending) {
      return;
    }

    const targetProjectId = task.project;
    deleteMutation.mutate(task.id, {
      onSuccess: () => {
        setConfirmDeleteOpen(false);
        navigate(`/projects/${targetProjectId}`, { replace: true });
      },
    });
  };

  return (
    <AppLayout
      title={task ? task.title : 'Task'}
      activeWorkspaceId={task?.workspace}
      headerContent={
        task ? (
          <div className="min-w-0 flex-1">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-slate-500">
              <Link
                to={`/projects/${task.project}`}
                className="inline-flex items-center gap-1 rounded-md hover:text-slate-900"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                {project?.name ?? 'Project'}
              </Link>
              <span aria-hidden="true">/</span>
              <span className="truncate">{workspace?.name ?? 'Workspace'}</span>
            </nav>
            <h1 className="mt-1 truncate text-xl font-semibold tracking-tight text-slate-900">
              {task.title}
            </h1>
          </div>
        ) : undefined
      }
    >
      {taskQuery.isLoading && <DetailPageSkeleton />}

      {taskQuery.isError && (
        <div className="py-16 text-center max-w-lg mx-auto">
          <div
            className={`mx-auto w-11 h-11 rounded-full flex items-center justify-center mb-3 ${
              taskQuery.error.status === 403
                ? 'bg-amber-50 text-amber-600'
                : 'bg-red-50 text-red-600'
            }`}
          >
            {taskQuery.error.status === 403 ? (
              <ShieldAlert className="w-5 h-5" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            {taskQuery.error.status === 403
              ? 'Access Denied'
              : taskQuery.error.status === 404
                ? 'Task Not Found'
                : 'Unable to Load Task'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">{taskQuery.error.message}</p>
          <Link
            to="/workspaces"
            className="mt-5 inline-flex px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
          >
            Back to Workspaces
          </Link>
        </div>
      )}

      {task && (
        <div className="mx-auto max-w-4xl space-y-8 pb-10">
          {/* Task overview */}
          <div className="border-b border-slate-200 pb-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-2.5">
                <TaskStatusBadge status={task.status} />
                <TaskPriorityBadge priority={task.priority} />
                {task.blockerNote && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Blocker Reported
                  </span>
                )}
              </div>

              {canManageTask && task.status === 'review' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      handleQuickStatus(
                        'in_progress',
                        'Requested changes — moved task back to In Progress.'
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer disabled:opacity-50"
                  >
                    Request Changes
                  </button>
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      handleQuickStatus('done', 'Approved submission and marked task Done.')
                    }
                    className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-md cursor-pointer disabled:opacity-50"
                  >
                    Approve &amp; Mark Done
                  </button>
                </div>
              )}
            </div>

            {task.description && (
              <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                {task.description}
              </div>
            )}

            {task.blockerNote && (
              <div className="rounded-md border border-red-200 bg-red-50/70 p-3.5 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-red-900">Active Blocker</p>
                  <p className="text-xs text-red-800 mt-0.5 whitespace-pre-wrap">
                    {task.blockerNote}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              <div className="rounded-md bg-slate-50 border border-slate-100 p-3.5">
                <p className="text-xs text-slate-500">Assignee</p>
                {assignee ? (
                  <div className="mt-1.5 flex items-center gap-2">
                    <Avatar name={assignee.name} email={assignee.email} size="xs" />
                    <span className="font-medium text-slate-900 truncate">{assignee.name}</span>
                  </div>
                ) : (
                  <p className="mt-1.5 font-medium text-slate-500">Unassigned</p>
                )}
              </div>

              <div className="rounded-md bg-slate-50 border border-slate-100 p-3.5">
                <p className="text-xs text-slate-500">Created By</p>
                {creator ? (
                  <div className="mt-1.5 flex items-center gap-2">
                    <Avatar name={creator.name} email={creator.email} size="xs" tone="slate" />
                    <span className="font-medium text-slate-900 truncate">
                      {creator.isCurrentUser ? `${creator.name} (You)` : creator.name}
                    </span>
                  </div>
                ) : (
                  <p className="mt-1.5 font-medium text-slate-900">—</p>
                )}
              </div>

              <div className="rounded-md bg-slate-50 border border-slate-100 p-3.5">
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Due Date
                </p>
                <p className="mt-1.5 font-medium text-slate-900">
                  {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'Not set'}
                </p>
              </div>

              <div className="rounded-md bg-slate-50 border border-slate-100 p-3.5">
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Updated
                </p>
                <p className="mt-1.5 font-medium text-slate-900">
                  {new Date(task.updatedAt).toLocaleDateString()}
                </p>
              </div>
            </div>
          </div>

          {/* Owner / Admin Management Edit Form */}
          {canManageTask ? (
            <div className="border-b border-slate-200 pb-8">
              <h2 className="text-base font-semibold text-slate-900 mb-1">Manage Task</h2>
              <p className="text-sm text-slate-500 mb-4">
                Update title, description, assignment, priority, schedule, notes, and blockers.
              </p>

              {saveSuccess && (
                <div
                  role="status"
                  className="mb-4 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{saveSuccess}</span>
                </div>
              )}

              {(formError || updateMutation.isError) && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 text-red-600 shrink-0" />
                  <span>
                    {formError ??
                      updateMutation.error?.errors?.title?.[0] ??
                      updateMutation.error?.message ??
                      'Failed to update task'}
                  </span>
                </div>
              )}

              <form onSubmit={handleAdminSave} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="detail-task-title"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Title
                  </label>
                  <input
                    id="detail-task-title"
                    type="text"
                    value={title}
                    disabled={updateMutation.isPending}
                    onChange={(e) => {
                      setDraftTitle(e.target.value);
                      if (formError) setFormError(null);
                      if (saveSuccess) setSaveSuccess(null);
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="detail-task-description"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Description
                  </label>
                  <textarea
                    id="detail-task-description"
                    rows={3}
                    value={description}
                    disabled={updateMutation.isPending}
                    onChange={(e) => {
                      setDraftDescription(e.target.value);
                      if (saveSuccess) setSaveSuccess(null);
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label
                      htmlFor="detail-task-status"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Status
                    </label>
                    <select
                      id="detail-task-status"
                      value={status}
                      disabled={updateMutation.isPending}
                      onChange={(e) => {
                        setDraftStatus(e.target.value as TaskStatus);
                        if (saveSuccess) setSaveSuccess(null);
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
                    >
                      {TASK_STATUSES.map((item) => (
                        <option key={item} value={item}>
                          {TASK_STATUS_LABELS[item]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="detail-task-priority"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Priority
                    </label>
                    <select
                      id="detail-task-priority"
                      value={priority}
                      disabled={updateMutation.isPending}
                      onChange={(e) => {
                        setDraftPriority(e.target.value as TaskPriority);
                        if (saveSuccess) setSaveSuccess(null);
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
                    >
                      {TASK_PRIORITIES.map((item) => (
                        <option key={item} value={item}>
                          {TASK_PRIORITY_LABELS[item]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="detail-task-assignee"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Assignee
                    </label>
                    <select
                      id="detail-task-assignee"
                      value={assignedTo}
                      disabled={updateMutation.isPending}
                      onChange={(e) => {
                        setDraftAssignedTo(e.target.value || null);
                        if (saveSuccess) setSaveSuccess(null);
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
                    >
                      <option value="">Unassigned</option>
                      {members.map((member) => (
                        <option key={member.user} value={member.user}>
                          {member.name ? `${member.name} (${member.role})` : member.user}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="detail-task-due"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Due Date
                    </label>
                    <input
                      id="detail-task-due"
                      type="date"
                      value={dueDate}
                      disabled={updateMutation.isPending}
                      onChange={(e) => {
                        setDraftDueDate(e.target.value);
                        if (saveSuccess) setSaveSuccess(null);
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="detail-task-notes"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Implementation Notes
                    </label>
                    <textarea
                      id="detail-task-notes"
                      rows={3}
                      placeholder="Technical approach, PR links, verification steps..."
                      value={implementationNotes}
                      disabled={updateMutation.isPending}
                      onChange={(e) => {
                        setDraftImplementationNotes(e.target.value);
                        if (saveSuccess) setSaveSuccess(null);
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="detail-task-blocker"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Blocker Note <span className="text-slate-400 font-normal">(clear if resolved)</span>
                    </label>
                    <textarea
                      id="detail-task-blocker"
                      rows={3}
                      placeholder="Describe any active blocker..."
                      value={blockerNote}
                      disabled={updateMutation.isPending}
                      onChange={(e) => {
                        setDraftBlockerNote(e.target.value);
                        if (saveSuccess) setSaveSuccess(null);
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={updateMutation.isPending}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {updateMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          ) : isAssignedMember ? (
            /* Assigned Member Work Update Form (Permitted Fields Only) */
            <div className="border-b border-slate-200 pb-8">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Developer Work Update</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Update status, add implementation notes, report blockers, or submit for review.
                  </p>
                </div>

                {task.status !== 'review' && task.status !== 'done' && (
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      handleQuickStatus(
                        'review',
                        'Task submitted for Admin/Owner review.'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-violet-600 hover:bg-violet-700 rounded-md cursor-pointer disabled:opacity-50"
                  >
                    Submit for Review
                  </button>
                )}
              </div>

              {saveSuccess && (
                <div
                  role="status"
                  className="mb-4 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{saveSuccess}</span>
                </div>
              )}

              {updateMutation.isError && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 text-red-600 shrink-0" />
                  <span>{updateMutation.error.message}</span>
                </div>
              )}

              <form onSubmit={handleMemberSave} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="member-task-status"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Status
                  </label>
                  {task.status === 'done' ? (
                    <div className="inline-flex items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                      <TaskStatusBadge status="done" />
                      <span>Completed tasks can only be reopened by an owner or admin.</span>
                    </div>
                  ) : (
                    <select
                      id="member-task-status"
                      value={status}
                      disabled={updateMutation.isPending}
                      onChange={(e) => {
                        setDraftStatus(e.target.value as TaskStatus);
                        if (saveSuccess) setSaveSuccess(null);
                      }}
                      className="w-full sm:w-64 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
                    >
                      {MEMBER_ALLOWED_STATUSES.map((item) => (
                        <option key={item} value={item}>
                          {TASK_STATUS_LABELS[item]}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="member-task-notes"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Implementation Notes
                  </label>
                  <textarea
                    id="member-task-notes"
                    rows={3}
                    placeholder="Document your implementation progress, files touched, or test notes..."
                    value={implementationNotes}
                    disabled={updateMutation.isPending}
                    onChange={(e) => {
                      setDraftImplementationNotes(e.target.value);
                      if (saveSuccess) setSaveSuccess(null);
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="member-task-blocker"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Report Blocker <span className="text-slate-400 font-normal">(optional — clear when resolved)</span>
                  </label>
                  <textarea
                    id="member-task-blocker"
                    rows={2}
                    placeholder="Describe anything blocking progress..."
                    value={blockerNote}
                    disabled={updateMutation.isPending}
                    onChange={(e) => {
                      setDraftBlockerNote(e.target.value);
                      if (saveSuccess) setSaveSuccess(null);
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={updateMutation.isPending}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {updateMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    {updateMutation.isPending ? 'Saving...' : 'Save Update'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              You have view and comment access for this task. Only the assigned member or a
              workspace owner/admin can update status or implementation notes.
            </div>
          )}

          <TaskChecklistLabels task={task} canEdit={canManageTask || isAssignedMember} />

          {/* Comments, Implementation Notes & Blockers Thread (All Workspace Members) */}
          <div className="border-b border-slate-200 pb-8 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-blue-600" />
                <h2 className="text-base font-semibold text-slate-900">
                  Comments &amp; Notes ({task.comments?.length ?? 0})
                </h2>
              </div>
            </div>

            {(!task.comments || task.comments.length === 0) ? (
              <div className="rounded-md border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                No comments, implementation notes, or blockers posted yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
                {task.comments.map((entry) => (
                  <div key={entry.id} className="p-4 bg-white space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Avatar name={entry.authorName} size="xs" />
                        <span className="text-xs font-semibold text-slate-900">
                          {entry.authorName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${COMMENT_KIND_BADGE_STYLES[entry.kind]}`}
                        >
                          {COMMENT_KIND_LABELS[entry.kind]}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {new Date(entry.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 whitespace-pre-wrap pl-8">{entry.body}</p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddComment} noValidate className="space-y-3 pt-2 border-t border-slate-100">
              {(commentError || commentMutation.isError) && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{commentError ?? commentMutation.error?.message}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="comment-kind-select" className="text-xs font-medium text-slate-600">
                  Entry type:
                </label>
                <select
                  id="comment-kind-select"
                  value={commentKind}
                  disabled={commentMutation.isPending}
                  onChange={(e) => setCommentKind(e.target.value as TaskCommentKind)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 cursor-pointer"
                >
                  <option value="comment">Comment</option>
                  <option value="note">Implementation Note</option>
                  <option value="blocker">Report Blocker</option>
                </select>
              </div>

              <textarea
                rows={3}
                aria-label="Task comment or note"
                placeholder={
                  commentKind === 'blocker'
                    ? 'Describe what is blocking this task...'
                    : commentKind === 'note'
                      ? 'Add implementation details or verification notes...'
                      : 'Write a comment for the team...'
                }
                value={commentBody}
                disabled={commentMutation.isPending}
                onChange={(e) => {
                  setCommentBody(e.target.value);
                  if (commentError) setCommentError(null);
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={commentMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {commentMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  {commentMutation.isPending ? 'Posting...' : 'Post'}
                </button>
              </div>
            </form>
          </div>

          {/* Delete Task (Owner & Admin Only) */}
          {canManageTask && (
            <div className="bg-white border border-red-200 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-red-900">Delete Task</h3>
                <p className="text-sm text-red-700 mt-0.5">
                  Permanently remove this task from the project.
                </p>
                {deleteMutation.isError && (
                  <p className="text-xs text-red-600 mt-2">{deleteMutation.error.message}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Delete Task
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete task?"
        description={`Are you sure you want to permanently delete "${task?.title ?? 'this task'}"?`}
        confirmLabel="Delete Task"
        isConfirming={deleteMutation.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </AppLayout>
  );
}
