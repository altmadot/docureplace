import { prisma } from '@documenso/prisma';
import { z } from 'zod';

import { DOCUMENT_AUDIT_LOG_TYPE } from '../../types/document-audit-logs';
import { classifyAutomatedTraffic } from '../../universal/tracking/classify-automated-traffic';
import { createDocumentAuditLogData } from '../../utils/document-audit-logs';
import { notifySlack } from './notify-slack';

export const ZResendWebhookEventSchema = z.object({
  type: z.string(),
  created_at: z.string(),
  data: z
    .object({
      email_id: z.string(),
      click: z
        .object({
          ipAddress: z.string().optional(),
          link: z.string().optional(),
          timestamp: z.string().optional(),
          userAgent: z.string().optional(),
        })
        .optional(),
      bounce: z
        .object({
          message: z.string().optional(),
        })
        .optional(),
    })
    .passthrough(),
});

export type TResendWebhookEvent = z.infer<typeof ZResendWebhookEventSchema>;

export type HandleResendWebhookEventOptions = {
  event: TResendWebhookEvent;
  /**
   * The provider's id for this webhook message. Retries reuse it, which is how duplicates are dropped.
   */
  webhookEventId: string;
};

export type HandleResendWebhookEventResult = 'recorded' | 'duplicate' | 'ignored';

const parseDate = (value: string | undefined, fallback: Date) => {
  const date = value ? new Date(value) : fallback;

  return Number.isNaN(date.getTime()) ? fallback : date;
};

const toValidIpAddress = (value: string | undefined) => {
  const parsed = z.string().ip().safeParse(value);

  return parsed.success ? parsed.data : undefined;
};

/**
 * Turns a Resend email webhook into audit log entries on the envelope the email belongs to.
 *
 * Emails this instance did not send for a recipient (password resets, other apps sharing the
 * Resend account) have no `EmailDelivery` row and are ignored.
 */
export const handleResendWebhookEvent = async ({
  event,
  webhookEventId,
}: HandleResendWebhookEventOptions): Promise<HandleResendWebhookEventResult> => {
  const delivery = await prisma.emailDelivery.findUnique({
    where: {
      providerMessageId: event.data.email_id,
    },
    include: {
      recipient: true,
      envelope: {
        select: {
          id: true,
          title: true,
        },
      },
    },
  });

  if (!delivery) {
    return 'ignored';
  }

  const alreadyRecorded = await prisma.documentAuditLog.findFirst({
    where: {
      envelopeId: delivery.envelopeId,
      data: {
        path: ['webhookEventId'],
        equals: webhookEventId,
      },
    },
    select: {
      id: true,
    },
  });

  if (alreadyRecorded) {
    return 'duplicate';
  }

  const { recipient, envelope } = delivery;

  const occurredAt = parseDate(event.data.click?.timestamp ?? event.created_at, new Date());
  const secondsSinceSent = (occurredAt.getTime() - delivery.createdAt.getTime()) / 1000;

  const baseData = {
    recipientId: recipient.id,
    recipientEmail: recipient.email,
    recipientName: recipient.name,
    recipientRole: recipient.role,
    emailType: delivery.emailType,
    providerMessageId: delivery.providerMessageId,
    webhookEventId,
  };

  const recipientLabel = recipient.name || recipient.email;

  if (event.type === 'email.delivered') {
    if (delivery.deliveredAt) {
      return 'duplicate';
    }

    await prisma.$transaction([
      prisma.emailDelivery.update({
        where: {
          id: delivery.id,
        },
        data: {
          deliveredAt: occurredAt,
        },
      }),
      prisma.documentAuditLog.create({
        data: createDocumentAuditLogData({
          type: DOCUMENT_AUDIT_LOG_TYPE.EMAIL_DELIVERED,
          envelopeId: envelope.id,
          data: {
            ...baseData,
            likelyAutomated: false,
          },
        }),
      }),
    ]);

    return 'recorded';
  }

  if (event.type === 'email.bounced') {
    if (delivery.bouncedAt) {
      return 'duplicate';
    }

    await prisma.$transaction([
      prisma.emailDelivery.update({
        where: {
          id: delivery.id,
        },
        data: {
          bouncedAt: occurredAt,
        },
      }),
      prisma.documentAuditLog.create({
        data: createDocumentAuditLogData({
          type: DOCUMENT_AUDIT_LOG_TYPE.EMAIL_BOUNCED,
          envelopeId: envelope.id,
          data: {
            ...baseData,
            likelyAutomated: false,
            bounceReason: event.data.bounce?.message,
          },
        }),
      }),
    ]);

    await notifySlack({
      text: `:warning: The email to ${recipientLabel} (${recipient.email}) for "${envelope.title}" bounced. Check the address and resend.`,
    });

    return 'recorded';
  }

  if (event.type === 'email.opened') {
    // Resend reports no IP or user agent for opens, so timing is the only signal available.
    const classification = classifyAutomatedTraffic({
      kind: 'email-open',
      secondsSinceSent,
    });

    const isFirstOpen = delivery.openCount === 0;

    await prisma.emailDelivery.update({
      where: {
        id: delivery.id,
      },
      data: {
        openCount: {
          increment: 1,
        },
        firstOpenedAt: delivery.firstOpenedAt ?? occurredAt,
      },
    });

    // Mail clients re-request the pixel every time the message is shown. Only the first is worth a timeline entry.
    if (!isFirstOpen) {
      return 'recorded';
    }

    await prisma.documentAuditLog.create({
      data: createDocumentAuditLogData({
        type: DOCUMENT_AUDIT_LOG_TYPE.EMAIL_OPENED,
        envelopeId: envelope.id,
        data: {
          ...baseData,
          likelyAutomated: classification.likelyAutomated,
          automatedReason: classification.reason,
        },
      }),
    });

    return 'recorded';
  }

  if (event.type === 'email.clicked') {
    const classification = classifyAutomatedTraffic({
      kind: 'email-click',
      userAgent: event.data.click?.userAgent,
      ipAddress: event.data.click?.ipAddress,
      secondsSinceSent,
    });

    await prisma.$transaction([
      prisma.emailDelivery.update({
        where: {
          id: delivery.id,
        },
        data: {
          clickCount: {
            increment: 1,
          },
          firstClickedAt: delivery.firstClickedAt ?? occurredAt,
        },
      }),
      prisma.documentAuditLog.create({
        data: createDocumentAuditLogData({
          type: DOCUMENT_AUDIT_LOG_TYPE.EMAIL_LINK_CLICKED,
          envelopeId: envelope.id,
          requestMetadata: {
            ipAddress: toValidIpAddress(event.data.click?.ipAddress),
            userAgent: event.data.click?.userAgent,
          },
          data: {
            ...baseData,
            likelyAutomated: classification.likelyAutomated,
            automatedReason: classification.reason,
            link: event.data.click?.link,
          },
        }),
      }),
    ]);

    return 'recorded';
  }

  return 'ignored';
};
