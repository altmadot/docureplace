import { prisma } from '@documenso/prisma';
import { SigningStatus, WebhookTriggerEvents } from '@prisma/client';

import { NEXT_PUBLIC_WEBAPP_URL } from '../../constants/app';
import { ZWebhookDocumentSchema } from '../../types/webhook-payload';
import { env } from '../../utils/env';
import { formatDocumentsPath } from '../../utils/teams';
import { notifySlack } from './notify-slack';

export type NotifySlackForWebhookEventOptions = {
  event: WebhookTriggerEvents;
  data: Record<string, unknown>;
};

type SlackRecipient = {
  name: string;
  email: string;
};

const formatNames = (recipients: SlackRecipient[]) => {
  const names = recipients.map((recipient) => recipient.name || recipient.email);

  return names.length > 0 ? names.join(', ') : 'A recipient';
};

/**
 * Sends the sender's Slack channel a line when a recipient signs or declines a document.
 *
 * "Opened" is announced from the first page-view report instead (see `recordPageViews`), because
 * the webhook for it also fires when a mail scanner fetches the signing link.
 */
export const notifySlackForWebhookEvent = async ({ event, data }: NotifySlackForWebhookEventOptions) => {
  if (!env('NEXT_PRIVATE_SLACK_WEBHOOK_URL')) {
    return;
  }

  const parsed = ZWebhookDocumentSchema.safeParse(data);

  if (!parsed.success) {
    return;
  }

  const document = parsed.data;

  const signers = document.recipients.filter((recipient) => recipient.signingStatus === SigningStatus.SIGNED);
  const rejecters = document.recipients.filter((recipient) => recipient.signingStatus === SigningStatus.REJECTED);

  const rejectionReason = rejecters.find((recipient) => recipient.rejectionReason)?.rejectionReason;

  const message = {
    [WebhookTriggerEvents.DOCUMENT_SIGNED]: `:lower_left_fountain_pen: ${formatNames(signers)} signed "${document.title}".`,
    [WebhookTriggerEvents.DOCUMENT_COMPLETED]: `:white_check_mark: "${document.title}" is complete. Everyone has signed and the sealed PDF is ready.`,
    [WebhookTriggerEvents.DOCUMENT_REJECTED]: `:x: ${formatNames(rejecters)} declined "${document.title}"${rejectionReason ? `: ${rejectionReason}` : '.'}`,
    [WebhookTriggerEvents.RECIPIENT_EXPIRED]: `:hourglass: The signing window on "${document.title}" expired before everyone signed.`,
  }[event as string];

  if (!message) {
    return;
  }

  const team = document.teamId
    ? await prisma.team.findUnique({
        where: {
          id: document.teamId,
        },
        select: {
          url: true,
        },
      })
    : null;

  const link = team ? `${NEXT_PUBLIC_WEBAPP_URL()}${formatDocumentsPath(team.url)}/${document.envelopeId}` : null;

  await notifySlack({
    text: link ? `${message} <${link}|View activity>` : message,
  });
};
