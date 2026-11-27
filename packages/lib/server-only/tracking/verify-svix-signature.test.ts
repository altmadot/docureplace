import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { verifySvixSignature } from './verify-svix-signature';

const SECRET_BYTES = Buffer.from('altman-sign-test-secret-000000000');
const SECRET = `whsec_${SECRET_BYTES.toString('base64')}`;
const NOW = new Date('2026-11-27T08:00:00Z');
const TIMESTAMP = String(NOW.getTime() / 1000);
const BODY = '{"type":"email.opened"}';

const sign = (id: string, timestamp: string, body: string) =>
  `v1,${createHmac('sha256', SECRET_BYTES).update(`${id}.${timestamp}.${body}`).digest('base64')}`;

describe('verifySvixSignature', () => {
  it('accepts a correctly signed payload', () => {
    const isValid = verifySvixSignature({
      secret: SECRET,
      body: BODY,
      svixId: 'msg_1',
      svixTimestamp: TIMESTAMP,
      svixSignature: sign('msg_1', TIMESTAMP, BODY),
      now: NOW,
    });

    expect(isValid).toBe(true);
  });

  it('rejects a payload whose body was changed after signing', () => {
    const isValid = verifySvixSignature({
      secret: SECRET,
      body: '{"type":"email.clicked"}',
      svixId: 'msg_1',
      svixTimestamp: TIMESTAMP,
      svixSignature: sign('msg_1', TIMESTAMP, BODY),
      now: NOW,
    });

    expect(isValid).toBe(false);
  });

  it('rejects a valid signature replayed an hour later', () => {
    const isValid = verifySvixSignature({
      secret: SECRET,
      body: BODY,
      svixId: 'msg_1',
      svixTimestamp: TIMESTAMP,
      svixSignature: sign('msg_1', TIMESTAMP, BODY),
      now: new Date(NOW.getTime() + 60 * 60 * 1000),
    });

    expect(isValid).toBe(false);
  });

  it('rejects a request with no signature headers', () => {
    const isValid = verifySvixSignature({
      secret: SECRET,
      body: BODY,
      svixId: null,
      svixTimestamp: null,
      svixSignature: null,
      now: NOW,
    });

    expect(isValid).toBe(false);
  });
});
