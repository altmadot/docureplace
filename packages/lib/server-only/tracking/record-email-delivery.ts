import { prisma } from '@documenso/prisma';

export type RecordEmailDeliveryOptions = {
  /**
   * The result of `sendMail`. Only transports that report a provider message id can be tracked.
   */
  sendResult: unknown;
  envelopeId: string;
  recipientId: number;
  emailType: string;
};

const extractProviderMessageId = (sendResult: unknown) => {
  if (typeof sendResult !== 'object' || sendResult === null || !('messageId' in sendResult)) {
    return null;
  }

  const { messageId } = sendResult;

  return typeof messageId === 'string' && messageId.length > 0 ? messageId : null;
};

/**
 * Remembers which envelope and recipient an outgoing email belongs to, so that open, click,
 * delivery and bounce webhooks from the mail provider can be matched back to it.
 *
 * Never throws: failing to record tracking must not stop or retry an email that already went out.
 */
export const recordEmailDelivery = async ({
  sendResult,
  envelopeId,
  recipientId,
  emailType,
}: RecordEmailDeliveryOptions) => {
  const providerMessageId = extractProviderMessageId(sendResult);

  if (!providerMessageId) {
    return;
  }

  await prisma.emailDelivery
    .upsert({
      where: {
        providerMessageId,
      },
      create: {
        providerMessageId,
        envelopeId,
        recipientId,
        emailType,
      },
      update: {},
    })
    .catch((err) => {
      console.error('[TRACKING]: Could not record email delivery', err);
    });
};
