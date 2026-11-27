import { ZEnvelopeTrackingSchema } from '@documenso/lib/types/envelope-tracking';
import { z } from 'zod';

export const ZGetEnvelopeTrackingRequestSchema = z.object({
  envelopeId: z.string(),
});

export const ZGetEnvelopeTrackingResponseSchema = ZEnvelopeTrackingSchema;

export type TGetEnvelopeTrackingRequest = z.infer<typeof ZGetEnvelopeTrackingRequestSchema>;
export type TGetEnvelopeTrackingResponse = z.infer<typeof ZGetEnvelopeTrackingResponseSchema>;
