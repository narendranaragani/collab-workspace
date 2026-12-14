import { z } from 'zod';

export const createInvitationSchema = z.object({
  email: z
    .string({ error: 'Invitee email is required' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  role: z
    .enum(['admin', 'member'], {
      error: 'Invitation role must be admin or member',
    })
    .default('member'),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
