import "server-only";
import { NextResponse } from "next/server";
import { limited } from "./ratelimit";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS", "cache-control": "public, max-age=5, stale-while-revalidate=30" };

/** Public read API: open CORS, short cache, 120 requests per minute per IP. */
export async function publicGet(req: Request, load: () => Promise<unknown>) {
  if (limited(req, "api-v1", 120)) return NextResponse.json({ error: "rate limited: 120 requests per minute" }, { status: 429, headers: CORS });
  try {
    const data = await load();
    if (data === null) return NextResponse.json({ error: "not found" }, { status: 404, headers: CORS });
    return NextResponse.json(data, { headers: CORS });
  } catch (e) {
    console.error("api v1", e);
    return NextResponse.json({ error: "temporarily unavailable" }, { status: 503, headers: CORS });
  }
}

export const options = () => new Response(null, { status: 204, headers: CORS });
export const isAddr = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s);
