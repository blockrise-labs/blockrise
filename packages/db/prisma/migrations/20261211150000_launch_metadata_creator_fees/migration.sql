-- AlterTable
ALTER TABLE "Launch" ADD COLUMN     "description" TEXT,
ADD COLUMN     "inscription" TEXT,
ADD COLUMN     "logo" TEXT,
ADD COLUMN     "predictedToken" TEXT,
ADD COLUMN     "website" TEXT,
ADD COLUMN     "xUrl" TEXT;

-- AlterTable
ALTER TABLE "Market" ADD COLUMN     "creator" TEXT,
ADD COLUMN     "creatorFees" DECIMAL(78,0) NOT NULL DEFAULT 0,
ADD COLUMN     "devBuyWeth" DECIMAL(78,0) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ProtocolEvent" (
    "id" TEXT NOT NULL,
    "contract" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "args" JSONB NOT NULL,
    "txHash" TEXT NOT NULL,
    "blockNumber" INTEGER NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProtocolEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProtocolEvent_name_blockNumber_idx" ON "ProtocolEvent"("name", "blockNumber");

