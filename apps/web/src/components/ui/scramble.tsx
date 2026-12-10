"use client";
import { useEffect, useRef } from "react";

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789•#/+";

/**
 * Decodes the text in place the first time it scrolls into view: each glyph cycles, then locks left to right.
 * The server renders the final text, so readers without JS, crawlers and reduced motion get it unchanged.
 */
export function Scramble({ text, duration = 900, className }: { text: string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // Mutate React's own text node, so a later render with new text still lands.
    const el = ref.current?.firstChild;
    if (!el || el.nodeType !== Node.TEXT_NODE || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const run = () => {
      const t0 = performance.now();
      const lock = Array.from(text, (_, i) => (i / Math.max(1, text.length)) * duration * 0.75 + Math.random() * duration * 0.25);
      const step = (now: number) => {
        const t = now - t0;
        let out = "";
        for (let i = 0; i < text.length; i++) {
          const c = text[i]!;
          out += c === " " || c === "\n" || t >= lock[i]! ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        }
        el.nodeValue = out;
        if (t < duration) raf = requestAnimationFrame(step);
        else el.nodeValue = text;
      };
      raf = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        run();
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    io.observe(ref.current!);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.nodeValue = text;
    };
  }, [text, duration]);
  return (
    <span ref={ref} className={className} style={{ whiteSpace: "pre-line" }}>
      {text}
    </span>
  );
}
