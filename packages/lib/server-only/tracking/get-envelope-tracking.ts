import { prisma } from '@documenso/prisma';
import { RecipientRole, SigningStatus } from '@prisma/client';

import { DOCUMENT_AUDIT_LOG_TYPE } from '../../types/document-audit-logs';
import type { TEnvelopeTracking, TRecipientTracking, TRecipientTrackingStage } from '../../types/envelope-tracking';
import { isRecipientExpired } from '../../utils/recipients';
import { lookupIpLocations } from './lookup-ip-location';

export type GetEnvelopeTrackingOptions = {
  /**
   * The caller must already have checked that the user may see this envelope.
   */
  envelopeId: string;
};

const RECIPIENT_ACTIVITY_LOG_TYPES = [
  DOCUMENT_AUDIT_LOG_TYPE.DOCUMENT_OPENED,
  DOCUMENT_AUDIT_LOG_TYPE.DOCUMENT_VIEWED,
  DOCUMENT_AUDIT_LOG_TYPE.DOCUMENT_RECIPIENT_ESIGN_CONSENT,
  DOCUMENT_AUDIT_LOG_TYPE.DOCUMENT_FIELD_INSERTED,
  DOCUMENT_AUDIT_LOG_TYPE.DOCUMENT_RECIPIENT_COMPLETED,
  DOCUMENT_AUDIT_LOG_TYPE.DOCUMENT_RECIPIENT_REJECTED,
  DOCUMENT_AUDIT_LOG_TYPE.EMAIL_LINK_CLICKED,
];

const readRecipientId = (data: unknown) => {
  if (typeof data !== 'object' || data === null || !('recipientId' in data)) {
    return null;
  }

  return typeof data.recipientId === 'number' ? data.recipientId : null;
};

const readLikelyAutomated = (data: unknown) => {
  return typeof data === 'object' && data !== null && 'likelyAutomated' in data && data.likelyAutomated === true;
};

/**
 * Summarises, per recipient, how far a sent document has got: delivered, opened, clicked,
 * viewed, read, signed.
 */
