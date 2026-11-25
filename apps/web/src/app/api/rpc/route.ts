import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { limited } from "@/lib/ratelimit";

const ALLOWED = new Set([
  "eth_chainId", "net_version", "eth_blockNumber", "eth_call", "eth_estimateGas", "eth_getBalance", "eth_getTransactionCount",
  "eth_getTransactionReceipt", "eth_getTransactionByHash", "eth_gasPrice", "eth_maxPriorityFeePerGas", "eth_feeHistory",
  "eth_getBlockByNumber", "eth_getCode", "eth_getLogs",
]);
const call = z.object({ jsonrpc: z.literal("2.0"), id: z.union([z.number(), z.string(), z.null()]), method: z.string(), params: z.array(z.unknown()).optional() });
const body = z.union([call, z.array(call).max(20)]);

export async function POST(req: Request) {
  if (limited(req, "rpc", 600)) return NextResponse.json({ error: "rate limited" }, { status: 429 });
  const text = await req.text();
  if (text.length > 64_000) return NextResponse.json({ error: "payload too large" }, { status: 413 });
  let parsed: z.infer<typeof body>;
  try {
    parsed = body.parse(JSON.parse(text));
  } catch {
    return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } }, { status: 400 });
  }
  const calls = Array.isArray(parsed) ? parsed : [parsed];
  const denied = calls.find((c) => !ALLOWED.has(c.method));
  if (denied) return NextResponse.json({ jsonrpc: "2.0", id: denied.id, error: { code: -32601, message: `Method ${denied.method} not available` } }, { status: 200 });
  const upstream = await fetch(env().RPC_URL, { method: "POST", headers: { "content-type": "application/json" }, body: text, signal: AbortSignal.timeout(20_000) });
  return new NextResponse(await upstream.text(), { status: upstream.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
