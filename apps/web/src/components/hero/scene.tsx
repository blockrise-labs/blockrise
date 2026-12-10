"use client";
import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { BTC_PATH } from "@/lib/btc-glyph";
import { fitName } from "@/lib/name-layout";
import { PLASMA_ORB } from "../fx/shaders";

const BG = new THREE.Color("#0b0a09");
const Z_ORB = -2.6; // the plasma sits behind the block
const FACE = { w: 2.4, h: 2.9 }; // engraving area on the block's front face

const cssVar = (v: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fallback;

/** Paints the Rune name as the engraving cut into the block's face. */
function facePainter(narrow: boolean) {
  const display = cssVar("--font-display-face", "monospace");
  const mono = cssVar("--font-geist-mono", "monospace");
  const face = document.createElement("canvas");
  face.width = narrow ? 512 : 1024;
  face.height = Math.round((face.width * FACE.h) / FACE.w);
  const tex = new THREE.CanvasTexture(face);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const paint = (name: string, ghost: boolean) => {
    const g = face.getContext("2d")!;
    const W = face.width;
    const H = face.height;
    const d = W / 512;
    g.clearRect(0, 0, W, H);
    if (name) {
      const fitted = fitName(name, (line) => ((g.font = `700 100px ${display}`), g.measureText(line).width / 100), { w: W * 0.82, h: H * 0.42 });
      const fs = Math.min(fitted.size, W * 0.17);
      g.font = `700 ${fs}px ${display}`;
      g.textAlign = "center";
      const cap = g.measureText("H").actualBoundingBoxAscent;
      const gap = fs * 0.24;
      const top = H * 0.56 - (fitted.lines.length * cap + (fitted.lines.length - 1) * gap) / 2;
      fitted.lines.forEach((l, i) => {
        const y = top + cap + i * (cap + gap);
        g.fillStyle = `rgba(255,214,170,${ghost ? 0.22 : 0.55})`; // lit lower lip of the cut
        g.fillText(l, W / 2, y + 2 * d);
        g.fillStyle = `rgba(92,31,0,${ghost ? 0.38 : 0.92})`;
        g.fillText(l, W / 2, y);
      });
      g.font = `500 ${Math.round(14 * d)}px ${mono}`;
      g.fillStyle = "rgba(92,31,0,0.5)";
      g.textAlign = "left";
      g.fillText("RUNE ID · AT REVEAL", W * 0.08, H * 0.94);
      g.textAlign = "right";
      g.fillText("100% IN CUSTODY", W * 0.92, H * 0.94);
    }
    tex.needsUpdate = true;
  };
  return { tex, paint, fontReady: document.fonts.load(`700 100px ${display}`) };
}

/** Raised ₿ for the block face, extruded from the logo path. */
function glyphGeometry() {
  const svg = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="${BTC_PATH}"/></svg>`);
  const shapes = svg.paths.flatMap((p) => p.toShapes());
  const g = new THREE.ExtrudeGeometry(shapes, { depth: 1.2, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.3, bevelSegments: 3, curveSegments: 10 });
  g.center();
  const s = 0.046;
  g.scale(s, -s, -s); // SVG y points down; flipping z too keeps the winding front-facing
  return g;
}

/** Block body with a baked top-to-bottom tone ramp, like light falling through amber. */
function blockGeometry() {
  const g = new RoundedBoxGeometry(2.6, 3.1, 1.5, 8, 0.26);
  const pos = g.attributes.position!;
  const top = new THREE.Color("#ff8f33");
  const bottom = new THREE.Color("#b83a00");
  const c = new THREE.Color();
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = THREE.MathUtils.clamp((pos.getY(i) + 1.55) / 3.1 + (pos.getX(i) < 0 ? 0.08 : -0.04), 0, 1);
    c.copy(bottom).lerp(top, k * k);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

function radialTexture(stops: [number, string][]) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([o, col]) => grd.addColorStop(o, col));
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const ORB_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const RING_FRAG = /* glsl */ `
  uniform float uT; varying vec2 vUv;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float w = 0.035 + uT * 0.05;
    float a = exp(-pow((r - 0.96) / w, 2.0)) * (1.0 - uT);
    gl_FragColor = vec4(vec3(1.0, 0.7, 0.4) * a * 2.2, a);
  }`;

type Api = { setName: (name: string, ghost: boolean) => void; etch: () => void };
type Props = {
  /** The stage element in the page layout; the orb and the block are framed inside it. */
  anchor: RefObject<HTMLElement | null>;
  name: string;
  ghost: boolean;
  etchKey: number;
  onTap?: () => void;
  onReady?: () => void;
  onFallback?: () => void;
};

export default function HeroScene({ anchor, name, ghost, etchKey, onTap, onReady, onFallback }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const tap = useRef(onTap);
  const named = useRef({ name, ghost });
  useEffect(() => {
    tap.current = onTap;
  }, [onTap]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const narrow = el.clientWidth < 768;
    const renderer = new THREE.WebGLRenderer({ antialias: !narrow, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, narrow ? 1.5 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.setClearColor(BG, 1);
    const canvas = renderer.domElement;
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:pan-y";
    el.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = BG;
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 400);
    const CAM = new THREE.Vector3(0, 0.6, 14);
    const LOOK = new THREE.Vector3(0, 0, 0);
    camera.position.copy(CAM);
    camera.lookAt(LOOK);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    // Plasma orb: the Bitcoin core the Rune is forged in.
    const orbU = { uTime: { value: 6 }, uRes: { value: new THREE.Vector2(1, 1) }, uMouse: { value: new THREE.Vector2() }, uBoost: { value: 0 } };
    const orb = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({ vertexShader: ORB_VERT, fragmentShader: PLASMA_ORB, uniforms: orbU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    );
    orb.position.z = Z_ORB;
    scene.add(orb);
    const nebula = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialTexture([
          [0, "rgba(255,110,20,0.22)"],
          [0.4, "rgba(190,50,0,0.1)"],
          [1, "rgba(120,20,0,0)"],
        ]),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    nebula.position.z = Z_ORB - 1;
    scene.add(nebula);

    // Etch shockwave: one ring that leaves the block and fades.
    const ringU = { uT: { value: 1 } };
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ vertexShader: ORB_VERT, fragmentShader: RING_FRAG, uniforms: ringU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    ring.position.z = -0.4;
    ring.visible = false;
    scene.add(ring);

    // The Rune block: amber, clear-coated, lit from inside, with a raised ₿.
    const blockGroup = new THREE.Group();
    const block = new THREE.Mesh(
      blockGeometry(),
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.32,
        metalness: 0,
        clearcoat: 0.65,
        clearcoatRoughness: 0.2,
        emissive: new THREE.Color("#ff4a00"),
        emissiveIntensity: 0.1,
        envMapIntensity: 0.5,
      }),
    );
    blockGroup.add(block);
    const glyph = new THREE.Mesh(
      glyphGeometry(),
      new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#ffc58c"), roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, emissive: new THREE.Color("#ff8a30"), emissiveIntensity: 0.22, envMapIntensity: 0.7 }),
    );
    glyph.scale.setScalar(0.4);
    glyph.position.set(-0.74, 1.0, 0.79);
    blockGroup.add(glyph);
    const painter = facePainter(narrow);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(FACE.w, FACE.h),
      new THREE.MeshStandardMaterial({ map: painter.tex, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    face.position.z = 0.756;
    blockGroup.add(face);
    const sweepMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.82, 0.55).multiplyScalar(4), toneMapped: false, transparent: true, depthWrite: false });
    const sweep = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 0.04), sweepMat);
    sweep.position.z = 0.8;
    sweep.visible = false;
    blockGroup.add(sweep);
    blockGroup.rotation.set(0.08, -0.3, 0.02);
    scene.add(blockGroup);

    const inner = new THREE.PointLight("#ff7a1a", 2, 12, 2);
    scene.add(inner);
    const key = new THREE.DirectionalLight("#fff1e0", 1.4);
    key.position.set(-5, 6, 7);
    scene.add(key);
    const rim = new THREE.DirectionalLight("#ffd9b0", 1.4);
    rim.position.set(-6, 8, -10);
    scene.add(rim);
    const lime = new THREE.DirectionalLight("#b8e04a", 0.9);
    lime.position.set(6, -5, 3);
    scene.add(lime);
    scene.add(new THREE.AmbientLight("#2a1c14", 0.6));

    // Fragments: small blocks spiralling into the core, colored like the four pieces of the mark.
    const M = narrow ? 36 : 72;
    const frags = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), M);
    const tint = [new THREE.Color("#ff8a3d").multiplyScalar(1.4), new THREE.Color("#b8e03a").multiplyScalar(1.15), new THREE.Color("#efe6d3")];
    const seeds = Array.from({ length: M }, (_, i) => {
      frags.setColorAt(i, tint[i % 7 === 0 ? 2 : i % 4 === 0 ? 1 : 0]!);
      return { a0: Math.random() * Math.PI * 2, speed: 0.04 + Math.random() * 0.05, phase: Math.random(), size: 0.05 + Math.random() * 0.09, spin: (Math.random() - 0.5) * 3, tilt: 0.28 + Math.random() * 0.18, z: (Math.random() - 0.5) * 2 };
    });
    scene.add(frags);
    const dummy = new THREE.Object3D();

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.5, 0.92);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    let useBloom = true;

    // Input: tilt with the pointer, drag the block to spin it, click it to etch.
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let scroll = 0;
    let spin = 0;
    let spinV = 0;
    let drag: { x: number; moved: number } | null = null;
    let etchAt = -10;
    let waveAt = -10;
    let launched = true;
    let bump = 0;
    let boost = 0;
    let nudge = 0;
    let hover = 0;
    let hoverT = 0;
    const hits = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.intersectObject(block, false).length > 0;
    };
    const etch = () => {
      etchAt = timer.getElapsed();
      launched = false;
    };
    const repaint = () => painter.paint(named.current.name, named.current.ghost);
    const setName = (name: string, ghost: boolean) => {
      if (!ghost && name !== named.current.name) nudge = 1;
      named.current = { name, ghost };
      repaint();
    };
    let alive = true;
    painter.fontReady.then(() => alive && repaint()).catch(() => {});
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    const onCanvasMove = (e: PointerEvent) => {
      if (drag) {
        const dx = e.clientX - drag.x;
        drag.x = e.clientX;
        drag.moved += Math.abs(dx);
        spin += dx * 0.012;
        spinV = dx * 0.012;
      } else if (e.pointerType === "mouse") {
        const h = hits(e);
        hoverT = h ? 1 : 0;
        canvas.style.cursor = h ? "grab" : "";
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!hits(e)) return;
      drag = { x: e.clientX, moved: 0 };
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
    };
    const onUp = (e: PointerEvent) => {
      if (!drag) return;
      if (drag.moved < 6) tap.current?.();
      drag = null;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      canvas.style.cursor = "grab";
    };
    const onLeave = () => (hoverT = 0);
    const onScroll = () => {
      scroll = Math.min(1, Math.max(0, window.scrollY / Math.max(1, el.clientHeight)));
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    canvas.addEventListener("pointermove", onCanvasMove);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);

    // Composition: center the orb and the block inside the page's stage element.
    const base = { x: 0, y: 0, s: 1, orbR: 3 };
    const plane = new THREE.Plane();
    const toWorld = (px: number, py: number, z: number, W: number, H: number) => {
      ndc.set((px / W) * 2 - 1, -(py / H) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      plane.set(new THREE.Vector3(0, 0, 1), -z);
      return ray.ray.intersectPlane(plane, new THREE.Vector3()) ?? new THREE.Vector3(0, 0, z);
    };
    const place = () => {
      const W = el.clientWidth;
      const H = el.clientHeight;
      const cr = el.getBoundingClientRect();
      const ar = anchor.current?.getBoundingClientRect();
      const a = ar && ar.height > 40 ? { x: ar.left - cr.left, y: ar.top - cr.top, w: ar.width, h: ar.height } : { x: W * 0.3, y: H * 0.15, w: W * 0.4, h: H * 0.6 };
      camera.position.copy(CAM);
      camera.lookAt(LOOK);
      camera.updateMatrixWorld();
      const cx = a.x + a.w / 2;
      const cy = a.y + a.h / 2;
      const bh = Math.min(a.h * 0.5, a.w * 0.46 * (3.1 / 2.6));
      const c0 = toWorld(cx, cy, 0, W, H);
      const c1 = toWorld(cx, cy + bh / 2, 0, W, H);
      base.x = c0.x;
      base.y = c0.y;
      base.s = Math.abs(c0.y - c1.y) / 1.55;
      const orbPx = Math.min(Math.max(a.h * 1.5, a.w * 1.05), H * 1.15, W * 1.3);
      const o0 = toWorld(cx, cy, Z_ORB, W, H);
      const o1 = toWorld(cx + orbPx / 2, cy, Z_ORB, W, H);
      base.orbR = o1.x - o0.x;
      orb.position.set(o0.x, o0.y, Z_ORB);
      orb.scale.setScalar((base.orbR * 2) / 0.86);
      nebula.position.set(o0.x, o0.y, Z_ORB - 1);
      nebula.scale.setScalar(base.orbR * 4.2);
      orbU.uRes.value.set(orbPx, orbPx);
      repaint();
    };
    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      bloom.resolution.set(w / 2, h / 2);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      place();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    if (anchor.current) ro.observe(anchor.current);
    resize();
    api.current = { setName, etch };

    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = Boolean(e?.isIntersecting)), { threshold: 0 });
    io.observe(el);

    // Frame-time guard: drop bloom, then fall back to the static drawing if the device can't keep up.
    let stage = 0;
    let frames = 0;
    let acc = 0;
    let lastT = performance.now();

    const timer = new THREE.Timer();
    let raf = 0;
    let first = true;
    const tick = (ts?: number) => {
      raf = requestAnimationFrame(tick);
      timer.update(ts);
      if (!visible || document.hidden) {
        lastT = performance.now();
        return;
      }
      const t = timer.getElapsed();
      const dt = Math.min(0.05, timer.getDelta());
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      hover += (hoverT - hover) * 0.06;
      if (!drag) {
        spin += spinV;
        spinV *= 0.94;
        if (Math.abs(spinV) < 0.002) spin += (Math.round(spin / (Math.PI * 2)) * Math.PI * 2 - spin) * 0.03;
      }
      bump *= 0.92;
      boost *= 0.982;
      nudge *= 0.86;
      const pe = t - etchAt;
      sweep.visible = pe >= 0 && pe < 0.6;
      if (sweep.visible) {
        sweep.position.y = 1.45 - (pe / 0.6) * 2.9;
        sweepMat.opacity = 0.4 + Math.sin((pe / 0.6) * Math.PI) * 0.6;
      }
      if (!launched && pe >= 0.55) {
        launched = true;
        waveAt = t;
        bump = 1;
        boost = 1;
        spinV += 0.27;
      }
      const L = (pe - 0.55) / 1.4;
      const launch = L > 0 && L < 1 ? Math.sin(Math.PI * Math.pow(L, 0.6)) * 1.1 : 0;
      const lift = Math.min(1, t / 2.4);
      const ease = 1 - Math.pow(1 - lift, 3);
      blockGroup.position.x = base.x;
      blockGroup.position.y = base.y + (-(1 - ease) * 1.2 + Math.sin(t * 0.6) * 0.06 + launch) * base.s + scroll * 1.4;
      blockGroup.scale.setScalar(base.s * (1 + nudge * 0.025 + hover * 0.02));
      blockGroup.rotation.y = -0.3 + pointer.x * 0.24 + Math.sin(t * 0.25) * 0.06 + spin;
      blockGroup.rotation.x = 0.08 + pointer.y * 0.09;
      inner.position.set(base.x, blockGroup.position.y - 0.4 * base.s, -1.8);
      inner.intensity = 1.2 + ease * 1.2 + bump * 9;

      orbU.uTime.value += dt * (1 + boost * 2.5);
      orbU.uMouse.value.set(pointer.x, -pointer.y);
      orbU.uBoost.value = Math.min(1, boost * 0.9 + hover * 0.35);
      orb.position.y = base.y + scroll * 0.6;
      orb.rotation.z = t * 0.01;
      nebula.material.opacity = 0.85 + boost * 0.4;

      const w = t - waveAt;
      ring.visible = w >= 0 && w < 1.6;
      if (ring.visible) {
        const k = w / 1.6;
        ring.position.set(blockGroup.position.x, blockGroup.position.y, -0.4);
        ring.scale.setScalar(base.s * (2 + Math.pow(k, 0.6) * 9));
        ringU.uT.value = k;
      }

      const climb = 1 + boost * 5;
      for (let i = 0; i < M; i++) {
        const s = seeds[i]!;
        s.phase = (s.phase + s.speed * climb * dt) % 1;
        const life = s.phase;
        const rr = base.orbR * (1.05 - life * 0.9);
        const ang = s.a0 + life * Math.PI * 3.2 + t * 0.05;
        const k = Math.sin(Math.PI * Math.min(1, life * 1.15));
        dummy.position.set(base.x + Math.cos(ang) * rr, base.y + Math.sin(ang) * rr * s.tilt + scroll * 0.6, Z_ORB * 0.4 + s.z + Math.sin(ang) * 0.8);
        dummy.rotation.set(t * s.spin, t * s.spin * 0.7, 0);
        dummy.scale.setScalar(s.size * k * Math.max(0.6, base.s));
        dummy.updateMatrix();
        frags.setMatrixAt(i, dummy.matrix);
      }
      frags.instanceMatrix.needsUpdate = true;

      camera.position.set(CAM.x + pointer.x * 0.35, CAM.y - pointer.y * 0.2 + scroll * 0.5, CAM.z);
      camera.lookAt(LOOK);
      if (useBloom) composer.render();
      else renderer.render(scene, camera);

      const now = performance.now();
      const fdt = now - lastT;
      lastT = now;
      if (first) {
        first = false;
        onReady?.();
      } else if (stage < 2 && t > 1.5) {
        frames++;
        acc += fdt;
        if (frames === 60) {
          const avg = acc / 60;
          frames = 0;
          acc = 0;
          if (avg > 34 && stage === 0) {
            useBloom = false;
            renderer.setPixelRatio(1);
            resize();
            stage = 1;
          } else if (avg > 40 && stage === 1) {
            stage = 2;
            onFallback?.();
          } else stage = 2;
        }
      }
    };
    tick();

    return () => {
      alive = false;
      api.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onScroll);
      canvas.removeEventListener("pointermove", onCanvasMove);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      nebula.material.map?.dispose();
      painter.tex.dispose();
      bloom.dispose();
      composer.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [anchor, onReady, onFallback]);

  useEffect(() => {
    if (api.current) api.current.setName(name, ghost);
    else named.current = { name, ghost };
  }, [name, ghost]);
  useEffect(() => {
    if (etchKey) api.current?.etch();
  }, [etchKey]);

  return <div ref={host} className="absolute inset-0" />;
}
