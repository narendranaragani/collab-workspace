import { z } from 'zod';
import { TASK_COMMENT_KINDS, TASK_PRIORITIES, TASK_STATUSES } from '../models/Task';

const optionalNullableDate = z
  .union([z.coerce.date(), z.null()])
  .optional()
  .refine((val) => val === undefined || val === null || !Number.isNaN(val.getTime()), {
    message: 'Invalid due date format',
  });

const labelsSchema = z
  .array(z.string().trim().min(1).max(30, 'Labels must not exceed 30 characters'))
  .max(10, 'A task can have at most 10 labels')
  .transform((labels) => Array.from(new Set(labels.map((label) => label.toLowerCase()))));

const checklistSchema = z
  .array(
    z.object({
      id: z.string().optional(),
      text: z.string().trim().min(1, 'Checklist item cannot be empty').max(200),
      done: z.boolean().default(false),
    })
  )
  .max(50, 'A checklist can have at most 50 items');

export const createTaskSchema = z.object({
  title: z
    .string({ error: 'Task title is required' })
    .trim()
    .min(2, 'Task title must be at least 2 characters long')
    .max(200, 'Task title must not exceed 200 characters'),
  description: z
    .string()
    .trim()
    .max(2000, 'Task description must not exceed 2000 characters')
    .optional(),
  implementationNotes: z
    .string()
    .trim()
    .max(4000, 'Implementation notes must not exceed 4000 characters')
    .optional(),
  blockerNote: z
    .string()
    .trim()
    .max(1000, 'Blocker note must not exceed 1000 characters')
    .optional(),
  assignedTo: z.string().trim().nullable().optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  position: z.number().int().min(0).optional(),
  dueDate: optionalNullableDate,
  labels: labelsSchema.optional(),
  checklist: checklistSchema.optional(),
});

export const updateTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Task title must be at least 2 characters long')
      .max(200, 'Task title must not exceed 200 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, 'Task description must not exceed 2000 characters')
      .optional(),
    implementationNotes: z
      .string()
      .trim()
      .max(4000, 'Implementation notes must not exceed 4000 characters')
      .optional(),
    blockerNote: z
      .string()
      .trim()
      .max(1000, 'Blocker note must not exceed 1000 characters')
      .optional(),
    assignedTo: z.string().trim().nullable().optional(),
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    position: z.number().int().min(0).optional(),
    dueDate: optionalNullableDate,
    labels: labelsSchema.optional(),
    checklist: checklistSchema.optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.implementationNotes !== undefined ||
      data.blockerNote !== undefined ||
      data.assignedTo !== undefined ||
      data.status !== undefined ||
      data.priority !== undefined ||
      data.position !== undefined ||
      data.dueDate !== undefined ||
      data.labels !== undefined ||
      data.checklist !== undefined,
    {
      message: 'At least one field must be provided to update the task',
    }
  );

export const updateTaskStatusSchema = z.object({
  status: z.enum(TASK_STATUSES, {
    error: 'Status must be todo, in_progress, review, or done',
  }),
  position: z.number().int().min(0).optional(),
});

export const addTaskCommentSchema = z.object({
  body: z
    .string({ error: 'Comment text is required' })
    .trim()
    .min(1, 'Comment cannot be empty')
    .max(2000, 'Comment must not exceed 2000 characters'),
  kind: z.enum(TASK_COMMENT_KINDS).optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type UpdateTaskStatusInput = z.infer<typeof updateTaskStatusSchema>;
export type AddTaskCommentInput = z.infer<typeof addTaskCommentSchema>;
