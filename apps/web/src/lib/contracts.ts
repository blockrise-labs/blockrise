import { blockriseCurveAbi, blockriseLaunchpadAbi, blockriseRuneAbi } from "@blockrise/shared";
import { DEPLOYMENT } from "./network";

export const CURVE = DEPLOYMENT?.contracts.BlockriseCurve.proxy;
export const LAUNCHPAD = DEPLOYMENT?.contracts.BlockriseLaunchpad.proxy;
export const WETH = DEPLOYMENT?.weth;
export { blockriseCurveAbi, blockriseLaunchpadAbi, blockriseRuneAbi };

/** Human message from a viem/wallet error without leaking stack noise. */
export function txError(e: unknown): string {
  const err = e as { shortMessage?: string; message?: string; cause?: { data?: { errorName?: string } } };
  const name = err.cause?.data?.errorName;
  const known: Record<string, string> = {
    QuoteExpired: "Quote expired before the transaction landed. Refresh and sign again",
    Slippage: "Price moved past your slippage limit",
    ZeroAmount: "Enter an amount above zero",
    BadStatus: "This market is not trading on the curve right now",
    ReserveExceeded: "That mint would exceed the attested reserve",
    BadBtcAddress: "That Bitcoin address was rejected",
    BadAmount: "Amount must be a whole Rune unit",
    EnforcedPause: "Trading is paused for maintenance",
    DevBuyTooLarge: "First buy is above the cap of 10% of the graduation target",
    NothingToClaim: "No creator fees to claim yet",
    NameActive: "This Rune's market is already open; trade it on the curve",
    NothingToWithdraw: "Nothing escrowed for this Rune from this wallet",
  };
  if (name && known[name]) return known[name];
  if (/User rejected|denied/i.test(err.shortMessage ?? err.message ?? "")) return "Signature rejected in wallet";
  return (err.shortMessage ?? err.message ?? "Transaction failed").split("\n")[0]!.slice(0, 160);
}
