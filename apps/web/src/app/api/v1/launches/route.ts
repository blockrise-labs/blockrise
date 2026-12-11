import { recentLaunches } from "@/lib/data";
import { options as OPTIONS, publicGet } from "@/lib/api";

export const dynamic = "force-dynamic";
export { OPTIONS };
export const GET = (req: Request) =>
  publicGet(req, async () => ({
    launches: (await recentLaunches(50)).map(({ revealHex: _h, refundBtcAddress: _r, events, ...l }) => ({ ...l, lastEvent: events[0] ?? null })),
  }));
