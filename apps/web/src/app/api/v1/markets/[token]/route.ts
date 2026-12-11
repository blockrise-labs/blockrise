import { getMarket, getTrades } from "@/lib/data";
import { isAddr, options as OPTIONS, publicGet } from "@/lib/api";

export const dynamic = "force-dynamic";
export { OPTIONS };
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return publicGet(req, async () => {
    if (!isAddr(token)) return null;
    const market = await getMarket(token);
    return market ? { market, trades: await getTrades(token, 50) } : null;
  });
}
