import { SIMULATED_EMAIL_EVENTS } from '@documenso/lib/server-only/tracking/simulator';
import { z } from 'zod';

export const ZGetEnvelopeSimulatorRequestSchema = z.object({
  envelopeId: z.string(),
});

export const ZGetEnvelopeSimulatorResponseSchema = z.object({
  isEnabled: z.boolean(),
  recipients: z.array(
    z.object({
      recipientId: z.number(),
      name: z.string(),
      email: z.string(),
      signingUrl: z.string(),
    }),
  ),
  emails: z.array(
    z.object({
      id: z.string(),
      toAddresses: z.array(z.string()),
      subject: z.string(),
      attachmentNames: z.array(z.string()),
      createdAt: z.date(),
      isTrackable: z.boolean(),
    }),
  ),
});

export const ZGetSimulatedEmailRequestSchema = z.object({
  envelopeId: z.string(),
  emailId: z.string(),
});

export const ZGetSimulatedEmailResponseSchema = z.object({
  subject: z.string(),
  fromAddress: z.string(),
  toAddresses: z.array(z.string()),
  html: z.string(),
});

export const ZSimulateEmailEventRequestSchema = z.object({
  envelopeId: z.string(),
  emailId: z.string(),
  event: z.enum(SIMULATED_EMAIL_EVENTS),
});

export const ZSimulateEmailEventResponseSchema = z.object({
  result: z.enum(['recorded', 'duplicate', 'ignored']),
});
