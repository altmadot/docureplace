import { recordEsignConsent } from '@documenso/lib/server-only/tracking/record-esign-consent';

import { procedure } from '../../trpc';
import { ZRecordEsignConsentRequestSchema, ZRecordEsignConsentResponseSchema } from './record-esign-consent.types';

// Note that this is an unauthenticated public procedure route. The recipient token is the credential.
export const recordEsignConsentRoute = procedure
  .input(ZRecordEsignConsentRequestSchema)
  .output(ZRecordEsignConsentResponseSchema)
  .mutation(async ({ input, ctx }) => {
    const { token, signatureMethod } = input;

    return await recordEsignConsent({
      token,
      signatureMethod,
      requestMetadata: ctx.metadata.requestMetadata,
    });
  });
