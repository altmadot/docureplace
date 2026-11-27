import { AppError, AppErrorCode } from '@documenso/lib/errors/app-error';
import { getEnvelopeWhereInput } from '@documenso/lib/server-only/envelope/get-envelope-by-id';
import {
  getEnvelopeSimulator,
  getSimulatedEmailHtml,
  simulateEmailEvent,
} from '@documenso/lib/server-only/tracking/simulator';
import { prisma } from '@documenso/prisma';
import { EnvelopeType } from '@prisma/client';

import { authenticatedProcedure } from '../../trpc';
import {
  ZGetEnvelopeSimulatorRequestSchema,
  ZGetEnvelopeSimulatorResponseSchema,
  ZGetSimulatedEmailRequestSchema,
  ZGetSimulatedEmailResponseSchema,
  ZSimulateEmailEventRequestSchema,
  ZSimulateEmailEventResponseSchema,
} from './simulator.types';

type AssertEnvelopeAccessOptions = {
  envelopeId: string;
  userId: number;
  teamId: number;
};

const assertEnvelopeAccess = async ({ envelopeId, userId, teamId }: AssertEnvelopeAccessOptions) => {
  const { envelopeWhereInput } = await getEnvelopeWhereInput({
    id: {
      type: 'envelopeId',
      id: envelopeId,
    },
    type: EnvelopeType.DOCUMENT,
    userId,
    teamId,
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

  return envelope;
};

// Internal routes - only functional when the mail transport is set to "simulator".
export const getEnvelopeSimulatorRoute = authenticatedProcedure
  .input(ZGetEnvelopeSimulatorRequestSchema)
  .output(ZGetEnvelopeSimulatorResponseSchema)
  .query(async ({ input, ctx }) => {
    const envelope = await assertEnvelopeAccess({
      envelopeId: input.envelopeId,
      userId: ctx.user.id,
      teamId: ctx.teamId,
    });

    return await getEnvelopeSimulator({
      envelopeId: envelope.id,
    });
  });

export const getSimulatedEmailRoute = authenticatedProcedure
  .input(ZGetSimulatedEmailRequestSchema)
  .output(ZGetSimulatedEmailResponseSchema)
  .query(async ({ input, ctx }) => {
    const envelope = await assertEnvelopeAccess({
      envelopeId: input.envelopeId,
      userId: ctx.user.id,
      teamId: ctx.teamId,
    });

    return await getSimulatedEmailHtml({
      envelopeId: envelope.id,
      emailId: input.emailId,
    });
  });

export const simulateEmailEventRoute = authenticatedProcedure
  .input(ZSimulateEmailEventRequestSchema)
  .output(ZSimulateEmailEventResponseSchema)
  .mutation(async ({ input, ctx }) => {
    const envelope = await assertEnvelopeAccess({
      envelopeId: input.envelopeId,
      userId: ctx.user.id,
      teamId: ctx.teamId,
    });

    const result = await simulateEmailEvent({
      envelopeId: envelope.id,
      emailId: input.emailId,
      event: input.event,
    });

    return {
      result,
    };
  });
