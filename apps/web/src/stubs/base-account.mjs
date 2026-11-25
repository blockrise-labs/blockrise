// Stub for @base-org/account: the Base Account connector is not offered, so its SDK (and its x402 payment graph) never loads.
export function createBaseAccountSDK() {
  throw new Error("Base Account is not enabled on Blockrise");
}
