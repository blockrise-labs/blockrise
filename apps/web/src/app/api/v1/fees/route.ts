import { feeTotals } from "@/lib/data";
import { options as OPTIONS, publicGet } from "@/lib/api";

export const dynamic = "force-dynamic";
export { OPTIONS };
export const GET = (req: Request) => publicGet(req, feeTotals);
