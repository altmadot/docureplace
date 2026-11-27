/**
 * Sets up a sender account and sends one sample offer letter, so the whole flow can be tried in
 * simulator mode (`NEXT_PRIVATE_SMTP_TRANSPORT="simulator"`) without any mail provider.
 *
 * The app must already be running, because the document is created and sent through its API
 * exactly as a real one would be.
 *
 *   npm run simulator:seed
 */
import { PDFDocument, rgb, StandardFonts } from '@cantoo/pdf-lib';
import { NEXT_PUBLIC_WEBAPP_URL } from '@documenso/lib/constants/app';
import { buildBrandingLogoData } from '@documenso/lib/server-only/branding/store-branding-logo';
import { createApiToken } from '@documenso/lib/server-only/public-api/create-api-token';
import { isSimulatorMode } from '@documenso/lib/server-only/tracking/simulator';
import { prisma } from '@documenso/prisma';
import { seedUser } from '@documenso/prisma/seed/users';
import sharp from 'sharp';

const SENDER = {
  name: 'Ashton Altman',
  email: 'sender@simulator.local',
  password: 'simulator-password',
};

const AGENCY_NAME = 'Altman Insurance Agency';

// A made-up candidate. Nothing is ever emailed to this address in simulator mode.
const CANDIDATE = {
  name: 'Jordan Rivera',
  email: 'jordan.rivera@simulator.local',
};

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 72;

type FieldBox = {
  page: number;
  x: number;
  yFromTop: number;
  width: number;
  height: number;
};

// Fields are positioned as a percentage of the page, measured from the top left.
const toPercentBox = ({ page, x, yFromTop, width, height }: FieldBox) => ({
  page,
  positionX: (x / PAGE_WIDTH) * 100,
  positionY: (yFromTop / PAGE_HEIGHT) * 100,
  width: (width / PAGE_WIDTH) * 100,
  height: (height / PAGE_HEIGHT) * 100,
});

const FIELD_BOXES = {
  initials: { page: 1, x: PAGE_WIDTH - MARGIN - 70, yFromTop: 690, width: 70, height: 30 },
  acceptance: { page: 2, x: MARGIN, yFromTop: 338, width: 400, height: 26 },
  signature: { page: 2, x: MARGIN, yFromTop: 420, width: 230, height: 56 },
  date: { page: 2, x: 360, yFromTop: 446, width: 150, height: 30 },
  name: { page: 2, x: MARGIN, yFromTop: 520, width: 230, height: 30 },
} satisfies Record<string, FieldBox>;

