import { NextResponse } from "next/server";
import { MAX_LOGO_BYTES, saveLogo, sniffImage } from "@/lib/media";
import { limited } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/** Logo upload for a launch: PNG, JPEG or WebP up to 2 MB, checked by content. */
export async function POST(req: Request) {
  if (limited(req, "media", 10)) return NextResponse.json({ error: "Too many uploads, try again in a minute" }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Attach an image file" }, { status: 400 });
  if (file.size > MAX_LOGO_BYTES) return NextResponse.json({ error: "Logo must be 2 MB or smaller" }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniffImage(bytes);
  if (!ext) return NextResponse.json({ error: "Use a PNG, JPEG or WebP image" }, { status: 415 });
  return NextResponse.json({ logo: await saveLogo(bytes, ext) }, { status: 201 });
}
