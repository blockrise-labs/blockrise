"use client";
import { useEffect, useRef } from "react";
import { cx } from "../ui/primitives";
import { VERT } from "./shaders";

/**
 * Full-bleed procedural visual on three.js. Loads three lazily, compiles off the scroll path, renders below device
 * resolution (the art is soft), runs only while on screen and the page is not scrolling, follows the pointer,
 * and holds one still frame for reduced motion.
 * `className` should carry a CSS gradient: it shows before the first frame and wherever WebGL is missing.
 */
export function ShaderCanvas({
  frag,
  className,
  scale = 0.5,
  time0 = 8,
  ratio,
  fps,
}: {
  frag: string;
  className?: string;
  scale?: number;
  time0?: number;
  /** Absolute pixel ratio, overriding `scale` (crisp detail like stars wants 1 CSS px per pixel). */
  ratio?: number;
  /** Frame cap. */
  fps?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let stop = () => {};
    let gone = false;
    import("three").then((THREE) => {
      if (gone) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
      } catch {
        return;
      }
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const canvas = renderer.domElement;
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .9s cubic-bezier(.22,1,.36,1)";
      el.appendChild(canvas);
      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const u = { uTime: { value: time0 }, uRes: { value: new THREE.Vector2(1, 1) }, uMouse: { value: new THREE.Vector2() }, uBoost: { value: 0 } };
      const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: u, depthTest: false, depthWrite: false });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
      scene.add(quad);

      const resize = () => {
        const w = Math.max(1, el.clientWidth);
        const h = Math.max(1, el.clientHeight);
        renderer.setPixelRatio(ratio ?? Math.min(window.devicePixelRatio, 2) * scale);
        renderer.setSize(w, h, false);
        u.uRes.value.set(w, h);
        if (calm) renderer.render(scene, camera);
      };
      const ro = new ResizeObserver(resize);
      ro.observe(el);
      resize();

      const m = { x: 0, y: 0, tx: 0, ty: 0, boost: 0, hover: 0 };
      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        m.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
        m.ty = Math.max(-1, Math.min(1, (0.5 - (e.clientY - r.top) / r.height) * 2));
        m.hover = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom ? 1 : 0;
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      // Hold the frame while the page scrolls: the GPU goes to the compositor, and nobody watches a backdrop mid-flick.
      let scrolledAt = 0;
      const onScroll = () => (scrolledAt = performance.now());
      window.addEventListener("scroll", onScroll, { passive: true });

      let visible = false;
      const io = new IntersectionObserver(([e]) => (visible = Boolean(e?.isIntersecting)), { rootMargin: "120px 0px" });
      io.observe(el);

      let raf = 0;
      let last = performance.now();
      let drawn = 0;
      let shown = false;
      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        if (!visible || document.hidden || (shown && now - scrolledAt < 180) || (fps && shown && now - drawn < 1000 / fps)) return;
        u.uTime.value += Math.min(0.05, (now - last) / 1000); // time only moves on drawn frames, so a held frame resumes without a jump
        last = now;
        drawn = now;
        m.x += (m.tx - m.x) * 0.05;
        m.y += (m.ty - m.y) * 0.05;
        m.boost += (m.hover - m.boost) * 0.04;
        u.uMouse.value.set(m.x, m.y);
        u.uBoost.value = m.boost;
        renderer.render(scene, camera);
        if (!shown) {
          shown = true;
          canvas.style.opacity = "1";
        }
      };
      stop = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("scroll", onScroll);
        quad.geometry.dispose();
        mat.dispose();
        renderer.dispose();
        renderer.forceContextLoss(); // free the GPU context now, not whenever GC gets to it
        canvas.remove();
      };
      // Compile in parallel where the driver allows it, so the first frame never stalls a scroll.
      renderer
        .compileAsync(scene, camera)
        .catch(() => {})
        .then(() => {
          if (gone) return;
          last = performance.now();
          if (calm) {
            renderer.render(scene, camera);
            canvas.style.opacity = "1";
          } else raf = requestAnimationFrame(tick);
        });
    });
    return () => {
      gone = true;
      stop();
    };
  }, [frag, scale, time0, ratio, fps]);
  return <div ref={host} className={cx("pointer-events-none absolute inset-0 overflow-hidden", className)} aria-hidden />;
}
