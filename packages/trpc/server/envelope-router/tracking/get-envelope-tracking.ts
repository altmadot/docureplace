import { AppError, AppErrorCode } from '@documenso/lib/errors/app-error';
import { getEnvelopeWhereInput } from '@documenso/lib/server-only/envelope/get-envelope-by-id';
import { getEnvelopeTracking } from '@documenso/lib/server-only/tracking/get-envelope-tracking';
import { prisma } from '@documenso/prisma';
import { EnvelopeType } from '@prisma/client';

import { authenticatedProcedure } from '../../trpc';
import { ZGetEnvelopeTrackingRequestSchema, ZGetEnvelopeTrackingResponseSchema } from './get-envelope-tracking.types';

// Internal route - not intended for public API usage
export const getEnvelopeTrackingRoute = authenticatedProcedure
  .input(ZGetEnvelopeTrackingRequestSchema)
  .output(ZGetEnvelopeTrackingResponseSchema)
  .query(async ({ input, ctx }) => {
    const { envelopeId } = input;

    ctx.logger.info({
      input: {
        envelopeId,
      },
    });

    const { envelopeWhereInput } = await getEnvelopeWhereInput({
      id: {
        type: 'envelopeId',
        id: envelopeId,
      },
      type: EnvelopeType.DOCUMENT,
      userId: ctx.user.id,
      teamId: ctx.teamId,
    });

    const envelope = await prisma.envelope.findUnique({
      where: envelopeWhereInput,
      select: {
        id: true,
      },
    });

    if (!envelope) {
      throw new AppError(AppErrorCode.NOT_FOUND);
    }

    return await getEnvelopeTracking({
      envelopeId: envelope.id,
    });
  });
