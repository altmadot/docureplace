import { useCurrentEnvelopeRender } from '@documenso/lib/client-only/providers/envelope-render-provider';
import type { EsignSignatureMethod } from '@documenso/lib/constants/esign-consent';
import { ESIGN_ADOPT_STATEMENT, ESIGN_CONSENT_STATEMENT } from '@documenso/lib/constants/esign-consent';
import { isBase64Image } from '@documenso/lib/constants/signatures';
import { DO_NOT_INVALIDATE_QUERY_ON_MUTATION } from '@documenso/lib/constants/trpc';
import { extractFullInitials } from '@documenso/lib/utils/recipient-formatter';
import { isSignatureFieldType } from '@documenso/prisma/guards/is-signature-field';
import { trpc } from '@documenso/trpc/react';
import { cn } from '@documenso/ui/lib/utils';
import { Button } from '@documenso/ui/primitives/button';
import { Checkbox } from '@documenso/ui/primitives/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@documenso/ui/primitives/dialog';
import { Input } from '@documenso/ui/primitives/input';
import { Label } from '@documenso/ui/primitives/label';
import { SignaturePadDraw } from '@documenso/ui/primitives/signature-pad/signature-pad-draw';
import { SignaturePadUpload } from '@documenso/ui/primitives/signature-pad/signature-pad-upload';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@documenso/ui/primitives/tabs';
import { useToast } from '@documenso/ui/primitives/use-toast';
import { Trans, useLingui } from '@lingui/react/macro';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';

import { renderStyledSignature, SIGNATURE_STYLES } from '~/utils/render-styled-signature';
import { scrollToSigningField } from '~/utils/scroll-to-signing-field';

import { useRequiredEnvelopeSigningContext } from './envelope-signing-provider';
import { useEsignConsentGate } from './use-esign-consent-gate';

type AdoptTab = 'style' | 'draw' | 'upload';

const TAB_TO_METHOD: Record<AdoptTab, EsignSignatureMethod> = {
  style: 'STYLE',
  draw: 'DRAW',
  upload: 'UPLOAD',
};

/**
 * The first thing a signer sees: agree to sign electronically, confirm their name and pick a
 * signature once. After this every signature and initials field is filled with a single tap.
 */
