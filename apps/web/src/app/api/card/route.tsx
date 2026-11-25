import { ImageResponse } from "next/og";
import { BTC_PATH } from "@/lib/btc-glyph";
import { finalRuneName } from "@/lib/rune-name";
import { limited } from "@/lib/ratelimit";
import { leaf } from "@/components/ui/mark";

export const dynamic = "force-dynamic";

const PETALS: [number, number, boolean, string][] = [
  [0, 0, false, "#F46806"],
  [50, 0, true, "#D5C6B3"],
  [0, 50, true, "#B7A797"],
  [50, 50, false, "#A4C924"],
];

/** 1200×630 share card for a named Rune: the amber block on the green horizon, the same world as the hero. */
export async function GET(req: Request) {
  if (limited(req, "card", 60)) return new Response("Too many cards, try again in a minute", { status: 429 });
  const name = finalRuneName(new URL(req.url).searchParams.get("name") ?? "") || "NAME•YOUR•RUNE";
  const letters = name.replace(/•/g, "").length;
  const big = letters <= 8 ? 96 : letters <= 13 ? 76 : letters <= 18 ? 60 : 48;
  const onBlock = letters <= 8 ? 46 : letters <= 13 ? 34 : letters <= 18 ? 27 : 22;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#020306", color: "#eef0f5", overflow: "hidden" }}>
        {[...Array(40)].map((_, i) => (
          <div key={i} style={{ position: "absolute", left: (i * 977) % 1200, top: (i * 613) % 420, width: i % 9 === 0 ? 3 : 2, height: i % 9 === 0 ? 3 : 2, borderRadius: 2, background: "#e9edf7", opacity: 0.25 + ((i * 37) % 60) / 100 }} />
        ))}
        <div style={{ position: "absolute", left: -900, top: 500, width: 3000, height: 3000, borderRadius: 1500, border: "3px solid #c9f04a", background: "#05070a", boxShadow: "0 0 70px 10px rgba(164,201,36,0.55)" }} />
        <div
          style={{
            position: "absolute",
            left: 830,
            top: 150,
            width: 290,
            height: 350,
            borderRadius: 34,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: 26,
            background: "linear-gradient(150deg, #ffb46e 0%, #f46806 52%, #b84300 100%)",
            boxShadow: "0 0 110px 16px rgba(244,104,6,0.42), inset 0 2px 0 rgba(255,255,255,0.5)",
            transform: "rotate(-4deg)",
          }}
        >
          <svg width="40" height="48" viewBox="14 10 36 44">
            <path d={BTC_PATH} fill="#ffe2c2" fillOpacity="0.6" />
          </svg>
          <div style={{ display: "flex", justifyContent: "center", textAlign: "center", fontSize: onBlock, lineHeight: 1.05, color: "#6b2400", fontWeight: 700 }}>{name}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 15, color: "#5c1f00" }}>
            <span>Rune ID · at reveal</span>
            <span>100% in custody</span>
          </div>
        </div>
        <div style={{ position: "absolute", left: 72, top: 64, display: "flex", alignItems: "center", gap: 14 }}>
          <svg width="34" height="34" viewBox="0 0 96 96">
            {PETALS.map(([x, y, flip, fill]) => (
              <path key={fill} d={leaf(x, y, 46, 22, 3, flip)} fill={fill} />
            ))}
          </svg>
          <span style={{ fontSize: 30, fontWeight: 700 }}>Blockrise</span>
        </div>
        <div style={{ position: "absolute", left: 72, top: 190, width: 680, display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 22, color: "#ff8a3d" }}>A Bitcoin Rune</span>
          <span style={{ marginTop: 14, fontSize: big, lineHeight: 1.02, fontWeight: 700, letterSpacing: -2 }}>{name}</span>
          <span style={{ marginTop: 26, fontSize: 30, color: "#a3a9b8" }}>Born on Bitcoin. Built to rise.</span>
        </div>
        <div style={{ position: "absolute", left: 72, bottom: 48, display: "flex", gap: 14, fontSize: 20, color: "#a3a9b8" }}>
          <span style={{ color: "#ff8a3d" }}>Bitcoin Runes</span>
          <span>×</span>
          <span style={{ color: "#b8dc3a" }}>Robinhood Chain</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "cache-control": "public, max-age=86400, immutable" } },
  );
}