const buildPlaceholderLogo = async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="120">
    <rect width="900" height="120" fill="white"/>
    <text x="0" y="78" font-family="Georgia, 'Times New Roman', serif" font-size="56" font-weight="700" fill="#14213d">${AGENCY_NAME}</text>
  </svg>`;

  const png = await sharp(Buffer.from(svg)).png().toBuffer();

  return new File([new Uint8Array(png)], 'logo.png', { type: 'image/png' });
};

const buildSampleOfferLetter = async () => {
  const pdf = await PDFDocument.create();

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const ink = rgb(0.1, 0.1, 0.12);
  const muted = rgb(0.4, 0.42, 0.46);

  const drawParagraphs = (page: ReturnType<typeof pdf.addPage>, startY: number, paragraphs: string[]) => {
    let y = startY;

    for (const paragraph of paragraphs) {
      const words = paragraph.split(' ');
      let line = '';

      for (const word of words) {
        const candidateLine = line ? `${line} ${word}` : word;

        if (regular.widthOfTextAtSize(candidateLine, 11) > PAGE_WIDTH - MARGIN * 2) {
          page.drawText(line, { x: MARGIN, y, size: 11, font: regular, color: ink });
          y -= 16;
          line = word;
        } else {
          line = candidateLine;
        }
      }

      page.drawText(line, { x: MARGIN, y, size: 11, font: regular, color: ink });
      y -= 28;
    }

    return y;
  };

  const drawHeader = (page: ReturnType<typeof pdf.addPage>, pageNumber: number) => {
    page.drawText(AGENCY_NAME, { x: MARGIN, y: PAGE_HEIGHT - 64, size: 16, font: bold, color: ink });
    page.drawText('SAMPLE DOCUMENT FOR TESTING - NOT A REAL OFFER', {
      x: MARGIN,
      y: PAGE_HEIGHT - 82,
      size: 8,
      font: bold,
      color: rgb(0.75, 0.2, 0.2),
    });
    page.drawLine({
      start: { x: MARGIN, y: PAGE_HEIGHT - 94 },
      end: { x: PAGE_WIDTH - MARGIN, y: PAGE_HEIGHT - 94 },
      thickness: 0.75,
      color: muted,
    });
    page.drawText(`Page ${pageNumber} of 2`, { x: MARGIN, y: 44, size: 8, font: regular, color: muted });
  };

  const pageOne = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  drawHeader(pageOne, 1);

  pageOne.drawText('Offer of Employment', { x: MARGIN, y: PAGE_HEIGHT - 140, size: 20, font: bold, color: ink });

  drawParagraphs(pageOne, PAGE_HEIGHT - 180, [
    `Dear ${CANDIDATE.name},`,
    `We are pleased to offer you the position of [Position Title] with ${AGENCY_NAME}. We were impressed with you throughout the interview process and believe you will be a strong addition to the team.`,
    'Start date: [Start Date]. You will report to [Manager Name] and work from our office at [Office Address], on the schedule discussed during your interviews.',
    'Compensation: [Base Pay], paid [Pay Frequency], plus the commission plan described in the attached schedule. You will be eligible for the benefits offered to employees in your classification, subject to the terms of each plan.',
    'This offer is contingent on [Contingencies, such as licensing and verification of your eligibility to work]. Employment with the agency is at will, meaning either you or the agency may end the relationship at any time, with or without cause or notice.',
    'Please initial below to confirm you have read this page, then continue to the next page to accept.',
  ]);

  pageOne.drawText('Initials', {
    x: FIELD_BOXES.initials.x,
    y: PAGE_HEIGHT - FIELD_BOXES.initials.yFromTop + 8,
    size: 8,
    font: regular,
    color: muted,
  });

  const pageTwo = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  drawHeader(pageTwo, 2);

  pageTwo.drawText('Acceptance', { x: MARGIN, y: PAGE_HEIGHT - 140, size: 20, font: bold, color: ink });

  drawParagraphs(pageTwo, PAGE_HEIGHT - 180, [
    'This letter, together with any documents it refers to, is the complete offer and replaces any earlier discussions, whether written or spoken.',
    'To accept, tick the box, then sign and date below. This offer remains open until [Offer Expiry Date].',
    `We look forward to welcoming you to ${AGENCY_NAME}.`,
  ]);

  const drawFieldLabel = (label: string, box: FieldBox) => {
    pageTwo.drawLine({
      start: { x: box.x, y: PAGE_HEIGHT - box.yFromTop - box.height - 2 },
      end: { x: box.x + box.width, y: PAGE_HEIGHT - box.yFromTop - box.height - 2 },
      thickness: 0.75,
      color: muted,
    });
    pageTwo.drawText(label, {
      x: box.x,
      y: PAGE_HEIGHT - box.yFromTop - box.height - 14,
      size: 8,
      font: regular,
      color: muted,
    });
  };

  drawFieldLabel('Signature', FIELD_BOXES.signature);
  drawFieldLabel('Date', FIELD_BOXES.date);
  drawFieldLabel('Printed name', FIELD_BOXES.name);

  return await pdf.save();
};

const getOrCreateSender = async () => {
  const existingUser = await prisma.user.findFirst({
    where: {
      email: SENDER.email,
    },
  });

  if (!existingUser) {
    await seedUser({
      name: SENDER.name,
      email: SENDER.email,
      password: SENDER.password,
    });
  }

  const user = await prisma.user.findFirstOrThrow({
    where: {
      email: SENDER.email,
    },
  });

  const organisation = await prisma.organisation.findFirstOrThrow({
    where: {
      ownerUserId: user.id,
    },
    include: {
      teams: true,
    },
  });

  const [team] = organisation.teams;

  await prisma.organisation.update({
    where: {
      id: organisation.id,
    },
    data: {
      name: AGENCY_NAME,
    },
  });

  await prisma.team.update({
    where: {
      id: team.id,
    },
    data: {
      name: AGENCY_NAME,
    },
  });

  const settings = await prisma.organisationGlobalSettings.findUniqueOrThrow({
    where: {
      id: organisation.organisationGlobalSettingsId,
    },
  });

  if (!settings.brandingLogo) {
    await prisma.organisationGlobalSettings.update({
      where: {
        id: settings.id,
      },
      data: {
        brandingEnabled: true,
        brandingLogo: await buildBrandingLogoData(await buildPlaceholderLogo()),
        brandingCompanyDetails: `${AGENCY_NAME}\nWoodland Hills, CA`,
        includeSenderDetails: true,
        includeSigningCertificate: true,
        includeAuditLog: true,
      },
    });
  }

  return {
    user,
    team,
  };
};

const main = async () => {
  if (!isSimulatorMode()) {
    throw new Error('Set NEXT_PRIVATE_SMTP_TRANSPORT="simulator" before seeding, so no real email can be sent.');
  }

  const { user, team } = await getOrCreateSender();

  const { token } = await createApiToken({
    userId: user.id,
    teamId: team.id,
    tokenName: `Simulator seed ${new Date().toISOString()}`,
    expiresIn: null,
  });

  const title = `Offer Letter - ${CANDIDATE.name}`;

  const formData = new FormData();

  formData.append(
    'payload',
    JSON.stringify({
      title,
      type: 'DOCUMENT',
      meta: {
        subject: `Your offer from ${AGENCY_NAME} - please review and sign`,
        message: `Hi ${CANDIDATE.name.split(' ')[0]},\n\nCongratulations! Your offer letter is ready. Please review it and sign when you are ready. Reply to this email if you have any questions.\n\n${SENDER.name}`,
        timezone: 'America/Los_Angeles',
        dateFormat: 'MM/dd/yyyy',
      },
      recipients: [
        {
          name: CANDIDATE.name,
          email: CANDIDATE.email,
          role: 'SIGNER',
          fields: [
            {
              type: 'INITIALS',
              identifier: 0,
              ...toPercentBox(FIELD_BOXES.initials),
            },
            {
              type: 'CHECKBOX',
              identifier: 0,
              ...toPercentBox(FIELD_BOXES.acceptance),
              fieldMeta: {
                type: 'checkbox',
                required: true,
                validationRule: 'Select at least',
                validationLength: 1,
                values: [
                  {
                    id: 1,
                    checked: false,
                    value: 'I have read and accept the terms of this offer.',
                  },
                ],
              },
            },
            {
              type: 'SIGNATURE',
              identifier: 0,
              ...toPercentBox(FIELD_BOXES.signature),
            },
            {
              type: 'DATE',
              identifier: 0,
              ...toPercentBox(FIELD_BOXES.date),
            },
            {
              type: 'NAME',
              identifier: 0,
              ...toPercentBox(FIELD_BOXES.name),
            },
          ],
        },
      ],
    }),
  );

  const pdfBytes = await buildSampleOfferLetter();

  formData.append('files', new File([new Uint8Array(pdfBytes)], 'offer-letter.pdf', { type: 'application/pdf' }));

  const baseUrl = NEXT_PUBLIC_WEBAPP_URL();

  const createResponse = await fetch(`${baseUrl}/api/v2/envelope/create`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  if (!createResponse.ok) {
    throw new Error(`Creating the document failed (${createResponse.status}): ${await createResponse.text()}`);
  }

  const { id: envelopeId } = (await createResponse.json()) as { id: string };

  const distributeResponse = await fetch(`${baseUrl}/api/v2/envelope/distribute`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      envelopeId,
    }),
  });

  if (!distributeResponse.ok) {
    throw new Error(`Sending the document failed (${distributeResponse.status}): ${await distributeResponse.text()}`);
  }

  const recipient = await prisma.recipient.findFirstOrThrow({
    where: {
      envelopeId,
    },
  });

  console.log(
    JSON.stringify(
      {
        signIn: `${baseUrl}/signin`,
        email: SENDER.email,
        password: SENDER.password,
        documentPage: `${baseUrl}/t/${team.url}/documents/${envelopeId}`,
        signingPage: `${baseUrl}/sign/${recipient.token}`,
        envelopeId,
      },
      null,
      2,
    ),
  );
};

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
