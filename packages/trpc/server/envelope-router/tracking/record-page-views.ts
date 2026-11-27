import { recordPageViews } from '@documenso/lib/server-only/tracking/record-page-views';

import { procedure } from '../../trpc';
import { ZRecordPageViewsRequestSchema, ZRecordPageViewsResponseSchema } from './record-page-views.types';

// Note that this is an unauthenticated public procedure route. The recipient token is the credential.
export const recordPageViewsRoute = procedure
  .input(ZRecordPageViewsRequestSchema)
  .output(ZRecordPageViewsResponseSchema)
  .mutation(async ({ input }) => {
    const { token, envelopeItemId, views } = input;

    await recordPageViews({
      token,
      envelopeItemId,
      views,
    });
  });
