-- AlterTable
ALTER TABLE "Recipient" ADD COLUMN "esignConsentAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "EmailDelivery" (
    "id" TEXT NOT NULL,
    "providerMessageId" TEXT NOT NULL,
    "envelopeId" TEXT NOT NULL,
    "recipientId" INTEGER NOT NULL,
    "emailType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deliveredAt" TIMESTAMP(3),
    "bouncedAt" TIMESTAMP(3),
    "firstOpenedAt" TIMESTAMP(3),
    "firstClickedAt" TIMESTAMP(3),
    "openCount" INTEGER NOT NULL DEFAULT 0,
    "clickCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EmailDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecipientPageView" (
    "id" TEXT NOT NULL,
    "envelopeId" TEXT NOT NULL,
    "recipientId" INTEGER NOT NULL,
    "envelopeItemId" TEXT NOT NULL,
    "page" INTEGER NOT NULL,
    "msVisible" INTEGER NOT NULL DEFAULT 0,
    "firstViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecipientPageView_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SimulatedEmail" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "toAddresses" TEXT[],
    "fromAddress" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "attachmentNames" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SimulatedEmail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SimulatedEmail_messageId_key" ON "SimulatedEmail"("messageId");

-- CreateIndex
CREATE INDEX "SimulatedEmail_createdAt_idx" ON "SimulatedEmail"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailDelivery_providerMessageId_key" ON "EmailDelivery"("providerMessageId");

-- CreateIndex
CREATE INDEX "EmailDelivery_envelopeId_idx" ON "EmailDelivery"("envelopeId");

-- CreateIndex
CREATE INDEX "EmailDelivery_recipientId_idx" ON "EmailDelivery"("recipientId");

-- CreateIndex
CREATE INDEX "RecipientPageView_envelopeId_idx" ON "RecipientPageView"("envelopeId");

-- CreateIndex
CREATE UNIQUE INDEX "RecipientPageView_recipientId_envelopeItemId_page_key" ON "RecipientPageView"("recipientId", "envelopeItemId", "page");

-- AddForeignKey
ALTER TABLE "EmailDelivery" ADD CONSTRAINT "EmailDelivery_envelopeId_fkey" FOREIGN KEY ("envelopeId") REFERENCES "Envelope"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDelivery" ADD CONSTRAINT "EmailDelivery_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "Recipient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipientPageView" ADD CONSTRAINT "RecipientPageView_envelopeId_fkey" FOREIGN KEY ("envelopeId") REFERENCES "Envelope"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipientPageView" ADD CONSTRAINT "RecipientPageView_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "Recipient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
