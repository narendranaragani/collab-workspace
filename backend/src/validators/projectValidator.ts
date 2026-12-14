import { z } from 'zod';
import { PROJECT_STATUSES } from '../models/Project';

const optionalNullableDate = z
  .union([z.coerce.date(), z.null()])
  .optional()
  .refine((val) => val === undefined || val === null || !Number.isNaN(val.getTime()), {
    message: 'Invalid date format',
  });

export const createProjectSchema = z
  .object({
    name: z
      .string({ error: 'Project name is required' })
      .trim()
      .min(2, 'Project name must be at least 2 characters long')
      .max(120, 'Project name must not exceed 120 characters'),
    description: z
      .string()
      .trim()
      .max(1000, 'Project description must not exceed 1000 characters')
      .optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    startDate: optionalNullableDate,
    dueDate: optionalNullableDate,
  })
  .refine(
    (data) => {
      if (data.startDate && data.dueDate) {
        return data.dueDate.getTime() >= data.startDate.getTime();
      }
      return true;
    },
    {
      message: 'Due date cannot be earlier than start date',
      path: ['dueDate'],
    }
  );

export const updateProjectSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name must be at least 2 characters long')
      .max(120, 'Project name must not exceed 120 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(1000, 'Project description must not exceed 1000 characters')
      .optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    startDate: optionalNullableDate,
    dueDate: optionalNullableDate,
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.status !== undefined ||
      data.startDate !== undefined ||
      data.dueDate !== undefined,
    {
      message: 'At least one field must be provided to update the project',
    }
  )
  .refine(
    (data) => {
      if (data.startDate && data.dueDate) {
        return data.dueDate.getTime() >= data.startDate.getTime();
      }
      return true;
    },
    {
      message: 'Due date cannot be earlier than start date',
      path: ['dueDate'],
    }
  );

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
