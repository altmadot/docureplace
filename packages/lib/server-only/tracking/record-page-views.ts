import { prisma } from '@documenso/prisma';
import { EnvelopeType } from '@prisma/client';

import { AppError, AppErrorCode } from '../../errors/app-error';
import { fireAndForget } from '../../universal/fire-and-forget';
import { notifySlack } from './notify-slack';

export type PageViewReport = {
  page: number;
  /**
   * Milliseconds the page was on screen since the previous report.
   */
  msVisible: number;
};

export type RecordPageViewsOptions = {
  token: string;
  envelopeItemId: string;
  views: PageViewReport[];
};

// The signing page reports every few seconds. Anything far above that interval is a client
// clock jump or a forged request, so it is clamped instead of trusted.
export const MAX_MS_PER_REPORT = 60_000;

/**
 * Adds to the time a recipient has had each page of a document on screen.
 */
export const recordPageViews = async ({ token, envelopeItemId, views }: RecordPageViewsOptions) => {
  const recipient = await prisma.recipient.findFirst({
    where: {
      token,
      envelope: {
        type: EnvelopeType.DOCUMENT,
        envelopeItems: {
          some: {
            id: envelopeItemId,
          },
        },
      },
    },
    select: {
      id: true,
      envelopeId: true,
      name: true,
      email: true,
      envelope: {
        select: {
          title: true,
        },
      },
    },
  });

  if (!recipient) {
    throw new AppError(AppErrorCode.NOT_FOUND, {
      message: 'Recipient or document not found',
    });
  }

  const hasViewedBefore = await prisma.recipientPageView.findFirst({
    where: {
      recipientId: recipient.id,
    },
    select: {
      id: true,
    },
  });

  const now = new Date();

  await prisma.$transaction(
    views.map((view) => {
      const msVisible = Math.min(Math.max(Math.round(view.msVisible), 0), MAX_MS_PER_REPORT);

      return prisma.recipientPageView.upsert({
        where: {
          recipientId_envelopeItemId_page: {
            recipientId: recipient.id,
            envelopeItemId,
            page: view.page,
          },
        },
        create: {
          envelopeId: recipient.envelopeId,
          recipientId: recipient.id,
          envelopeItemId,
          page: view.page,
          msVisible,
          firstViewedAt: now,
          lastViewedAt: now,
        },
        update: {
          msVisible: {
            increment: msVisible,
          },
          lastViewedAt: now,
        },
      });
    }),
  );
  if (!hasViewedBefore) {
    fireAndForget(async () =>
      notifySlack({
        text: `:eyes: ${recipient.name || recipient.email} is reading "${recipient.envelope.title}" right now.`,
      }),
    );
  }
};