export const getEnvelopeTracking = async ({ envelopeId }: GetEnvelopeTrackingOptions): Promise<TEnvelopeTracking> => {
  const [recipients, deliveries, pageViews, auditLogs] = await Promise.all([
    prisma.recipient.findMany({
      where: {
        envelopeId,
      },
      include: {
        fields: {
          select: {
            inserted: true,
          },
        },
      },
      orderBy: {
        id: 'asc',
      },
    }),
    prisma.emailDelivery.findMany({
      where: {
        envelopeId,
      },
      orderBy: {
        createdAt: 'asc',
      },
    }),
    prisma.recipientPageView.findMany({
      where: {
        envelopeId,
      },
      orderBy: [
        {
          envelopeItemId: 'asc',
        },
        {
          page: 'asc',
        },
      ],
    }),
    prisma.documentAuditLog.findMany({
      where: {
        envelopeId,
        type: {
          in: RECIPIENT_ACTIVITY_LOG_TYPES,
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    }),
  ]);

  const locations = await lookupIpLocations(auditLogs.map((log) => log.ipAddress));

  const trackedRecipients = recipients
    .filter((recipient) => recipient.role !== RecipientRole.CC)
    .map((recipient): TRecipientTracking => {
      const recipientDeliveries = deliveries.filter((delivery) => delivery.recipientId === recipient.id);
      const recipientPageViews = pageViews.filter((view) => view.recipientId === recipient.id);
      const recipientLogs = auditLogs.filter((log) => readRecipientId(log.data) === recipient.id);

      const pageVisits = recipientLogs.filter((log) => log.type === DOCUMENT_AUDIT_LOG_TYPE.DOCUMENT_VIEWED);
      const clicks = recipientLogs.filter((log) => log.type === DOCUMENT_AUDIT_LOG_TYPE.EMAIL_LINK_CLICKED);
      const humanClicks = clicks.filter((log) => !readLikelyAutomated(log.data));

      const firstOf = (dates: Array<Date | null>) => {
        const known = dates.filter((date): date is Date => date !== null);

        return known.length > 0 ? new Date(Math.min(...known.map((date) => date.getTime()))) : null;
      };

      const emailDeliveredAt = firstOf(recipientDeliveries.map((delivery) => delivery.deliveredAt));
      const emailBouncedAt = firstOf(recipientDeliveries.map((delivery) => delivery.bouncedAt));
      const emailFirstOpenedAt = firstOf(recipientDeliveries.map((delivery) => delivery.firstOpenedAt));
      const emailOpenCount = recipientDeliveries.reduce((total, delivery) => total + delivery.openCount, 0);

      const fieldsTotal = recipient.fields.length;
      const fieldsCompleted = recipient.fields.filter((field) => field.inserted).length;

      // The most recent thing the recipient did from their own browser, which is where "where and on what" comes from.
      const lastBrowserLog = recipientLogs
        .filter((log) => log.type !== DOCUMENT_AUDIT_LOG_TYPE.EMAIL_LINK_CLICKED && log.ipAddress)
        .at(-1);

      // A request for the signing page can come from a link scanner. Time on screen can only be
      // reported by a real browser with the tab visible, so that is what counts as viewed.
      const hasReadDocument = recipientPageViews.length > 0;

      const stage = ((): TRecipientTrackingStage => {
        if (recipient.signingStatus === SigningStatus.SIGNED) {
          return 'SIGNED';
        }

        if (recipient.signingStatus === SigningStatus.REJECTED) {
          return 'DECLINED';
        }

        if (isRecipientExpired(recipient)) {
          return 'EXPIRED';
        }

        if (fieldsCompleted > 0 || recipient.esignConsentAt) {
          return 'SIGNING';
        }

        if (hasReadDocument) {
          return 'VIEWED';
        }

        if (humanClicks.length > 0 || pageVisits.length > 0) {
          return 'LINK_CLICKED';
        }

        if (emailBouncedAt) {
          return 'BOUNCED';
        }

        if (emailOpenCount > 0) {
          return 'EMAIL_OPENED';
        }

        if (emailDeliveredAt) {
          return 'DELIVERED';
        }

        return recipient.sentAt ? 'SENT' : 'NOT_SENT';
      })();

      return {
        recipientId: recipient.id,
        name: recipient.name,
        email: recipient.email,
        role: recipient.role,
        stage,
        sentAt: recipient.sentAt,
        emailDeliveredAt,
        emailBouncedAt,
        emailFirstOpenedAt,
        emailOpenCount,
        emailFirstClickedAt: humanClicks[0]?.createdAt ?? null,
        emailClickCount: humanClicks.length,
        emailAutomatedClickCount: clicks.length - humanClicks.length,
        signingPageFirstOpenedAt: pageVisits[0]?.createdAt ?? null,
        signingPageLastOpenedAt: pageVisits.at(-1)?.createdAt ?? null,
        signingPageVisitCount: pageVisits.length,
        consentedAt: recipient.esignConsentAt,
        pagesViewed: recipientPageViews.map((view) => ({
          envelopeItemId: view.envelopeItemId,
          page: view.page,
          msVisible: view.msVisible,
        })),
        totalMsVisible: recipientPageViews.reduce((total, view) => total + view.msVisible, 0),
        fieldsCompleted,
        fieldsTotal,
        signedAt: recipient.signedAt,
        rejectionReason: recipient.rejectionReason,
        lastIpAddress: lastBrowserLog?.ipAddress ?? null,
        lastLocation: lastBrowserLog?.ipAddress ? (locations.get(lastBrowserLog.ipAddress)?.label ?? null) : null,
        lastUserAgent: lastBrowserLog?.userAgent ?? null,
      };
    });

  return {
    envelopeId,
    recipients: trackedRecipients,
  };
};
