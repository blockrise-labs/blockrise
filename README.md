<p align="center">
  <img src="apps/web/public/logo-512.jpg" width="120" alt="Blockrise" />
</p>

<h1 align="center">Blockrise</h1>

<p align="center">
  <b>Etch a Rune on Bitcoin. Trade it on Robinhood Chain.</b><br/>
  Runes launchpad with 1:1 proof of reserves, bonding-curve markets and a two-way bridge.
</p>

<p align="center">
  <a href="https://blockrise.tech">blockrise.tech</a> ·
  <a href="https://testnet.blockrise.tech">testnet</a> ·
  <a href="https://blockrise.tech/docs#api">API</a>
</p>

---

## How it works

```
 Bitcoin                                   Robinhood Chain
 ───────                                   ───────────────
 commit tx ──► reveal tx (etch + premine)
                     │
          premine lands in custody
                     │
     worker indexes the full premine ───►  BlockriseLaunchpad activates the
                                           reserve-capped ERC-20 (CREATE2)
                                                   │
                                           BlockriseCurve: WETH bonding curve
                                                   │  curve fills
                                                   ▼
                                           Uniswap V2 pool seeded, LP burned

 Runes  ◄──── bridge out (burn) ─────────  ERC-20
 Runes  ───── bridge in (deposit) ───────► ERC-20
```

Every ERC-20 is backed by Runes sitting in a Bitcoin custody address. The launchpad
refuses any mint that would push supply past the attested reserve, and the
`/reserves` dashboard shows custody UTXOs, Runes held and tokens outstanding side by side.

## Features

| Release | What ships |
| --- | --- |
| **V1 Genesis** | Rune launch form, commit/reveal etching with live confirmations, reserve gate, reserve-capped ERC-20, refunds for unfunded commits, reorg rollback |
| **V2 Curve** | Markets explorer, token pages with indexed price charts, ETH/WETH bonding-curve trading, Proof of Reserves dashboard, mismatch alerts |
| **V3 Rise** | Bridge in (Runes → ERC-20) and out (ERC-20 → Runes), graduation to Uniswap V2, two-key custody |
| **V4 Orbit** | Creator fees, atomic creator first buy, launch record inscribed on Bitcoin, pay the etching in ETH or from Unisat / Xverse, account page, swap, live activity tape, public API, protocol history |

The canonical list lives in [`packages/shared/src/features.ts`](packages/shared/src/features.ts);
the site renders its roadmap straight from it.

## Contracts

All contracts are upgradeable (UUPS proxies for the launchpad and curve, a beacon for
Rune tokens). Upgrades, pause and fee settings are owned by a Safe.

| Contract | Robinhood Chain (4663) | Robinhood Testnet (46630) |
| --- | --- | --- |
| `BlockriseLaunchpad` | [`0x66C3…Eb50`](https://robinhoodchain.blockscout.com/address/0x66C31A39E9B7DF007066E540F08A311A309BEb50) | [`0xAb62…feeA`](https://explorer.testnet.chain.robinhood.com/address/0xAb62860e7f1ccD325a3Bfb701A3255667B83feeA) |
| `BlockriseCurve` | [`0xc77f…5246`](https://robinhoodchain.blockscout.com/address/0xc77faffbE92DcC8320586cA78FB44bC3464e5246) | [`0xc77f…5246`](https://explorer.testnet.chain.robinhood.com/address/0xc77faffbE92DcC8320586cA78FB44bC3464e5246) |
| `BlockriseRune` (beacon) | [`0x8834…B3d3`](https://robinhoodchain.blockscout.com/address/0x8834E75d98539D6588Db8D964F26Adca639EB3d3) | [`0xd8dC…9402`](https://explorer.testnet.chain.robinhood.com/address/0xd8dCFd39740725Bf9b69C1a7889a8d27C93d9402) |

Full addresses, implementations and deploy receipts: [`packages/contracts/deployments`](packages/contracts/deployments).
Source is verified on Blockscout; `pnpm mainnet:verification` checks every release.

## Repo layout

```
apps/
  web/        Next.js 16 site and read API (wagmi, viem, three.js)
  worker/     Bitcoin + EVM worker: etching, deposits, releases, reserve checks, indexer
packages/
  contracts/  Solidity, Hardhat, OpenZeppelin upgrades
  db/         Prisma schema and migrations (Postgres)
  shared/     Runes encoding, curve math, networks, feature list
```

## Run it locally

Requires Node 22+, pnpm 10 and Postgres.

```bash
pnpm install
pnpm --filter @blockrise/db migrate:dev
pnpm dev                 # web on :3100 + worker
pnpm test                # unit tests across the monorepo
pnpm --filter @blockrise/contracts test
```

### Environment

| Variable | Used by | Notes |
| --- | --- | --- |
| `NETWORK` | web, worker | `testnet` or `mainnet` |
| `DATABASE_URL` | web, worker | Postgres connection string |
| `RPC_URL` | web, worker | Robinhood Chain RPC |
| `MEMPOOL_API` | web, worker | Esplora-compatible Bitcoin API |
| `UNISAT_API`, `UNISAT_API_KEY` | web, worker | Runes index lookups |
| `DEPLOYER_PRIVATE_KEY` | worker, contracts | operator key for Bitcoin custody and attestations |
| `CUSTODY_PUBKEY` | web | compressed custody pubkey for Bitcoin address derivation |
| `NEXT_PUBLIC_NETWORK`, `NEXT_PUBLIC_SITE_URL` | web | build-time |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | web | optional |

Tuning knobs with defaults: `COMMIT_TTL_HOURS` (24), `REVEAL_CONFIRMATIONS` (3),
`DEPOSIT_CONFIRMATIONS` (3), `POLL_MS` (5000), `MEDIA_DIR` (`./media`).

## Branches

`main` is development, `testnet` and `mainnet` track what is deployed on each network.
CI builds a release bundle per branch.

## License

[MIT](LICENSE)
