import { ZEsignSignatureMethod } from '@documenso/lib/constants/esign-consent';
import { z } from 'zod';

export const ZRecordEsignConsentRequestSchema = z.object({
  token: z.string().min(1),
  signatureMethod: z.enum(ZEsignSignatureMethod).optional(),
});

export const ZRecordEsignConsentResponseSchema = z.object({
  consentedAt: z.date(),
});

export type TRecordEsignConsentRequest = z.infer<typeof ZRecordEsignConsentRequestSchema>;
export type TRecordEsignConsentResponse = z.infer<typeof ZRecordEsignConsentResponseSchema>;
