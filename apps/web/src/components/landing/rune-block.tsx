"use client";
import { AnimatePresence, motion, useMotionValue, useSpring } from "framer-motion";
import { Fragment } from "react";
import { BTC_PATH } from "@/lib/btc-glyph";

// Sizes in container width units so the face scales with the block.
const sizeFor = (len: number) => `${len <= 7 ? 14.4 : len <= 11 ? 11.2 : len <= 16 ? 8.8 : 6.9}cqw`;

/** The Rune as an amber block with its name cut into the face. Tilts toward the pointer; `sweep` replays the etch pass. */
export function RuneBlock({ name, placeholder, sweep, etched }: { name: string; placeholder: string; sweep: number; etched: boolean }) {
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const sx = useSpring(rx, { stiffness: 160, damping: 18 });
  const sy = useSpring(ry, { stiffness: 160, damping: 18 });
  const shown = name || placeholder;
  const parts = shown.split("•");
  return (
    <div
      className="relative grid w-full place-items-center [perspective:1100px]"
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        ry.set(((e.clientX - r.left) / r.width - 0.5) * 18);
        rx.set(-((e.clientY - r.top) / r.height - 0.5) * 14);
      }}
      onPointerLeave={() => {
        rx.set(0);
        ry.set(0);
      }}
    >
      <motion.div style={{ rotateX: sx, rotateY: sy, transformStyle: "preserve-3d" }} className="relative aspect-[26/31] w-full [container-type:inline-size]">
        {/* Slab thickness: darker layers stepping back in depth */}
        {[36, 24, 12].map((z) => (
          <div key={z} className="absolute inset-0 rounded-[28px] bg-[#8a3300]" style={{ transform: `translateZ(-${z}px)`, opacity: 1 - z / 60 }} />
        ))}
        <div
          className="absolute inset-0 overflow-hidden rounded-[28px]"
          style={{
            background: "linear-gradient(150deg, #ffb46e 0%, #f46806 52%, #b84300 100%)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -28px 56px rgba(110,36,0,0.35), 0 40px 90px -30px rgba(244,104,6,0.6)",
          }}
        >
          <svg viewBox="14 10 36 44" className="absolute top-6 left-6 h-12 w-10" aria-hidden>
            <path d={BTC_PATH} fill="#ffe2c2" fillOpacity="0.55" />
          </svg>
          <AnimatePresence>
            {etched && (
              <motion.span initial={{ opacity: 0, scale: 1.3 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="absolute top-6 right-6 rounded-md border border-[#7a2a00]/40 px-2 py-1 font-mono text-[11px] text-[#5c1f00]">
                Etched · preview
              </motion.span>
            )}
          </AnimatePresence>
          <div className="absolute inset-x-6 top-1/2 -translate-y-1/2 text-center">
            <p
              className="font-display leading-[1.02] font-semibold break-words text-[#6b2400]"
              style={{ fontSize: sizeFor(shown.replace(/•/g, "").length), textShadow: "0 1px 0 rgba(255,214,170,0.65), 0 -1px 0 rgba(80,24,0,0.45)", opacity: name ? 1 : 0.55 }}
            >
              {parts.map((p, i) => (
                <Fragment key={i}>
                  {i > 0 && (
                    <>
                      •<wbr />
                    </>
                  )}
                  {p}
                </Fragment>
              ))}
            </p>
          </div>
          <div className="absolute inset-x-6 bottom-5 flex flex-col gap-0.5 font-mono text-[10px] whitespace-nowrap text-[#5c1f00]/80">
            <span>Rune ID · at reveal</span>
            <span>100% in custody</span>
          </div>
          <AnimatePresence>
            {sweep > 0 && (
              <motion.div
                key={sweep}
                initial={{ top: "-4%", opacity: 1 }}
                animate={{ top: "104%", opacity: [1, 1, 0] }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-x-0 h-[2px] bg-[#fff3e0]"
                style={{ boxShadow: "0 0 18px 4px rgba(255,220,180,0.9)" }}
              />
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
