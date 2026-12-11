import { activityFeed } from "@/lib/data";
import { options as OPTIONS, publicGet } from "@/lib/api";

export const dynamic = "force-dynamic";
export { OPTIONS };
export function GET(req: Request) {
  const limit = Math.min(100, Math.max(1, Number(new URL(req.url).searchParams.get("limit")) || 30));
  return publicGet(req, async () => ({ items: await activityFeed(limit) }));
}
