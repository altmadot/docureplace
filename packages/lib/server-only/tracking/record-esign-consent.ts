import { prisma } from '@documenso/prisma';
import { EnvelopeType } from '@prisma/client';

import type { EsignSignatureMethod } from '../../constants/esign-consent';
import { ESIGN_ADOPT_STATEMENT, ESIGN_CONSENT_STATEMENT } from '../../constants/esign-consent';
import { AppError, AppErrorCode } from '../../errors/app-error';
import { DOCUMENT_AUDIT_LOG_TYPE } from '../../types/document-audit-logs';
import type { RequestMetadata } from '../../universal/extract-request-metadata';
import { createDocumentAuditLogData } from '../../utils/document-audit-logs';

export type RecordEsignConsentOptions = {
  token: string;
  signatureMethod?: EsignSignatureMethod;
  requestMetadata?: RequestMetadata;
};

/**
 * Records that a recipient agreed to sign electronically and adopted a signature.
 *
 * The timestamp is only ever set once; adopting a different signature later adds another audit
 * log entry but keeps the original consent time.
 */
export const recordEsignConsent = async ({ token, signatureMethod, requestMetadata }: RecordEsignConsentOptions) => {
  const recipient = await prisma.recipient.findFirst({
    where: {
      token,
      envelope: {
        type: EnvelopeType.DOCUMENT,
      },
    },
  });

  if (!recipient) {
    throw new AppError(AppErrorCode.NOT_FOUND, {
      message: 'Recipient not found',
    });
  }

  const consentedAt = recipient.esignConsentAt ?? new Date();

  await prisma.$transaction([
    prisma.recipient.update({
      where: {
        id: recipient.id,
      },
      data: {
        esignConsentAt: consentedAt,
      },
    }),
    prisma.documentAuditLog.create({
      data: createDocumentAuditLogData({
        type: DOCUMENT_AUDIT_LOG_TYPE.DOCUMENT_RECIPIENT_ESIGN_CONSENT,
        envelopeId: recipient.envelopeId,
        user: {
          name: recipient.name,
          email: recipient.email,
        },
        requestMetadata,
        data: {
          recipientId: recipient.id,
          recipientEmail: recipient.email,
          recipientName: recipient.name,
          recipientRole: recipient.role,
          consentText: `${ESIGN_CONSENT_STATEMENT} ${ESIGN_ADOPT_STATEMENT}`,
          signatureMethod,
        },
      }),
    }),
  ]);

  return {
    consentedAt,
  };
};
