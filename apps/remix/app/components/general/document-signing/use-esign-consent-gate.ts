import { isSignatureFieldType } from '@documenso/prisma/guards/is-signature-field';
import { EnvelopeType, RecipientRole } from '@prisma/client';

import { useEmbedSigningContext } from '~/components/embed/embed-signing-context';

import { useRequiredEnvelopeSigningContext } from './envelope-signing-provider';

/**
 * Whether the recipient still has to agree to sign electronically before they can fill in
 * fields or complete the document.
 *
 * Embedded signing and direct templates are left alone: the embedding app owns that experience,
 * and a direct template has no recipient record to hold the consent until it is submitted.
 */
export const useEsignConsentGate = () => {
  const { envelope, recipient, recipientFields, signature, esignConsentAt, setIsAdoptDialogOpen } =
    useRequiredEnvelopeSigningContext();

  const isEmbed = useEmbedSigningContext() !== null;

  const isConsentingRole = recipient.role === RecipientRole.SIGNER || recipient.role === RecipientRole.APPROVER;

  const isGated = !isEmbed && envelope.type === EnvelopeType.DOCUMENT && isConsentingRole;

  // The adopted signature lives in the page until the first signature field is signed, so a
  // signer who reloads in between has consented but has nothing to place yet.
  const isMissingSignature =
    !signature && recipientFields.some((field) => isSignatureFieldType(field.type) && !field.inserted);

  const hasConsented = esignConsentAt !== null;

  return {
    hasConsented,
    needsConsent: isGated && (!hasConsented || isMissingSignature),
    openAdoptDialog: () => setIsAdoptDialogOpen(true),
  };
};
