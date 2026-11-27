# docureplace

An internal e-signature tool for sending offer letters and HR documents, built on
[Documenso](https://github.com/documenso/documenso) (AGPL-3.0, see `LICENSE`). Everything Documenso
does still works. This file covers only what was added on top.

## What was added

| Area | What it does | Where |
| --- | --- | --- |
| Email tracking | Records delivered, opened, link clicked and bounced for each signing email, from Resend webhooks | `packages/lib/server-only/tracking/handle-resend-webhook-event.ts`, `apps/remix/app/routes/api+/resend.webhook.ts` |
| Bot filtering | Flags clicks from mail security scanners and ignores scanner visits to the signing page | `packages/lib/universal/tracking/classify-automated-traffic.ts` |
| Reading time | The signing page reports how long each page was on screen while the tab was visible and in use | `apps/remix/app/components/general/document-signing/use-page-view-tracking.ts` |
| Tracking panel | Per-recipient progress on the document page: sent, delivered, opened, link opened, read, consented, signed, plus device and approximate location | `apps/remix/app/components/general/document/document-page-view-tracking.tsx` |
| Consent + Adopt and Sign | Signers agree to sign electronically and pick a signature (style, draw or upload) once, then tap each field | `apps/remix/app/components/general/document-signing/document-signing-adopt-dialog.tsx` |
| Certificate | Adds the consent time and approximate signing location to the completion certificate | `packages/lib/server-only/pdf/render-certificate.ts` |
| Slack alerts | Posts when a recipient starts reading, signs or declines, when a document completes, and when an email bounces | `packages/lib/server-only/tracking/notify-slack*.ts` |
| Simulator | Captures emails instead of sending them and lets you fake provider events, so both sides can be tried with no mail provider | `packages/email/transports/simulator.ts`, `packages/lib/server-only/tracking/simulator.ts` |

Database changes are in `packages/prisma/migrations/20261127090000_add_signing_tracking`.

## How reliable each signal is

- **Email opened** is a hint. Apple Mail and corporate mail filters load the tracking image without
  anyone reading the email, and Resend reports no device or IP for opens.
- **Link clicked** is better, but security scanners follow links too. Clicks from known scanners, or
  within five seconds of sending, are labelled as possibly automatic.
- **Read the document** can only come from a real browser with the tab visible, so it is the first
  signal that a person looked at it. It stops counting after 90 seconds without interaction.
- **Agreed to sign electronically** and **Signed** are the legal record. Both are stored in the audit
  log with time, IP address and device. The consent entry stores the exact wording agreed to.
- **Location** is city level, from the IP address. VPNs and mobile carriers often place people in the
  wrong city.

## Trying it without connecting anything

1. Set `NEXT_PRIVATE_SMTP_TRANSPORT="simulator"` in `.env`.
2. Start the app with `npm run dev`.
3. Run `npm run simulator:seed`. It creates a sender login and sends a sample offer letter, then
   prints the sign-in details and both page addresses.
4. Open the document page. The yellow Simulator panel shows every captured email, opens the signing
   page as the recipient, and has buttons to fake Delivered, Opened, Clicked, Scanner click and Bounced.

The simulator routes refuse to run unless the transport is `simulator`.

## Settings for a real deployment

| Variable | Purpose |
| --- | --- |
| `NEXT_PRIVATE_SMTP_TRANSPORT="resend"` and `NEXT_PRIVATE_RESEND_API_KEY` | Send through Resend |
| `NEXT_PRIVATE_RESEND_WEBHOOK_SECRET` | Signing secret of a Resend webhook pointed at `<site>/api/resend/webhook` with the delivered, opened, clicked and bounced events |
| `NEXT_PRIVATE_SLACK_WEBHOOK_URL` | Optional. Slack incoming webhook for alerts |
| `NEXT_PUBLIC_DISABLE_SIGNUP="true"` | Stops strangers creating accounts and removes the sign-up prompt signers see after signing |
| `NEXT_PRIVATE_SIGNING_LOCAL_FILE_PATH` and `NEXT_PRIVATE_SIGNING_PASSPHRASE` | The `.p12` certificate that seals signed PDFs |
| `NEXT_PRIVATE_GEOIP_DISABLED="true"` | Optional. Turns off the location lookup |

Open and click tracking must also be switched on for the sending domain in Resend.

Logo, colours and company details are set in the app under organisation settings, Branding.

## Notes

- Approximate locations use the [DB-IP](https://db-ip.com) city database (CC BY 4.0), loaded on first
  use. It needs roughly 65 MB of memory per IP family.
- The signature style fonts are Dancing Script, Great Vibes and Sacramento (SIL OFL 1.1) and Homemade
  Apple (Apache 2.0).
- The consent wording is in `packages/lib/constants/esign-consent.ts`. Have an employment attorney
  review it before sending real offers.