export const DocumentSigningAdoptDialog = () => {
  const { t } = useLingui();
  const { toast } = useToast();

  const {
    envelope,
    recipient,
    recipientFields,
    pendingRecipientSigningItems,
    fullName,
    setFullName,
    signature,
    setSignature,
    setEsignConsentAt,
    isAdoptDialogOpen,
    setIsAdoptDialogOpen,
    setShowPendingFieldTooltip,
  } = useRequiredEnvelopeSigningContext();

  const { currentEnvelopeItem, setCurrentEnvelopeItem } = useCurrentEnvelopeRender();

  const { needsConsent, hasConsented } = useEsignConsentGate();

  const { typedSignatureEnabled, drawSignatureEnabled, uploadSignatureEnabled } = envelope.documentMeta;

  // A styled signature is saved as an image. If the sender only allows typed signatures it has
  // to stay as plain text, which leaves a single built-in style.
  const canSaveImage = drawSignatureEnabled || uploadSignatureEnabled;

  const availableTabs = useMemo(() => {
    const tabs: AdoptTab[] = [];

    if (typedSignatureEnabled) {
      tabs.push('style');
    }

    if (drawSignatureEnabled) {
      tabs.push('draw');
    }

    if (uploadSignatureEnabled) {
      tabs.push('upload');
    }

    return tabs;
  }, [typedSignatureEnabled, drawSignatureEnabled, uploadSignatureEnabled]);

  const hasSignatureField = useMemo(
    () => recipientFields.some((field) => isSignatureFieldType(field.type)),
    [recipientFields],
  );

  const [localName, setLocalName] = useState(fullName);
  const [hasAgreed, setHasAgreed] = useState(hasConsented);
  const [tab, setTab] = useState<AdoptTab>(availableTabs[0] ?? 'style');
  const [styleId, setStyleId] = useState(SIGNATURE_STYLES[0].id);
  const [drawnSignature, setDrawnSignature] = useState('');
  const [uploadedSignature, setUploadedSignature] = useState(signature && isBase64Image(signature) ? signature : '');

  const { mutateAsync: recordEsignConsent, isPending } = trpc.envelope.tracking.recordEsignConsent.useMutation({
    ...DO_NOT_INVALIDATE_QUERY_ON_MUTATION,
  });

  useEffect(() => {
    if (needsConsent) {
      setIsAdoptDialogOpen(true);
    }
    // Only on first load: reopening is driven by the signer pressing Start or tapping a field.
  }, []);

  const initials = extractFullInitials(localName);
  const trimmedName = localName.trim();

  const isSignatureReady =
    !hasSignatureField ||
    (tab === 'style' && trimmedName.length > 0) ||
    (tab === 'draw' && drawnSignature.length > 0) ||
    (tab === 'upload' && uploadedSignature.length > 0);

  const canAdopt = hasAgreed && trimmedName.length > 0 && isSignatureReady && !isPending;

  const resolveSignature = async () => {
    if (!hasSignatureField) {
      return signature;
    }

    if (tab === 'draw') {
      return drawnSignature;
    }

    if (tab === 'upload') {
      return uploadedSignature;
    }

    if (!canSaveImage) {
      return trimmedName;
    }

    const selectedStyle = SIGNATURE_STYLES.find((style) => style.id === styleId) ?? SIGNATURE_STYLES[0];

    return await renderStyledSignature(trimmedName, selectedStyle.fontFamily);
  };

  const onAdoptClick = async () => {
    try {
      const adoptedSignature = await resolveSignature();

      if (hasSignatureField && !adoptedSignature) {
        throw new Error('Signature could not be created');
      }

      const { consentedAt } = await recordEsignConsent({
        token: recipient.token,
        signatureMethod: hasSignatureField ? TAB_TO_METHOD[tab] : undefined,
      });

      setFullName(trimmedName);
      setSignature(adoptedSignature ?? null);
      setEsignConsentAt(consentedAt);
      setIsAdoptDialogOpen(false);

      const nextField = pendingRecipientSigningItems[0]?.primaryField;

      if (nextField) {
        setShowPendingFieldTooltip(true);

        scrollToSigningField({
          field: nextField,
          currentEnvelopeItemId: currentEnvelopeItem?.id,
          setCurrentEnvelopeItem,
        });
      }
    } catch (_err) {
      toast({
        title: t`Something went wrong`,
        description: t`We could not save your signature. Please try again.`,
        variant: 'destructive',
      });
    }
  };

  return (
    <Dialog open={isAdoptDialogOpen} onOpenChange={setIsAdoptDialogOpen}>
      <DialogContent
        position="center"
        className="max-h-[92dvh] overflow-y-auto sm:max-w-xl"
        data-testid="adopt-dialog"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>
            {hasSignatureField ? <Trans>Adopt Your Signature</Trans> : <Trans>Before You Start</Trans>}
          </DialogTitle>

          <DialogDescription>
            {hasSignatureField ? (
              <Trans>Confirm your name and choose a signature. You only do this once for this document.</Trans>
            ) : (
              <Trans>Confirm your name and agree to review this document electronically.</Trans>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-3">
          <div className="flex-1">
            <Label htmlFor="adopt-full-name">
              <Trans>Full name</Trans>
            </Label>

            <Input
              id="adopt-full-name"
              data-testid="adopt-full-name"
              className="mt-1.5"
              value={localName}
              autoComplete="name"
              onChange={(event) => setLocalName(event.target.value.trimStart())}
            />
          </div>

          <div className="w-20">
            <Label htmlFor="adopt-initials">
              <Trans>Initials</Trans>
            </Label>

            <Input id="adopt-initials" className="mt-1.5" value={initials} readOnly tabIndex={-1} />
          </div>
        </div>

        {hasSignatureField && availableTabs.length > 0 && (
          // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
          <Tabs value={tab} onValueChange={(value) => setTab(value as AdoptTab)}>
            <TabsList className="w-full">
              {availableTabs.includes('style') && (
                <TabsTrigger value="style" className="flex-1">
                  <Trans context="Signature style tab">Style</Trans>
                </TabsTrigger>
              )}

              {availableTabs.includes('draw') && (
                <TabsTrigger value="draw" className="flex-1">
                  <Trans context="Draw signature">Draw</Trans>
                </TabsTrigger>
              )}

              {availableTabs.includes('upload') && (
                <TabsTrigger value="upload" className="flex-1">
                  <Trans context="Upload signature">Upload</Trans>
                </TabsTrigger>
              )}
            </TabsList>

            <TabsContent value="style" className="mt-3">
              {canSaveImage ? (
                <div role="radiogroup" aria-label={t`Signature style`} className="grid grid-cols-2 gap-2">
                  {SIGNATURE_STYLES.map((style) => (
                    <button
                      key={style.id}
                      type="button"
                      role="radio"
                      aria-checked={styleId === style.id}
                      data-testid={`adopt-style-${style.id}`}
                      onClick={() => setStyleId(style.id)}
                      className={cn(
                        'flex h-16 items-center justify-between gap-3 overflow-hidden rounded-lg border bg-background px-4 text-left transition-colors sm:h-20',
                        styleId === style.id
                          ? 'border-primary ring-2 ring-primary/40'
                          : 'border-border hover:border-foreground/30',
                      )}
                    >
                      <span
                        className="min-w-0 flex-1 truncate py-2 pl-1 text-foreground text-xl leading-normal sm:text-3xl"
                        style={{ fontFamily: `"${style.fontFamily}", cursive` }}
                      >
                        {trimmedName || t`Your Name`}
                      </span>

                      <span
                        className="hidden shrink-0 border-border border-l pl-3 text-2xl text-foreground leading-normal sm:block"
                        style={{ fontFamily: `"${style.fontFamily}", cursive` }}
                      >
                        {initials}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex h-24 items-center justify-center rounded-lg border border-border bg-background px-4">
                  <span className="truncate font-signature text-5xl text-foreground">
                    {trimmedName || t`Your Name`}
                  </span>
                </div>
              )}
            </TabsContent>

            <TabsContent
              value="draw"
              className="relative mt-3 flex aspect-signature-pad items-center justify-center rounded-md border border-border bg-muted/25 data-[state=inactive]:hidden"
            >
              <SignaturePadDraw className="h-full w-full" value={drawnSignature} onChange={setDrawnSignature} />
            </TabsContent>

            <TabsContent
              value="upload"
              className={cn(
                'relative mt-3 aspect-signature-pad rounded-md border border-border bg-muted/25 data-[state=inactive]:hidden',
                {
                  'bg-background': uploadedSignature,
                },
              )}
            >
              <SignaturePadUpload value={uploadedSignature} onChange={setUploadedSignature} />
            </TabsContent>
          </Tabs>
        )}

        <div
          className={cn('flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-3', {
            hidden: hasConsented,
          })}
        >
          <Checkbox
            id="adopt-consent"
            data-testid="adopt-consent"
            className="mt-0.5"
            checked={hasAgreed}
            onCheckedChange={(checked) => setHasAgreed(checked === true)}
          />

          <label htmlFor="adopt-consent" className="text-foreground text-xs leading-snug sm:text-sm">
            {ESIGN_CONSENT_STATEMENT}{' '}
            <Link className="underline" to="/articles/signature-disclosure" target="_blank">
              <Trans>Read the full disclosure</Trans>
            </Link>
          </label>
        </div>

        {hasSignatureField && <p className="text-muted-foreground text-xs">{ESIGN_ADOPT_STATEMENT}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={() => setIsAdoptDialogOpen(false)}>
            <Trans>Review document first</Trans>
          </Button>

          <Button
            type="button"
            data-testid="adopt-submit"
            disabled={!canAdopt}
            loading={isPending}
            onClick={() => void onAdoptClick()}
          >
            {hasSignatureField ? <Trans>Adopt and Sign</Trans> : <Trans>Agree and Continue</Trans>}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
