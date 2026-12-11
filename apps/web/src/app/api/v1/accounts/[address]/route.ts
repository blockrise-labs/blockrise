import { accountActivity } from "@/lib/data";
import { isAddr, options as OPTIONS, publicGet } from "@/lib/api";

export const dynamic = "force-dynamic";
export { OPTIONS };
export async function GET(req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  return publicGet(req, async () => (isAddr(address) ? accountActivity(address) : null));
}
