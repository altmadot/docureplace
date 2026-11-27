import { z } from 'zod';

export const ZRecipientTrackingStageSchema = z.enum([
  'NOT_SENT',
  'SENT',
  'DELIVERED',
  'BOUNCED',
  'EMAIL_OPENED',
  'LINK_CLICKED',
  'VIEWED',
  'SIGNING',
  'SIGNED',
  'DECLINED',
  'EXPIRED',
]);

export type TRecipientTrackingStage = z.infer<typeof ZRecipientTrackingStageSchema>;

export const ZRecipientTrackingSchema = z.object({
  recipientId: z.number(),
  name: z.string(),
  email: z.string(),
  role: z.string(),
  stage: ZRecipientTrackingStageSchema,

  sentAt: z.date().nullable(),
  emailDeliveredAt: z.date().nullable(),
  emailBouncedAt: z.date().nullable(),

  // Email opens are a hint only. Mail apps and scanners load the tracking image without a person reading.
  emailFirstOpenedAt: z.date().nullable(),
  emailOpenCount: z.number(),

  // Clicks that did not look like a security scanner.
  emailFirstClickedAt: z.date().nullable(),
  emailClickCount: z.number(),
  emailAutomatedClickCount: z.number(),

  signingPageFirstOpenedAt: z.date().nullable(),
  signingPageLastOpenedAt: z.date().nullable(),
  signingPageVisitCount: z.number(),

  consentedAt: z.date().nullable(),

  pagesViewed: z.array(
    z.object({
      envelopeItemId: z.string(),
      page: z.number(),
      msVisible: z.number(),
    }),
  ),
  totalMsVisible: z.number(),

  fieldsCompleted: z.number(),
  fieldsTotal: z.number(),

  signedAt: z.date().nullable(),
  rejectionReason: z.string().nullable(),

  lastIpAddress: z.string().nullable(),
  lastLocation: z.string().nullable(),
  lastUserAgent: z.string().nullable(),
});

export type TRecipientTracking = z.infer<typeof ZRecipientTrackingSchema>;

export const ZEnvelopeTrackingSchema = z.object({
  envelopeId: z.string(),
  recipients: z.array(ZRecipientTrackingSchema),
});

export type TEnvelopeTracking = z.infer<typeof ZEnvelopeTrackingSchema>;
