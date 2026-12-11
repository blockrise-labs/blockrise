import { readLogo } from "@/lib/media";

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const logo = await readLogo((await params).file);
  if (!logo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(logo.bytes), {
    headers: { "content-type": logo.type, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}
