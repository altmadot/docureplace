import { randomUUID } from 'node:crypto';

import { prisma } from '@documenso/prisma';
import { RecipientRole } from '@prisma/client';

import { NEXT_PUBLIC_WEBAPP_URL } from '../../constants/app';
import { AppError, AppErrorCode } from '../../errors/app-error';
import { env } from '../../utils/env';
import { handleResendWebhookEvent } from './handle-resend-webhook-event';

export const SIMULATED_EMAIL_EVENTS = ['delivered', 'opened', 'clicked', 'scanner-clicked', 'bounced'] as const;

export type SimulatedEmailEvent = (typeof SIMULATED_EMAIL_EVENTS)[number];

/**
 * Simulator mode is on exactly when emails are being captured instead of sent.
 */
export const isSimulatorMode = () => env('NEXT_PRIVATE_SMTP_TRANSPORT') === 'simulator';

const assertSimulatorMode = () => {
  if (!isSimulatorMode()) {
    throw new AppError(AppErrorCode.UNAUTHORIZED, {
      message: 'Simulator mode is not enabled',
    });
  }
};

export type GetEnvelopeSimulatorOptions = {
  /**
   * The caller must already have checked that the user may see this envelope.
   */
  envelopeId: string;
};

/**
 * Everything the simulator panel needs for one document: each recipient's signing link and the
 * captured emails addressed to them or to the sender.
 */
export const getEnvelopeSimulator = async ({ envelopeId }: GetEnvelopeSimulatorOptions) => {
  if (!isSimulatorMode()) {
    return {
      isEnabled: false,
      recipients: [],
      emails: [],
    };
  }

  const envelope = await prisma.envelope.findUniqueOrThrow({
    where: {
      id: envelopeId,
    },
    include: {
      recipients: {
        orderBy: {
          id: 'asc',
        },
      },
      emailDeliveries: true,
      user: {
        select: {
          email: true,
        },
      },
    },
  });

  const addresses = [...envelope.recipients.map((recipient) => recipient.email), envelope.user.email];

  const emails = await prisma.simulatedEmail.findMany({
    where: {
      createdAt: {
        gte: envelope.createdAt,
      },
      toAddresses: {
        hasSome: addresses,
      },
      // Other documents email the same people. Only this document's title ties an email to it.
      OR: [
        {
          messageId: {
            in: envelope.emailDeliveries.map((delivery) => delivery.providerMessageId),
          },
        },
        {
          html: {
            contains: envelope.title,
          },
        },
      ],
    },
    orderBy: {
      createdAt: 'asc',
    },
  });

  return {
    isEnabled: true,
    recipients: envelope.recipients
      .filter((recipient) => recipient.role !== RecipientRole.CC)
      .map((recipient) => ({
        recipientId: recipient.id,
        name: recipient.name,
        email: recipient.email,
        signingUrl: `${NEXT_PUBLIC_WEBAPP_URL()}/sign/${recipient.token}`,
      })),
    emails: emails.map((email) => ({
      id: email.id,
      toAddresses: email.toAddresses,
      subject: email.subject,
      attachmentNames: email.attachmentNames,
      createdAt: email.createdAt,
      // Only emails with a delivery record can have provider events simulated against them.
      isTrackable: envelope.emailDeliveries.some((delivery) => delivery.providerMessageId === email.messageId),
    })),
  };
};

export type GetSimulatedEmailHtmlOptions = {
  envelopeId: string;
  emailId: string;
};

export const getSimulatedEmailHtml = async ({ envelopeId, emailId }: GetSimulatedEmailHtmlOptions) => {
  assertSimulatorMode();

  const { emails } = await getEnvelopeSimulator({ envelopeId });

  if (!emails.some((email) => email.id === emailId)) {
    throw new AppError(AppErrorCode.NOT_FOUND);
  }

  const email = await prisma.simulatedEmail.findUniqueOrThrow({
    where: {
      id: emailId,
    },
  });

  return {
    subject: email.subject,
    fromAddress: email.fromAddress,
    toAddresses: email.toAddresses,
    html: email.html,
  };
};

export type SimulateEmailEventOptions = {
  envelopeId: string;
  emailId: string;
  event: SimulatedEmailEvent;
};

const HUMAN_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

const SCANNER_USER_AGENT = 'Mozilla/5.0 (compatible; Barracuda Sentinel; link scanner)';

/**
 * Feeds a made-up provider event through the same handler real Resend webhooks use, so the
 * tracking panel reacts exactly as it would in production.
 */
export const simulateEmailEvent = async ({ envelopeId, emailId, event }: SimulateEmailEventOptions) => {
  assertSimulatorMode();

  const email = await prisma.simulatedEmail.findUniqueOrThrow({
    where: {
      id: emailId,
    },
  });

  const delivery = await prisma.emailDelivery.findFirst({
    where: {
      envelopeId,
      providerMessageId: email.messageId,
    },
  });

  if (!delivery) {
    throw new AppError(AppErrorCode.INVALID_REQUEST, {
      message: 'This email is not tracked',
    });
  }

  const now = new Date().toISOString();

  const type = {
    delivered: 'email.delivered',
    opened: 'email.opened',
    clicked: 'email.clicked',
    'scanner-clicked': 'email.clicked',
    bounced: 'email.bounced',
  }[event];

  const isClick = event === 'clicked' || event === 'scanner-clicked';

  return await handleResendWebhookEvent({
    webhookEventId: `sim_${randomUUID()}`,
    event: {
      type,
      created_at: now,
      data: {
        email_id: email.messageId,
        click: isClick
          ? {
              ipAddress: event === 'clicked' ? '76.33.10.2' : '64.235.150.10',
              link: `${NEXT_PUBLIC_WEBAPP_URL()}/sign`,
              timestamp: now,
              userAgent: event === 'clicked' ? HUMAN_USER_AGENT : SCANNER_USER_AGENT,
            }
          : undefined,
        bounce:
          event === 'bounced'
            ? {
                message: 'Simulated bounce: the mailbox does not exist',
              }
            : undefined,
      },
    },
  });
};
