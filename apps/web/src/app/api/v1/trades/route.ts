import { getTrades } from "@/lib/data";
import { isAddr, options as OPTIONS, publicGet } from "@/lib/api";

export const dynamic = "force-dynamic";
export { OPTIONS };
export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const token = q.get("token") ?? "";
  const limit = Math.min(500, Math.max(1, Number(q.get("limit")) || 100));
  return publicGet(req, async () => (isAddr(token) ? { trades: await getTrades(token, limit) } : null));
}
