import { randomUUID } from 'node:crypto';

import { prisma } from '@documenso/prisma';
import type { SentMessageInfo, Transport } from 'nodemailer';
import type MailMessage from 'nodemailer/lib/mailer/mail-message';

/**
 * A transport that sends nothing. Every email is stored in the `SimulatedEmail` table so the
 * whole send, open and sign flow can be walked through without a mail provider or real inboxes.
 *
 * Selected with `NEXT_PRIVATE_SMTP_TRANSPORT="simulator"`.
 */
export const SimulatorTransport = {
  makeTransport: (): Transport<SentMessageInfo> => ({
    name: 'SimulatorTransport',
    version: '1.0.0',
    send: (mail: MailMessage, callback: (_err: Error | null, _info?: SentMessageInfo) => void) => {
      const messageId = `sim_${randomUUID()}`;
      const envelope = mail.message.getEnvelope();

      const attachmentNames = (mail.data.attachments ?? []).map((attachment) => attachment.filename || 'attachment');

      prisma.simulatedEmail
        .create({
          data: {
            messageId,
            toAddresses: envelope.to,
            fromAddress: envelope.from || '',
            subject: mail.data.subject ?? '',
            html: mail.data.html?.toString() ?? '',
            attachmentNames: attachmentNames.map(String),
          },
        })
        .then(() => {
          callback(null, {
            messageId,
            envelope,
            accepted: envelope.to,
            rejected: [],
            pending: [],
            response: 'Captured by simulator',
          });
        })
        .catch((err) => {
          callback(err instanceof Error ? err : new Error(String(err)));
        });
    },
  }),
};
