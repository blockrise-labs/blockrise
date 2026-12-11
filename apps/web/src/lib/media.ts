import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "./env";

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
export const LOGO_TYPES = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" } as const;
export type LogoExt = keyof typeof LOGO_TYPES;

/** Detects the format from magic bytes, never from the client's filename or MIME type. */
export function sniffImage(b: Uint8Array): LogoExt | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (String.fromCharCode(...b.subarray(0, 4)) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP") return "webp";
  return null;
}

const dir = () => resolve(env().MEDIA_DIR);

/** Content-addressed store: the same image always maps to the same name. */
export async function saveLogo(bytes: Uint8Array, ext: LogoExt) {
  const name = `${createHash("sha256").update(bytes).digest("hex")}.${ext}`;
  await mkdir(dir(), { recursive: true });
  await writeFile(join(dir(), name), bytes, { flag: "w" });
  return name;
}

export async function readLogo(name: string) {
  const m = /^([0-9a-f]{64})\.(png|jpg|webp)$/.exec(name);
  if (!m) return null;
  try {
    return { bytes: await readFile(join(dir(), name)), type: LOGO_TYPES[m[2] as LogoExt] };
  } catch {
    return null;
  }
}

export const logoUrl = (name: string | null | undefined) => (name ? `/api/media/${name}` : null);
