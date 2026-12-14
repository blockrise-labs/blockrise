-- CreateEnum
CREATE TYPE "PayAsset" AS ENUM ('BTC', 'ETH');

-- AlterTable
ALTER TABLE "Launch" ADD COLUMN "payWith" "PayAsset" NOT NULL DEFAULT 'BTC',
ADD COLUMN "quoteWei" DECIMAL(78,0),
ADD COLUMN "quoteExpiresAt" TIMESTAMP(3),
ADD COLUMN "payTx" TEXT,
ADD COLUMN "paidWei" DECIMAL(78,0),
ADD COLUMN "fundTxid" TEXT,
ADD COLUMN "fundHex" TEXT,
ADD COLUMN "payoutTx" TEXT;
