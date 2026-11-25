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

const BG = new THREE.Color("#020306");
const Z_TEXT = -4; // depth of the giant name behind the block
const FACE = { w: 2.4, h: 2.9 }; // engraving area on the block's front face

const cssVar = (v: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fallback;

/** Paints the Rune name twice: as the giant masthead behind the block and as the engraving cut into its face. */
function namePainter(narrow: boolean) {
  const display = cssVar("--font-display-face", "sans-serif");
  const mono = cssVar("--font-geist-mono", "monospace");
  const big = document.createElement("canvas");
  big.width = narrow ? 1024 : 2048;
  big.height = big.width / 2;
  const face = document.createElement("canvas");
  face.width = narrow ? 512 : 1024;
  face.height = Math.round((face.width * FACE.h) / FACE.w);
  const tex = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const bigTex = tex(big);
  const faceTex = tex(face);
  const fit = (g: CanvasRenderingContext2D, name: string, w: number, h: number) =>
    fitName(name, (line) => ((g.font = `600 100px ${display}`), g.measureText(line).width / 100), { w, h });
  let aspect = 4;

  const paint = (name: string, ghost: boolean) => {
    let g = big.getContext("2d")!;
    g.clearRect(0, 0, big.width, big.height);
    if (name) {
      const bw = big.width * 0.96;
      const { lines, size } = fit(g, name, bw, Math.min(big.height * 0.96, bw / aspect));
      g.font = `600 ${size}px ${display}`;
      g.textAlign = "center";
      const cap = g.measureText("H").actualBoundingBoxAscent;
      const gap = size * 0.2;
      const total = lines.length * cap + (lines.length - 1) * gap;
      const top = (big.height - total) / 2;
      const a = ghost ? 0.4 : 0.95;
      const grd = g.createLinearGradient(0, top, 0, top + total);
      grd.addColorStop(0, `rgba(244,236,224,${a})`);
      grd.addColorStop(1, `rgba(244,236,224,${a * 0.28})`);
      g.fillStyle = grd;
      lines.forEach((l, i) => g.fillText(l, big.width / 2, top + cap + i * (cap + gap)));
    }
    bigTex.needsUpdate = true;

    g = face.getContext("2d")!;
    const W = face.width;
    const H = face.height;
    const d = W / 512;
    g.clearRect(0, 0, W, H);
    if (name) {
      const fitted = fit(g, name, W * 0.82, H * 0.4);
      const fs = Math.min(fitted.size, W * 0.2);
      g.font = `600 ${fs}px ${display}`;
      g.textAlign = "center";
      const cap = g.measureText("H").actualBoundingBoxAscent;
      const gap = fs * 0.22;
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
    faceTex.needsUpdate = true;
  };
  return { bigTex, faceTex, paint, setAspect: (a: number) => void (aspect = a), fontReady: document.fonts.load(`600 100px ${display}`) };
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

function haloTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, "rgba(255,120,30,0.32)");
  grd.addColorStop(0.35, "rgba(244,104,6,0.1)");
  grd.addColorStop(1, "rgba(244,104,6,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const shellVertex = /* glsl */ `
  varying vec3 vNormal; varying vec3 vView; varying vec3 vPos;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    vPos = position;
    gl_Position = projectionMatrix * mv;
  }`;

const atmosphereFragment = /* glsl */ `
  uniform vec3 uColor; uniform float uPower; uniform float uIntensity;
  varying vec3 vNormal; varying vec3 vView; varying vec3 vPos;
  void main() {
    float d = abs(dot(vNormal, vView));
    float glow = pow(d, uPower) * uIntensity;
    gl_FragColor = vec4(uColor * glow, glow);
  }`;

// Planet: dark ground, a hot green limb, a faint network grid near the block and the etch shockwave.
const surfaceFragment = /* glsl */ `
  uniform vec3 uRim; uniform float uPulse; uniform vec3 uOrigin;
  varying vec3 vNormal; varying vec3 vView; varying vec3 vPos;
  float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float noise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
  void main() {
    float n = noise(vPos*0.12)*0.6 + noise(vPos*0.5)*0.3 + noise(vPos*1.6)*0.1;
    vec3 p = normalize(vPos);
    float lon = atan(p.z, p.x); float lat = asin(clamp(p.y, -1.0, 1.0));
    float grid = smoothstep(0.992, 1.0, cos(lon*90.0)) + smoothstep(0.992, 1.0, cos(lat*90.0));
    float d = distance(vPos, uOrigin);
    float near = smoothstep(22.0, 2.0, d);
    float ring = uPulse >= 0.0 ? smoothstep(1.4, 0.0, abs(d - uPulse*16.0)) * exp(-uPulse*1.1) : 0.0;
    float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), 3.0);
    vec3 base = mix(vec3(0.006,0.008,0.010), vec3(0.028,0.036,0.018), n);
    vec3 col = base + uRim * (fres*0.1 + pow(fres, 7.0)*3.2 + grid*(0.004 + near*0.03) + ring*2.0);
    gl_FragColor = vec4(col, 1.0);
  }`;

type Api = { setName: (name: string, ghost: boolean) => void; etch: () => void };
type Props = {
  /** The empty stage in the page layout; the block and the giant name are framed inside it. */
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
    renderer.toneMappingExposure = 0.9;
    renderer.setClearColor(BG, 1);
    const canvas = renderer.domElement;
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:pan-y";
    el.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = BG;
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 400);
    const CAM = new THREE.Vector3(0, 1.2, 14);
    const LOOK = new THREE.Vector3(0, 0.3, 0);
    camera.position.copy(CAM);
    camera.lookAt(LOOK);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    // Planet: the Robinhood Chain horizon.
    const green = new THREE.Color("#a4c924");
    const R = 40;
    const planetMat = new THREE.ShaderMaterial({
      vertexShader: shellVertex,
      fragmentShader: surfaceFragment,
      uniforms: { uRim: { value: green }, uPulse: { value: -1 }, uOrigin: { value: new THREE.Vector3(0, R, 0) } },
    });
    const planet = new THREE.Mesh(new THREE.SphereGeometry(R, 160, 120), planetMat);
    planet.position.set(0, -R - 2.4, -6);
    scene.add(planet);
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.03, 128, 96),
      new THREE.ShaderMaterial({
        vertexShader: shellVertex,
        fragmentShader: atmosphereFragment,
        uniforms: { uColor: { value: green }, uPower: { value: 3.2 }, uIntensity: { value: 1.6 } },
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
      }),
    );
    atmo.position.copy(planet.position);
    scene.add(atmo);

    // The Rune block: amber, clear-coated, lit from inside, with a raised ₿.
    const blockGroup = new THREE.Group();
    const block = new THREE.Mesh(
      blockGeometry(),
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.34,
        metalness: 0,
        clearcoat: 0.6,
        clearcoatRoughness: 0.22,
        emissive: new THREE.Color("#ff4a00"),
        emissiveIntensity: 0.2,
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
    const painter = namePainter(narrow);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(FACE.w, FACE.h),
      new THREE.MeshStandardMaterial({ map: painter.faceTex, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    face.position.z = 0.756;
    blockGroup.add(face);
    const sweepMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.82, 0.55).multiplyScalar(4), toneMapped: false, transparent: true, depthWrite: false });
    const sweep = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 0.04), sweepMat);
    sweep.position.z = 0.8;
    sweep.visible = false;
    blockGroup.add(sweep);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    halo.scale.set(8, 8, 1);
    halo.position.z = -1.2;
    blockGroup.add(halo);
    blockGroup.rotation.set(0.08, -0.3, 0.02);
    scene.add(blockGroup);
    const big = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: painter.bigTex, transparent: true, depthWrite: false }));
    big.position.z = Z_TEXT;
    scene.add(big);

    const inner = new THREE.PointLight("#ff7a1a", 3, 10, 2);
    scene.add(inner);
    const key = new THREE.DirectionalLight("#fff1e0", 1.5);
    key.position.set(-5, 6, 7);
    scene.add(key);
    const rim = new THREE.DirectionalLight("#dfe9ff", 1.6);
    rim.position.set(-6, 8, -10);
    scene.add(rim);
    const bounce = new THREE.DirectionalLight("#b8e04a", 1.6);
    bounce.position.set(0, -6, 4);
    scene.add(bounce);
    scene.add(new THREE.AmbientLight("#202536", 0.5));

    // Stars.
    const N = narrow ? 700 : 1400;
    const pos = new Float32Array(N * 3);
    const size = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const r = 80 + Math.random() * 60;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(1 - Math.random() * 1.2);
      pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.9, -Math.abs(r * Math.sin(ph) * Math.sin(th)) - 20], i * 3);
      size[i] = Math.random() < 0.04 ? 2.6 : 0.6 + Math.random() * 1.1;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    sg.setAttribute("size", new THREE.BufferAttribute(size, 1));
    const stars = new THREE.Points(
      sg,
      new THREE.ShaderMaterial({
        uniforms: { uPx: { value: renderer.getPixelRatio() } },
        vertexShader: `attribute float size; uniform float uPx; varying float vA; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size*uPx; vA = clamp(size/2.6,0.25,1.0); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d)*vA*0.8; gl_FragColor = vec4(vec3(0.92,0.94,1.0)*a, a); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    scene.add(stars);

    // Blocks rising off the horizon: built to rise.
    const M = narrow ? 30 : 60;
    const rising = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), M);
    const tint = [new THREE.Color("#ff8a3d").multiplyScalar(1.25), new THREE.Color("#b8e03a").multiplyScalar(1.1), new THREE.Color("#e8dccb")];
    const seeds = Array.from({ length: M }, (_, i) => {
      const c = tint[i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0]!;
      rising.setColorAt(i, c);
      return { x: (Math.random() - 0.5) * 34, z: -6 - Math.random() * 12, speed: 0.03 + Math.random() * 0.06, phase: Math.random(), size: 0.06 + Math.random() * 0.1, spin: (Math.random() - 0.5) * 2 };
    });
    scene.add(rising);
    const dummy = new THREE.Object3D();

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 0.9);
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
    let pulseAt = -10;
    let etchAt = -10;
    let launched = true;
    let bump = 0;
    let boost = 0;
    let nudge = 0;
    const hits = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.intersectObject(block, false).length > 0;
    };
    const groundUnderBlock = () => {
      const o = new THREE.Vector3(blockGroup.position.x, planet.position.y + R, 0);
      planet.updateMatrixWorld();
      planetMat.uniforms.uOrigin!.value.copy(planet.worldToLocal(o).setLength(R));
    };
    // Etch: a laser pass down the face, then the block launches and the shockwave runs across the planet.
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
      } else if (e.pointerType === "mouse") canvas.style.cursor = hits(e) ? "grab" : "";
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
    const onScroll = () => {
      scroll = Math.min(1, Math.max(0, window.scrollY / Math.max(1, el.clientHeight)));
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    canvas.addEventListener("pointermove", onCanvasMove);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);

    // Composition: frame the block and the giant name inside the page's stage element.
    const base = { x: 0, y: 0, s: 1 };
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
      const a = ar && ar.height > 40 ? { x: ar.left - cr.left, y: ar.top - cr.top, w: ar.width, h: ar.height } : { x: 0, y: 64, w: W, h: H * 0.5 };
      camera.position.copy(CAM);
      camera.lookAt(LOOK);
      camera.updateMatrixWorld();
      const cx = a.x + a.w / 2;
      // Narrow stages stack the name in lines, so the block sits lower and smaller to keep the name readable.
      const wide = a.w / a.h > 1.6;
      const bh = Math.min(a.h * (wide ? 0.64 : 0.54), a.w * 0.5 * (3.1 / 2.6));
      const by = a.y + a.h * 0.94 - bh / 2;
      const c0 = toWorld(cx, by, 0, W, H);
      const c1 = toWorld(cx, by + bh / 2, 0, W, H);
      base.x = c0.x;
      base.y = c0.y;
      base.s = Math.abs(c0.y - c1.y) / 1.55;
      const tw = Math.min(a.w * 0.96, 1700);
      const ty = a.y + a.h * (wide ? 0.33 : 0.25);
      const t0 = toWorld(cx, ty, Z_TEXT, W, H);
      const t1 = toWorld(cx + tw / 2, ty, Z_TEXT, W, H);
      const ww = ((t1.x - t0.x) * 2) / 0.96;
      big.position.set(t0.x, t0.y, Z_TEXT);
      big.scale.set(ww, ww / 2, 1);
      painter.setAspect(tw / (a.h * (wide ? 0.5 : 0.4)));
      const hz = toWorld(cx, a.y + a.h * 0.985, -6, W, H);
      planet.position.y = hz.y - R;
      atmo.position.copy(planet.position);
      groundUnderBlock();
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
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      if (!drag) {
        spin += spinV;
        spinV *= 0.94;
        if (Math.abs(spinV) < 0.002) spin += (Math.round(spin / (Math.PI * 2)) * Math.PI * 2 - spin) * 0.03;
      }
      bump *= 0.92;
      boost *= 0.985;
      nudge *= 0.86;
      const pe = t - etchAt;
      sweep.visible = pe >= 0 && pe < 0.6;
      if (sweep.visible) {
        sweep.position.y = 1.45 - (pe / 0.6) * 2.9;
        sweepMat.opacity = 0.4 + Math.sin((pe / 0.6) * Math.PI) * 0.6;
      }
      if (!launched && pe >= 0.55) {
        launched = true;
        pulseAt = t;
        groundUnderBlock();
        bump = 1;
        boost = 1;
        spinV += 0.27;
      }
      const L = (pe - 0.55) / 1.4;
      const launch = L > 0 && L < 1 ? Math.sin(Math.PI * Math.pow(L, 0.6)) * 1.6 : 0;
      const lift = Math.min(1, t / 2.4);
      const ease = 1 - Math.pow(1 - lift, 3);
      blockGroup.position.x = base.x;
      blockGroup.position.y = base.y + (-(1 - ease) * 1.4 + Math.sin(t * 0.6) * 0.05 + launch) * base.s + scroll * 1.6;
      blockGroup.scale.setScalar(base.s * (1 + nudge * 0.025));
      blockGroup.rotation.y = -0.3 + pointer.x * 0.22 + Math.sin(t * 0.25) * 0.05 + spin;
      blockGroup.rotation.x = 0.08 + pointer.y * 0.08;
      inner.position.set(base.x, blockGroup.position.y - 1.9 * base.s, -0.6);
      inner.intensity = 2 + ease * 1.5 + bump * 8;
      halo.material.opacity = 0.6 + bump * 0.4;

      const p = t - pulseAt;
      planetMat.uniforms.uPulse!.value = p < 4 ? p : -1;

      const climb = 1 + boost * 4;
      for (let i = 0; i < M; i++) {
        const s = seeds[i]!;
        s.phase = (s.phase + s.speed * climb * 0.016) % 1;
        const life = s.phase;
        const k = Math.sin(Math.PI * life);
        dummy.position.set(s.x, -2.4 - Math.abs(s.x) * 0.02 + life * 9, s.z);
        dummy.rotation.set(t * s.spin, t * s.spin * 0.7, 0);
        dummy.scale.setScalar(s.size * k);
        dummy.updateMatrix();
        rising.setMatrixAt(i, dummy.matrix);
      }
      rising.instanceMatrix.needsUpdate = true;

      camera.position.set(CAM.x + pointer.x * 0.35, CAM.y - pointer.y * 0.2 + scroll * 0.6, CAM.z);
      camera.lookAt(LOOK);
      planet.rotation.y = t * 0.004;
      stars.rotation.y = t * 0.002;
      if (useBloom) composer.render();
      else renderer.render(scene, camera);

      const now = performance.now();
      const dt = now - lastT;
      lastT = now;
      if (first) {
        first = false;
        onReady?.();
      } else if (stage < 2 && t > 1.5) {
        frames++;
        acc += dt;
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
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      halo.material.map?.dispose();
      painter.bigTex.dispose();
      painter.faceTex.dispose();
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
