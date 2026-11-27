import {
  handleResendWebhookEvent,
  ZResendWebhookEventSchema,
} from '@documenso/lib/server-only/tracking/handle-resend-webhook-event';
import { verifySvixSignature } from '@documenso/lib/server-only/tracking/verify-svix-signature';
import { env } from '@documenso/lib/utils/env';

import type { Route } from './+types/resend.webhook';

/**
 * Receives email delivery, open, click and bounce events from Resend.
 *
 * Point a Resend webhook at `<webapp url>/api/resend/webhook` and put its signing secret in
 * `NEXT_PRIVATE_RESEND_WEBHOOK_SECRET`. Without the secret every request is rejected.
 */
export async function action({ request }: Route.ActionArgs) {
  const secret = env('NEXT_PRIVATE_RESEND_WEBHOOK_SECRET');

  if (!secret) {
    return Response.json({ error: 'Resend webhook secret is not configured' }, { status: 503 });
  }

  const body = await request.text();
  const svixId = request.headers.get('svix-id');

  const isSignatureValid = verifySvixSignature({
    secret,
    body,
    svixId,
    svixTimestamp: request.headers.get('svix-timestamp'),
    svixSignature: request.headers.get('svix-signature'),
  });

  if (!isSignatureValid || !svixId) {
    return Response.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let json: unknown;

  try {
    json = JSON.parse(body);
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const event = ZResendWebhookEventSchema.safeParse(json);

  // Resend also sends contact and domain events on the same endpoint. Acknowledge them so they are not retried.
  if (!event.success) {
    return Response.json({ result: 'ignored' });
  }

  const result = await handleResendWebhookEvent({
    event: event.data,
    webhookEventId: svixId,
  });

  return Response.json({ result });
}
