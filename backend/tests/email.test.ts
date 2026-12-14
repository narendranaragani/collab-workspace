import { describe, expect, it } from 'vitest';
import { buildInvitationEmail } from '../src/services/emailService';

describe('invitation email', () => {
  const base = {
    to: 'new.person@example.com',
    workspaceName: 'Acme <script>alert(1)</script>',
    inviterName: 'Olivia "Boss" Carter',
    role: 'member',
    token: 'abc123token',
    expiresAt: new Date('2030-01-01T00:00:00Z'),
  };

  it('contains the accept link and escapes user-provided text', () => {
    const email = buildInvitationEmail(base);
    expect(email.inviteUrl).toMatch(/\/invitations\/abc123token$/);
    expect(email.html).toContain('/invitations/abc123token');
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&lt;script&gt;');
    expect(email.text).toContain(email.inviteUrl);
    expect(email.subject).toContain('Acme');
  });

  it('words the role correctly', () => {
    expect(buildInvitationEmail({ ...base, role: 'admin' }).text).toContain('as an admin');
    expect(buildInvitationEmail(base).text).toContain('as a member');
  });
});
