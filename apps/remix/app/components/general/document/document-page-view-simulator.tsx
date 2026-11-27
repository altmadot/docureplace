import type { SimulatedEmailEvent } from '@documenso/lib/server-only/tracking/simulator';
import { trpc } from '@documenso/trpc/react';
import { Button } from '@documenso/ui/primitives/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@documenso/ui/primitives/dialog';
import { useToast } from '@documenso/ui/primitives/use-toast';
import type { MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { ExternalLinkIcon, FlaskConicalIcon, MailIcon, PaperclipIcon } from 'lucide-react';
import { DateTime } from 'luxon';
import { useState } from 'react';

export type DocumentPageViewSimulatorProps = {
  envelopeId: string;
};

const EVENT_BUTTONS: Array<{ event: SimulatedEmailEvent; label: MessageDescriptor }> = [
  {
    event: 'delivered',
    label: msg`Delivered`,
  },
  {
    event: 'opened',
    label: msg`Opened`,
  },
  {
    event: 'clicked',
    label: msg`Clicked button`,
  },
  {
    event: 'scanner-clicked',
    label: msg`Scanner click`,
  },
  {
    event: 'bounced',
    label: msg`Bounced`,
  },
];

/**
 * Shown only when emails are being captured instead of sent. Lets the sender read each captured
 * email, open the signing page as a recipient, and fake the mail provider's tracking events.
 */
export const DocumentPageViewSimulator = ({ envelopeId }: DocumentPageViewSimulatorProps) => {
  const { t } = useLingui();
  const { toast } = useToast();

  const utils = trpc.useUtils();

  const [previewEmailId, setPreviewEmailId] = useState<string | null>(null);

  const { data } = trpc.envelope.simulator.get.useQuery(
    {
      envelopeId,
    },
    {
      refetchInterval: 15_000,
    },
  );

  const { data: previewEmail } = trpc.envelope.simulator.getEmail.useQuery(
    {
      envelopeId,
      emailId: previewEmailId ?? '',
    },
    {
      enabled: previewEmailId !== null,
    },
  );

  const { mutate: fireEmailEvent, isPending } = trpc.envelope.simulator.fireEmailEvent.useMutation({
    onSuccess: async ({ result }) => {
      await Promise.all([utils.envelope.tracking.get.invalidate(), utils.document.auditLog.find.invalidate()]);

      toast({
        title: result === 'duplicate' ? t`Already recorded` : t`Event simulated`,
        duration: 2500,
      });
    },
    onError: () => {
      toast({
        title: t`Could not simulate that event`,
        variant: 'destructive',
      });
    },
  });

  if (!data?.isEnabled) {
    return null;
  }

  return (
    <section
      className="flex flex-col rounded-xl border border-yellow-500/60 border-dashed bg-yellow-50/60 dark:bg-yellow-400/5"
      data-testid="simulator-panel"
    >
      <div className="flex flex-row items-center gap-2 border-yellow-500/40 border-b border-dashed px-4 py-3">
        <FlaskConicalIcon className="h-4 w-4 text-yellow-700 dark:text-yellow-500" aria-hidden="true" />

        <h1 className="font-medium text-foreground">
          <Trans>Simulator</Trans>
        </h1>
      </div>

      <p className="px-4 pt-3 text-muted-foreground text-xs">
        <Trans>No real email is being sent. Emails are captured here so you can try both sides.</Trans>
      </p>

      <div className="px-4 pt-3">
        <h2 className="font-medium text-foreground text-xs">
          <Trans>Open the signing page as</Trans>
        </h2>

        <ul className="mt-2 space-y-1.5">
          {data.recipients.map((recipient) => (
            <li key={recipient.recipientId}>
              <Button asChild variant="outline" size="sm" className="w-full justify-between bg-background">
                <a href={recipient.signingUrl} target="_blank" rel="noreferrer" data-testid="simulator-open-as">
                  <span className="truncate">{recipient.name || recipient.email}</span>
                  <ExternalLinkIcon className="ml-2 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              </Button>
            </li>
          ))}
        </ul>
      </div>

      <div className="px-4 pt-4 pb-4">
        <h2 className="font-medium text-foreground text-xs">
          <Trans>Captured emails</Trans>
        </h2>

        {data.emails.length === 0 && (
          <p className="mt-2 text-muted-foreground/70 text-xs">
            <Trans>Nothing captured yet. Send the document to see its emails here.</Trans>
          </p>
        )}

        <ul className="mt-2 space-y-3">
          {data.emails.map((email) => (
            <li
              key={email.id}
              className="rounded-lg border border-border bg-background p-3"
              data-testid="simulator-email"
            >
              <button
                type="button"
                className="flex w-full items-start gap-2 text-left"
                onClick={() => setPreviewEmailId(email.id)}
                data-testid="simulator-view-email"
              >
                <MailIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />

                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-foreground text-xs underline-offset-2 hover:underline">
                    {email.subject}
                  </span>

                  <span className="block truncate text-muted-foreground text-xs">
                    <Trans>To {email.toAddresses.join(', ')}</Trans> ·{' '}
                    {DateTime.fromJSDate(email.createdAt).toRelative({ style: 'short' })}
                  </span>

                  {email.attachmentNames.length > 0 && (
                    <span className="mt-0.5 flex items-center gap-1 truncate text-muted-foreground text-xs">
                      <PaperclipIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {email.attachmentNames.join(', ')}
                    </span>
                  )}
                </span>
              </button>

              {email.isTrackable && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {EVENT_BUTTONS.map(({ event, label }) => (
                    <Button
                      key={event}
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-6 px-2 text-xs"
                      disabled={isPending}
                      data-testid={`simulator-fire-${event}`}
                      onClick={() =>
                        fireEmailEvent({
                          envelopeId,
                          emailId: email.id,
                          event,
                        })
                      }
                    >
                      {t(label)}
                    </Button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      <Dialog open={previewEmailId !== null} onOpenChange={(isOpen) => !isOpen && setPreviewEmailId(null)}>
        <DialogContent position="center" className="max-h-[92dvh] sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{previewEmail?.subject ?? t`Loading...`}</DialogTitle>

            {previewEmail && (
              <DialogDescription>
                <Trans>
                  From {previewEmail.fromAddress} to {previewEmail.toAddresses.join(', ')}
                </Trans>
              </DialogDescription>
            )}
          </DialogHeader>

          {previewEmail && (
            // The email is our own rendered template, sandboxed so its links and scripts cannot act on this page.
            <iframe
              title={previewEmail.subject}
              sandbox=""
              srcDoc={previewEmail.html}
              className="h-[65dvh] w-full rounded-md border border-border bg-white"
              data-testid="simulator-email-frame"
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
};
