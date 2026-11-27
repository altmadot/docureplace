import { z } from 'zod';

export const ZRecordPageViewsRequestSchema = z.object({
  token: z.string().min(1),
  envelopeItemId: z.string().min(1),
  views: z
    .array(
      z.object({
        page: z.number().int().min(1).max(5000),
        msVisible: z.number().min(0),
      }),
    )
    .min(1)
    .max(200),
});

export const ZRecordPageViewsResponseSchema = z.void();

export type TRecordPageViewsRequest = z.infer<typeof ZRecordPageViewsRequestSchema>;
