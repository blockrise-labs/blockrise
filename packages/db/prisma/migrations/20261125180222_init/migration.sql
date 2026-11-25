-- CreateEnum
CREATE TYPE "LaunchStatus" AS ENUM ('AWAITING_FUNDS', 'COMMIT_CONFIRMING', 'REVEAL_BROADCAST', 'VERIFYING_RESERVE', 'ACTIVATING', 'LIVE', 'EXPIRED', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "MarketStatus" AS ENUM ('TRADING', 'GRADUATING', 'GRADUATED');

-- CreateEnum
CREATE TYPE "DepositStatus" AS ENUM ('AWAITING', 'CREDITED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "CreditStatus" AS ENUM ('CONFIRMING', 'MINTING', 'MINTED', 'FAILED');

-- CreateEnum
CREATE TYPE "ReleaseStatus" AS ENUM ('PENDING', 'BROADCAST', 'CONFIRMED', 'REFUNDED', 'FAILED');

-- CreateTable
CREATE TABLE "Launch" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "rune" TEXT NOT NULL,
    "spacedRune" TEXT NOT NULL,
    "spacers" INTEGER NOT NULL,
    "ticker" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "divisibility" INTEGER NOT NULL,
    "supply" DECIMAL(78,0) NOT NULL,
    "creatorEvm" TEXT NOT NULL,
    "refundBtcAddress" TEXT NOT NULL,
    "commitAddress" TEXT NOT NULL,
    "commitAmountSats" BIGINT NOT NULL,
    "feeRate" INTEGER NOT NULL,
    "commitTxid" TEXT,
    "commitVout" INTEGER,
    "commitHeight" INTEGER,
    "revealTxid" TEXT,
    "revealHeight" INTEGER,
    "runeId" TEXT,
    "tokenAddress" TEXT,
    "activationTx" TEXT,
    "refundTxid" TEXT,
    "status" "LaunchStatus" NOT NULL DEFAULT 'AWAITING_FUNDS',
    "statusNote" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Launch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LaunchEvent" (
    "id" SERIAL NOT NULL,
    "launchId" TEXT NOT NULL,
    "status" "LaunchStatus" NOT NULL,
    "note" TEXT NOT NULL,
    "ref" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LaunchEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Market" (
    "token" TEXT NOT NULL,
    "runeId" TEXT NOT NULL,
    "spacedRune" TEXT NOT NULL,
    "ticker" TEXT NOT NULL,
    "divisibility" INTEGER NOT NULL,
    "supply" DECIMAL(78,0) NOT NULL,
    "curveTokens" DECIMAL(78,0) NOT NULL,
    "lpTokens" DECIMAL(78,0) NOT NULL,
    "virtualWeth" DECIMAL(78,0) NOT NULL,
    "virtualToken" DECIMAL(78,0) NOT NULL,
    "realWeth" DECIMAL(78,0) NOT NULL,
    "tokensLeft" DECIMAL(78,0) NOT NULL,
    "target" DECIMAL(78,0) NOT NULL,
    "lastPrice" DECIMAL(78,0) NOT NULL,
    "volumeWeth" DECIMAL(78,0) NOT NULL DEFAULT 0,
    "tradeCount" INTEGER NOT NULL DEFAULT 0,
    "reserve" DECIMAL(78,0) NOT NULL,
    "totalSupply" DECIMAL(78,0) NOT NULL,
    "pool" TEXT NOT NULL,
    "status" "MarketStatus" NOT NULL DEFAULT 'TRADING',
    "etchTxid" TEXT NOT NULL,
    "createdTx" TEXT NOT NULL,
    "createdBlock" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "graduatedTx" TEXT,
    "graduatedAt" TIMESTAMP(3),
    "lpLiquidity" DECIMAL(78,0),

    CONSTRAINT "Market_pkey" PRIMARY KEY ("token")
);

-- CreateTable
CREATE TABLE "Trade" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "trader" TEXT NOT NULL,
    "isBuy" BOOLEAN NOT NULL,
    "wethAmount" DECIMAL(78,0) NOT NULL,
    "tokenAmount" DECIMAL(78,0) NOT NULL,
    "fee" DECIMAL(78,0) NOT NULL,
    "priceAfter" DECIMAL(78,0) NOT NULL,
    "realWethAfter" DECIMAL(78,0) NOT NULL,
    "tokensLeftAfter" DECIMAL(78,0) NOT NULL,
    "txHash" TEXT NOT NULL,
    "blockNumber" INTEGER NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReserveAttestation" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "reserve" DECIMAL(78,0) NOT NULL,
    "supply" DECIMAL(78,0) NOT NULL,
    "btcRef" TEXT NOT NULL,
    "txHash" TEXT NOT NULL,
    "blockNumber" INTEGER NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReserveAttestation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deposit" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "token" TEXT NOT NULL,
    "runeId" TEXT NOT NULL,
    "evmRecipient" TEXT NOT NULL,
    "depositAddress" TEXT NOT NULL,
    "status" "DepositStatus" NOT NULL DEFAULT 'AWAITING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Deposit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DepositCredit" (
    "id" TEXT NOT NULL,
    "depositId" TEXT NOT NULL,
    "txid" TEXT NOT NULL,
    "vout" INTEGER NOT NULL,
    "runeAmount" DECIMAL(78,0) NOT NULL,
    "confirmations" INTEGER NOT NULL DEFAULT 0,
    "status" "CreditStatus" NOT NULL DEFAULT 'CONFIRMING',
    "mintTx" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DepositCredit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Release" (
    "id" INTEGER NOT NULL,
    "token" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "tokenAmount" DECIMAL(78,0) NOT NULL,
    "runeAmount" DECIMAL(78,0) NOT NULL,
    "btcAddress" TEXT NOT NULL,
    "status" "ReleaseStatus" NOT NULL DEFAULT 'PENDING',
    "requestTx" TEXT NOT NULL,
    "btcTxid" TEXT,
    "confirmTx" TEXT,
    "refundTx" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Release_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReserveCheck" (
    "id" SERIAL NOT NULL,
    "token" TEXT NOT NULL,
    "runeId" TEXT NOT NULL,
    "custodyAmount" DECIMAL(78,0) NOT NULL,
    "supplyRune" DECIMAL(78,0) NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "utxos" JSONB NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReserveCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cursor" (
    "key" TEXT NOT NULL,
    "block" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cursor_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "Launch_seq_key" ON "Launch"("seq");

-- CreateIndex
CREATE UNIQUE INDEX "Launch_commitAddress_key" ON "Launch"("commitAddress");

-- CreateIndex
CREATE UNIQUE INDEX "Launch_runeId_key" ON "Launch"("runeId");

-- CreateIndex
CREATE UNIQUE INDEX "Launch_tokenAddress_key" ON "Launch"("tokenAddress");

-- CreateIndex
CREATE INDEX "Launch_status_idx" ON "Launch"("status");

-- CreateIndex
CREATE INDEX "Launch_rune_idx" ON "Launch"("rune");

-- CreateIndex
CREATE INDEX "LaunchEvent_launchId_createdAt_idx" ON "LaunchEvent"("launchId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Market_runeId_key" ON "Market"("runeId");

-- CreateIndex
CREATE INDEX "Trade_token_timestamp_idx" ON "Trade"("token", "timestamp");

-- CreateIndex
CREATE INDEX "Trade_trader_idx" ON "Trade"("trader");

-- CreateIndex
CREATE INDEX "ReserveAttestation_token_blockNumber_idx" ON "ReserveAttestation"("token", "blockNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Deposit_seq_key" ON "Deposit"("seq");

-- CreateIndex
CREATE UNIQUE INDEX "Deposit_depositAddress_key" ON "Deposit"("depositAddress");

-- CreateIndex
CREATE INDEX "Deposit_evmRecipient_idx" ON "Deposit"("evmRecipient");

-- CreateIndex
CREATE INDEX "Release_user_idx" ON "Release"("user");

-- CreateIndex
CREATE INDEX "Release_status_idx" ON "Release"("status");

-- CreateIndex
CREATE INDEX "ReserveCheck_token_checkedAt_idx" ON "ReserveCheck"("token", "checkedAt");

-- AddForeignKey
ALTER TABLE "LaunchEvent" ADD CONSTRAINT "LaunchEvent_launchId_fkey" FOREIGN KEY ("launchId") REFERENCES "Launch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trade" ADD CONSTRAINT "Trade_token_fkey" FOREIGN KEY ("token") REFERENCES "Market"("token") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepositCredit" ADD CONSTRAINT "DepositCredit_depositId_fkey" FOREIGN KEY ("depositId") REFERENCES "Deposit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
