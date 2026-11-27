import { createHmac, timingSafeEqual } from 'node:crypto';

export type VerifySvixSignatureOptions = {
  secret: string;
  body: string;
  svixId: string | null;
  svixTimestamp: string | null;
  svixSignature: string | null;
  now?: Date;
};

// Rejecting old timestamps stops a captured webhook from being replayed later.
const TOLERANCE_SECONDS = 5 * 60;

/**
 * Verifies a webhook signed with the Svix scheme, which is what Resend uses.
 *
 * https://docs.svix.com/receiving/verifying-payloads/how-manual
 */
export const verifySvixSignature = ({
  secret,
  body,
  svixId,
  svixTimestamp,
  svixSignature,
  now = new Date(),
}: VerifySvixSignatureOptions): boolean => {
  if (!secret || !svixId || !svixTimestamp || !svixSignature) {
    return false;
  }

  const timestampSeconds = Number(svixTimestamp);

  if (!Number.isFinite(timestampSeconds)) {
    return false;
  }

  const ageSeconds = Math.abs(now.getTime() / 1000 - timestampSeconds);

  if (ageSeconds > TOLERANCE_SECONDS) {
    return false;
  }

  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');

  const expected = createHmac('sha256', key).update(`${svixId}.${svixTimestamp}.${body}`).digest();

  // The header can carry several space-separated signatures while a secret is being rotated.
  return svixSignature.split(' ').some((candidate) => {
    const [version, signature] = candidate.split(',');

    if (version !== 'v1' || !signature) {
      return false;
    }

    const provided = Buffer.from(signature, 'base64');

    return provided.length === expected.length && timingSafeEqual(provided, expected);
  });
};
