// src/lib/resend.ts
import { Resend } from 'resend';

const key = process.env.RESEND_API_KEY;
export const resend = key ? new Resend(key) : null;

export async function sendInviteEmail(opts: {
  to: string;
  acceptUrl: string;
  householdName: string;
  invitedByName?: string | null;
}) {
  if (!resend) throw new Error('RESEND_API_KEY not configured');
  const from = process.env.INVITES_FROM || 'Houseflow <no-reply@galeahub.online>';

  const subject = `You're invited to ${opts.householdName} on Houseflow`;
  const text = [
    opts.invitedByName ? `${opts.invitedByName} invited you to join their household.` : `You’ve been invited to join a household.`,
    '',
    `Click the link to accept: ${opts.acceptUrl}`,
    '',
    `If you weren’t expecting this, you can ignore this email.`,
  ].join('\n');

  await resend.emails.send({
    from,
    to: opts.to,
    subject,
    text,
  });
}
