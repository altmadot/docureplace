import type { TRecipientTracking, TRecipientTrackingStage } from '@documenso/lib/types/envelope-tracking';
import { trpc } from '@documenso/trpc/react';
import { cn } from '@documenso/ui/lib/utils';
import { Badge } from '@documenso/ui/primitives/badge';
import type { MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { Plural, Trans, useLingui } from '@lingui/react/macro';
import { CheckIcon, CircleIcon, InfoIcon, Loader, XIcon } from 'lucide-react';
import { DateTime } from 'luxon';
import type { ReactNode } from 'react';
import { UAParser } from 'ua-parser-js';

export type DocumentPageViewTrackingProps = {
  envelopeId: string;
  /**
   * Refresh while the document is still out for signature.
   */
  isPending: boolean;
};

const STAGE_LABELS: Record<TRecipientTrackingStage, MessageDescriptor> = {
  NOT_SENT: msg`Not sent`,
  SENT: msg`Sent`,
  DELIVERED: msg`Delivered`,
  BOUNCED: msg`Email bounced`,
  EMAIL_OPENED: msg`Email opened`,
  LINK_CLICKED: msg`Opened link`,
  VIEWED: msg`Viewed, not signed`,
  SIGNING: msg`Signing in progress`,
  SIGNED: msg`Signed`,
  DECLINED: msg`Declined`,
  EXPIRED: msg`Expired`,
};

const STAGE_BADGE_VARIANT: Record<TRecipientTrackingStage, 'neutral' | 'warning' | 'default' | 'destructive'> = {
  NOT_SENT: 'neutral',
  SENT: 'neutral',
  DELIVERED: 'neutral',
  BOUNCED: 'destructive',
  EMAIL_OPENED: 'neutral',
  LINK_CLICKED: 'warning',
  VIEWED: 'warning',
  SIGNING: 'warning',
  SIGNED: 'default',
  DECLINED: 'destructive',
  EXPIRED: 'destructive',
};

const formatDuration = (ms: number) => {
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
};

const formatDevice = (userAgent: string | null) => {
  if (!userAgent) {
    return null;
  }

  const { browser, os, device } = UAParser(userAgent);

  const hardware = device.model ?? os.name;

  return [browser.name, hardware].filter(Boolean).join(' on ') || null;
};

export const DocumentPageViewTracking = ({ envelopeId, isPending }: DocumentPageViewTrackingProps) => {
  const { t } = useLingui();

  const { data, isLoading, isLoadingError } = trpc.envelope.tracking.get.useQuery(
    {
      envelopeId,
    },
    {
      refetchInterval: isPending ? 15_000 : false,
    },
  );

  return (
    <section className="flex flex-col rounded-xl border border-border bg-widget dark:bg-background">
      <div className="flex flex-row items-center justify-between border-b px-4 py-3">
        <h1 className="font-medium text-foreground">
          <Trans>Tracking</Trans>
        </h1>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-10">
          <Loader className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {isLoadingError && (
        <p className="px-4 py-6 text-center text-foreground/80 text-sm">
          <Trans>Unable to load tracking</Trans>
        </p>
      )}

      {data?.recipients.length === 0 && (
        <p className="px-4 py-6 text-center text-muted-foreground/70 text-sm">
          <Trans>No recipients to track</Trans>
        </p>
      )}

      <ul className="divide-y divide-border">
        {data?.recipients.map((recipient) => (
          <li key={recipient.recipientId} className="px-4 py-4" data-testid="tracking-recipient">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground text-sm">{recipient.name || recipient.email}</p>
                {recipient.name && <p className="truncate text-muted-foreground text-xs">{recipient.email}</p>}
              </div>

              <Badge variant={STAGE_BADGE_VARIANT[recipient.stage]} className="shrink-0" data-testid="tracking-stage">
                {t(STAGE_LABELS[recipient.stage])}
              </Badge>
            </div>

            <RecipientTrackingSteps recipient={recipient} />
          </li>
        ))}
      </ul>

      <p className="flex items-start gap-1.5 border-t px-4 py-3 text-muted-foreground text-xs">
        <InfoIcon className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
        <span>
          <Trans>
            Email opens are a hint only, since mail apps can load an email without anyone reading it. "Read" is measured
            on the signing page itself. Locations are approximate, from the IP address (data by DB-IP).
          </Trans>
        </span>
      </p>
    </section>
  );
};

const RecipientTrackingSteps = ({ recipient }: { recipient: TRecipientTracking }) => {
  const pageNumbers = [...new Set(recipient.pagesViewed.map((view) => view.page))];
  const device = formatDevice(recipient.lastUserAgent);

  return (
    <ol className="mt-3 space-y-2">
      <TrackingStep isDone={Boolean(recipient.sentAt)} at={recipient.sentAt}>
        <Trans>Email sent</Trans>
      </TrackingStep>

      {recipient.emailBouncedAt ? (
        <TrackingStep isDone isFailure at={recipient.emailBouncedAt}>
          <Trans>Email bounced</Trans>
        </TrackingStep>
      ) : (
        <TrackingStep isDone={Boolean(recipient.emailDeliveredAt)} at={recipient.emailDeliveredAt}>
          <Trans>Delivered to inbox</Trans>
        </TrackingStep>
      )}

      <TrackingStep
        isDone={recipient.emailOpenCount > 0}
        at={recipient.emailFirstOpenedAt}
        detail={
          recipient.emailOpenCount > 1 ? (
            <Plural value={recipient.emailOpenCount} one="# time" other="# times" />
          ) : undefined
        }
      >
        <Trans>Email opened</Trans>
      </TrackingStep>

      <TrackingStep
        isDone={recipient.emailClickCount > 0 || recipient.signingPageVisitCount > 0}
        at={recipient.emailFirstClickedAt ?? recipient.signingPageFirstOpenedAt}
        detail={
          recipient.signingPageVisitCount > 1 ? (
            <Plural value={recipient.signingPageVisitCount} one="# visit" other="# visits" />
          ) : undefined
        }
      >
        <Trans>Opened the signing link</Trans>
      </TrackingStep>

      <TrackingStep
        isDone={recipient.pagesViewed.length > 0}
        detail={
          recipient.pagesViewed.length > 0 ? (
            <Trans>
              <Plural value={pageNumbers.length} one="# page" other="# pages" /> for{' '}
              {formatDuration(recipient.totalMsVisible)}
            </Trans>
          ) : undefined
        }
      >
        <Trans>Read the document</Trans>
      </TrackingStep>

      <TrackingStep isDone={Boolean(recipient.consentedAt)} at={recipient.consentedAt}>
        <Trans>Agreed to sign electronically</Trans>
      </TrackingStep>

      {recipient.stage === 'DECLINED' ? (
        <TrackingStep isDone isFailure detail={recipient.rejectionReason ?? undefined}>
          <Trans>Declined</Trans>
        </TrackingStep>
      ) : (
        <TrackingStep
          isDone={Boolean(recipient.signedAt)}
          at={recipient.signedAt}
          detail={
            !recipient.signedAt && recipient.fieldsCompleted > 0 ? (
              <Trans>
                {recipient.fieldsCompleted} of {recipient.fieldsTotal} fields done
              </Trans>
            ) : undefined
          }
        >
          <Trans>Signed</Trans>
        </TrackingStep>
      )}

      {(recipient.lastLocation || device) && (
        <li className="pt-1 pl-6 text-muted-foreground text-xs" data-testid="tracking-where">
          {[recipient.lastLocation, device].filter(Boolean).join(' · ')}
          {recipient.lastIpAddress && <span className="text-muted-foreground/60"> · {recipient.lastIpAddress}</span>}
        </li>
      )}
    </ol>
  );
};

type TrackingStepProps = {
  isDone: boolean;
  isFailure?: boolean;
  at?: Date | null;
  detail?: ReactNode;
  children: ReactNode;
};

const TrackingStep = ({ isDone, isFailure = false, at, detail, children }: TrackingStepProps) => {
  return (
    <li className="flex items-start gap-2 text-xs" data-done={isDone}>
      <span
        className={cn('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full', {
          'bg-primary text-primary-foreground': isDone && !isFailure,
          'bg-destructive text-destructive-foreground': isFailure,
          'text-muted-foreground/40': !isDone,
        })}
      >
        {isFailure && <XIcon className="h-3 w-3" aria-hidden="true" />}
        {isDone && !isFailure && <CheckIcon className="h-3 w-3" aria-hidden="true" />}
        {!isDone && <CircleIcon className="h-3 w-3" aria-hidden="true" />}
      </span>

      <span className={cn('flex-auto', isDone ? 'text-foreground' : 'text-muted-foreground/60')}>
        {children}
        {detail && <span className="text-muted-foreground"> · {detail}</span>}
      </span>

      {at && (
        <time
          className="flex-none text-muted-foreground"
          dateTime={at.toISOString()}
          title={DateTime.fromJSDate(at).toLocaleString(DateTime.DATETIME_FULL_WITH_SECONDS)}
        >
          {DateTime.fromJSDate(at).toRelative({ style: 'short' })}
        </time>
      )}
    </li>
  );
};
