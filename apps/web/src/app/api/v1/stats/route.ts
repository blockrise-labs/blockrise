import { feeTotals, protocolStats } from "@/lib/data";
import { options as OPTIONS, publicGet } from "@/lib/api";

export const dynamic = "force-dynamic";
export { OPTIONS };
export const GET = (req: Request) =>
  publicGet(req, async () => {
    const [stats, fees] = await Promise.all([protocolStats(), feeTotals()]);
    const { markets: _m, ...feeSummary } = fees;
    return { ...stats, fees: feeSummary };
  });
