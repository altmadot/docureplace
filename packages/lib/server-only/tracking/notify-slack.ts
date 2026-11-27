import { env } from '../../utils/env';

export type NotifySlackOptions = {
  text: string;
};

/**
 * Posts a one-line status update to the Slack incoming webhook in `NEXT_PRIVATE_SLACK_WEBHOOK_URL`.
 *
 * Does nothing when the variable is unset. Never throws: a Slack outage must not break signing.
 */
export const notifySlack = async ({ text }: NotifySlackOptions) => {
  const webhookUrl = env('NEXT_PRIVATE_SLACK_WEBHOOK_URL');

  if (!webhookUrl) {
    return;
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      console.error(`[SLACK]: Notification rejected with status ${response.status}`);
    }
  } catch (err) {
    console.error('[SLACK]: Notification failed', err);
  }
};
