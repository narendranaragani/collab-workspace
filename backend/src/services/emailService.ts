import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env';

export interface InvitationEmailInput {
  to: string;
  workspaceName: string;
  inviterName: string;
  role: string;
  token: string;
  expiresAt: Date;
}

export interface EmailDeliveryResult {
  delivered: boolean;
  mode: 'smtp' | 'unconfigured';
  reason?: string;
}

export interface EmailService {
  sendWorkspaceInvitation(input: InvitationEmailInput): Promise<EmailDeliveryResult>;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const isSmtpConfigured = (): boolean => Boolean(env.SMTP_HOST && env.SMTP_FROM);

let transporter: Transporter | null = null;

const getTransporter = (): Transporter => {
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}),
  });
  return transporter;
};

export const buildInvitationEmail = (input: InvitationEmailInput) => {
  const inviteUrl = `${env.CLIENT_URL}/invitations/${input.token}`;
  const expires = input.expiresAt.toUTCString();
  const role = input.role === 'admin' ? 'an admin' : 'a member';

  const text = [
    `${input.inviterName} invited you to join "${input.workspaceName}" on Collab Workspace as ${role}.`,
    '',
    `Accept the invitation: ${inviteUrl}`,
    '',
    `Sign in (or create an account) with this email address: ${input.to}. This invitation expires on ${expires}.`,
    'If you were not expecting it, you can ignore this email.',
  ].join('\n');

  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f7f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#18181b">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
    <table role="presentation" width="480" cellspacing="0" cellpadding="0" style="max-width:480px;background:#ffffff;border:1px solid #e6e6e9;border-radius:12px">
      <tr><td style="padding:32px">
        <p style="margin:0 0 4px;font-size:13px;color:#75757e">Collab Workspace</p>
        <h1 style="margin:0 0 16px;font-size:20px;line-height:28px">You're invited to ${escapeHtml(input.workspaceName)}</h1>
        <p style="margin:0 0 24px;font-size:15px;line-height:24px;color:#3f3f46">
          <strong>${escapeHtml(input.inviterName)}</strong> invited you to join as ${role}.
        </p>
        <a href="${escapeHtml(inviteUrl)}" style="display:inline-block;background:#ee8420;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:8px">Accept invitation</a>
        <p style="margin:24px 0 0;font-size:13px;line-height:20px;color:#75757e">
          Sign in or create an account using <strong>${escapeHtml(input.to)}</strong> so the invitation matches.
          It expires on ${escapeHtml(expires)}.
        </p>
        <p style="margin:16px 0 0;font-size:12px;line-height:18px;color:#9b9ba4;word-break:break-all">
          Button not working? Copy this link: ${escapeHtml(inviteUrl)}
        </p>
      </td></tr>
    </table>
    <p style="margin:16px 0 0;font-size:12px;color:#9b9ba4">If you weren't expecting this, you can safely ignore this email.</p>
  </td></tr></table>
</body></html>`;

  return {
    subject: `${input.inviterName} invited you to ${input.workspaceName}`,
    text,
    html,
    inviteUrl,
  };
};

class DefaultEmailService implements EmailService {
  async sendWorkspaceInvitation(input: InvitationEmailInput): Promise<EmailDeliveryResult> {
    const message = buildInvitationEmail(input);

    if (!isSmtpConfigured()) {
      return {
        delivered: false,
        mode: 'unconfigured',
        reason: 'Email delivery is not configured (SMTP_HOST / SMTP_FROM missing).',
      };
    }

    try {
      await getTransporter().sendMail({
        from: env.SMTP_FROM,
        to: input.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      return { delivered: true, mode: 'smtp' };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown email error';
      console.error(`[email] Failed to send invitation to ${input.to}: ${reason}`);
      return { delivered: false, mode: 'smtp', reason: 'The email could not be sent. Share the invite link instead.' };
    }
  }
}

export const emailService: EmailService = new DefaultEmailService();
