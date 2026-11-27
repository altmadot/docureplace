/**
 * The exact statement a recipient agrees to before signing. It is copied into the audit log at
 * the moment of consent, so changing the wording here never rewrites what earlier signers agreed to.
 */
export const ESIGN_CONSENT_STATEMENT =
  'I agree to use electronic records and signatures. I understand that my electronic signature has the same legal effect as a handwritten signature, that I can ask the sender for a paper copy, and that I can decline to sign electronically by closing this page or choosing to reject the document.';

export const ESIGN_ADOPT_STATEMENT =
  'By selecting Adopt and Sign, I agree that the signature and initials shown will be the electronic representation of my signature and initials for all purposes when I use them on this document.';

export const ZEsignSignatureMethod = ['STYLE', 'DRAW', 'UPLOAD'] as const;

export type EsignSignatureMethod = (typeof ZEsignSignatureMethod)[number];
