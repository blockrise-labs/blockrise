"use client";
import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { PETALS } from "../ui/mark";
import { createStars } from "./cosmos";
import { FUTHARK } from "./futhark";

/** One key light for the whole hero, from the upper left. */
const SUN = new THREE.Vector3(-0.62, 0.42, 0.66).normalize();
const TAU = Math.PI * 2;
const LOGO_K = 1.95 / 96; // Mark artboard → sigil units: the logo is 1.95 wide and every ring is sized around it
const FIT_R = 2.2; // the glyph ring's outer edge; this is what gets fitted to the page's stage element
const NOTES = ["RUNESTONE · OP_RETURN OP_13", "COMMIT · 6 BITCOIN BLOCKS", "REVEAL · PREMINE → CUSTODY", "MINT CAP · SUPPLY ≤ RESERVE", "BITCOIN L1 → ROBINHOOD CHAIN", "NAME · A–Z · 26 MAX"];

const cssVar = (v: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fallback;

/** The Mark's four petals, extruded and bevelled; centred on the logo's middle. */
function petalGeometries() {
  return PETALS.map(({ d }) => {
    const shapes = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><path d="${d}"/></svg>`).paths.flatMap((p) => p.toShapes());
    const g = new THREE.ExtrudeGeometry(shapes, { depth: 9, bevelEnabled: true, bevelThickness: 2.2, bevelSize: 1, bevelSegments: 5, curveSegments: 28 });
    g.translate(-48, -48, -4.5);
    g.scale(LOGO_K, -LOGO_K, -LOGO_K); // SVG y points down; flipping z too keeps the winding front-facing
    return g;
  });
}

/** What the petals' clear coat reflects: black sky, the sun, a warm glow, a green one, and a faint sheen in front so the faces read as gloss. */
function spaceEnvironment(pmrem: THREE.PMREMGenerator) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x030303);
  const orb = (r: number, color: THREE.Color, at: THREE.Vector3) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color }));
    m.position.copy(at);
    s.add(m);
  };
  orb(2.2, new THREE.Color(1, 0.92, 0.8).multiplyScalar(24), SUN.clone().multiplyScalar(30));
  orb(13, new THREE.Color(0.9, 0.5, 0.24).multiplyScalar(0.55), SUN.clone().multiplyScalar(32)); // sun haze: a soft sheen across the clear coat
  orb(16, new THREE.Color(0.42, 0.14, 0.035), new THREE.Vector3(22, -6, -26));
  orb(3, new THREE.Color(0.3, 0.42, 0.09), new THREE.Vector3(18, 16, -30));
  orb(9, new THREE.Color(1, 0.86, 0.7).multiplyScalar(0.3), new THREE.Vector3(-0.35, 0.55, 1).normalize().multiplyScalar(30));
  const tex = pmrem.fromScene(s, 0.03).texture;
  s.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    (m.material as THREE.Material | undefined)?.dispose();
  });
  return tex;
}

const UV_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Etch shockwave: one ring that leaves the sigil and fades. */
const WAVE_FRAG = /* glsl */ `
  uniform float uT; varying vec2 vUv;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float w = 0.018 + uT * 0.03;
    float a = exp(-pow((r - 0.96) / w, 2.0)) * (1.0 - uT);
    gl_FragColor = vec4(vec3(1.0, 0.5, 0.16) * a * 0.85, a);
  }`;

/** The light inside the mark: a hot core showing through the centre, seams along the gaps, a halo past the edges. */
const CORE_FRAG = /* glsl */ `
  uniform float uHeat; varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 3.2;
    float r = length(p);
    float core = exp(-r * r * 7.0);
    float seam = (exp(-pow(p.x / 0.035, 2.0)) + exp(-pow(p.y / 0.035, 2.0))) * exp(-r * 1.4);
    float halo = exp(-r * r * 1.6) * 0.22;
    vec3 col = vec3(1.0, 0.42, 0.08) * (halo + seam * 1.2) + vec3(1.0, 0.8, 0.55) * core * 1.6;
    col *= uHeat;
    gl_FragColor = vec4(col, min(1.0, max(col.r, max(col.g, col.b))));
  }`;

/**
 * A ring painted on a canvas. The shader runs a scan light around it, heats the slot under the pointer and flares on etch.
 * On the seal (uGhost < 1) the lower half holds the Rune name: a ghost until etched, then burned in left to right.
 */
const RUNE_FRAG = /* glsl */ `
  uniform sampler2D uMap; uniform float uTime, uSpeed, uIn, uFlare, uHot, uGhost, uReveal; uniform vec2 uHover;
  varying vec2 vUv;
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.003) discard;
    vec2 p = vUv - 0.5;
    float a = atan(p.y, p.x);
    float hot = uHot * step(mod(a - uHover.x, 6.2831853), uHover.y);
    float scan = pow(max(cos(a - uTime * uSpeed), 0.0), 40.0);
    float lower = step(p.y, 0.0) * step(uGhost, 0.99);
    float t = (a + 3.1415927) / 3.1415927;
    float lit = mix(1.0, uReveal > t ? 1.3 : uGhost, lower);
    float edge = lower * exp(-pow((t - uReveal) / 0.03, 2.0));
    float k = (0.9 + scan * 1.2 + hot * 2.4 + uFlare * 1.5) * lit + edge * 4.0;
    vec3 col = mix(tex.rgb, vec3(1.0, 0.9, 0.7), clamp(hot * 0.55 + uFlare * 0.35 + edge, 0.0, 1.0));
    gl_FragColor = vec4(col * k * uIn, tex.a);
  }`;

/** Floating runes: point sprites cut from a 6×4 atlas of the Futhark. */
const EMBER_VERT = /* glsl */ `
  attribute float aGlyph; attribute float aAlpha; attribute float aSize; attribute vec3 aColor;
  uniform float uPx; uniform float uScale;
  varying float vGlyph; varying float vAlpha; varying vec3 vC;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPx * uScale * (30.0 / -mv.z);
    vGlyph = aGlyph; vAlpha = aAlpha; vC = aColor;
  }`;

const EMBER_FRAG = /* glsl */ `
  uniform sampler2D uAtlas; varying float vGlyph; varying float vAlpha; varying vec3 vC;
  void main() {
    float g = floor(vGlyph + 0.5);
    vec2 cell = vec2(mod(g, 6.0), floor(g / 6.0));
    vec2 uv = vec2((cell.x + gl_PointCoord.x) / 6.0, 1.0 - (cell.y + gl_PointCoord.y) / 4.0);
    gl_FragColor = vec4(vC, texture2D(uAtlas, uv).a * vAlpha);
  }`;

type Seg = { from: number; span: number; label: string };

function runeRing(r0: number, r1: number, px: number, time: { value: number }, ghost = 1) {
  const size = 2 * (r1 + 0.08);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  const u = {
    uMap: { value: tex },
    uTime: time,
    uSpeed: { value: 0.5 },
    uIn: { value: 0 },
    uFlare: { value: 0 },
    uHot: { value: 0 },
    uHover: { value: new THREE.Vector2() },
    uGhost: { value: ghost },
    uReveal: { value: -1 },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: RUNE_FRAG, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  /** Segments are angles in the mesh's own UV frame (counter-clockwise), so they match the shader and raycast UVs. */
  return { mesh, u, tex, r0, r1, size, segs: [] as Seg[], g: canvas.getContext("2d")!, k: px / size, c: px / 2, px };
}
type Ring = ReturnType<typeof runeRing>;

const circle = (g: CanvasRenderingContext2D, c: number, r: number) => {
  g.beginPath();
  g.arc(c, c, r, 0, TAU);
  g.stroke();
};
const diamond = (g: CanvasRenderingContext2D, x: number, y: number, s: number) => {
  g.beginPath();
  g.moveTo(x, y - s);
  g.lineTo(x + s, y);
  g.lineTo(x, y + s);
  g.lineTo(x - s, y);
  g.fill();
};
const strokeGlyph = (g: CanvasRenderingContext2D, strokes: number[][], h: number) => {
  g.beginPath();
  for (const s of strokes) {
    g.moveTo(s[0]! * h, s[1]! * h);
    for (let i = 2; i < s.length; i += 2) g.lineTo(s[i]! * h, s[i + 1]! * h);
  }
  g.stroke();
};
const arcWidth = (g: CanvasRenderingContext2D, text: string, track: number) => [...text].reduce((w, ch) => w + g.measureText(ch).width + track, 0);

/** Sets text along a circle (canvas angles): dir 1 runs clockwise with letters standing outward, -1 counter-clockwise standing inward. Returns the end angle. */
function arcText(g: CanvasRenderingContext2D, text: string, c: number, r: number, from: number, dir: 1 | -1, track: number) {
  let a = from;
  for (const ch of text) {
    const half = (g.measureText(ch).width + track) / 2 / r;
    a += dir * half;
    g.save();
    g.translate(c + Math.cos(a) * r, c + Math.sin(a) * r);
    g.rotate(a + (dir * Math.PI) / 2);
    g.fillText(ch, 0, 0);
    g.restore();
    a += dir * half;
  }
  return a;
}

function begin(R: Ring) {
  const g = R.g;
  g.clearRect(0, 0, R.px, R.px);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineCap = g.lineJoin = "round";
  return g;
}

/** Inner ring: the whole Elder Futhark, one rune per 15°, standing outward. */
function paintGlyphs(R: Ring) {
  const { k, c } = R;
  const g = begin(R);
  g.strokeStyle = "rgba(244,104,6,0.6)";
  g.lineWidth = 0.012 * k;
  circle(g, c, 1.8 * k);
  circle(g, c, 2.17 * k);
  g.beginPath();
  for (let i = 0; i < 144; i++) {
    const a = (i / 144) * TAU;
    const out = (i % 6 ? 1.845 : 1.87) * k;
    g.moveTo(c + Math.cos(a) * 1.815 * k, c + Math.sin(a) * 1.815 * k);
    g.lineTo(c + Math.cos(a) * out, c + Math.sin(a) * out);
  }
  g.strokeStyle = "rgba(242,234,217,0.3)";
  g.lineWidth = 0.008 * k;
  g.stroke();
  const step = TAU / FUTHARK.length;
  R.segs = FUTHARK.map((f, i) => {
    const th = i * step - Math.PI / 2;
    g.save();
    g.translate(c + Math.cos(th) * 2.0 * k, c + Math.sin(th) * 2.0 * k);
    g.rotate(th + Math.PI / 2);
    g.strokeStyle = "rgba(255,186,124,0.95)";
    g.lineWidth = 0.026 * k;
    strokeGlyph(g, f.strokes, 0.24 * k);
    g.restore();
    const m = th + step / 2;
    g.fillStyle = "rgba(164,201,36,0.85)";
    diamond(g, c + Math.cos(m) * 2.0 * k, c + Math.sin(m) * 2.0 * k, 0.018 * k);
    return { from: -(th + step / 2), span: step, label: `${f.name.toUpperCase()} · ${f.sense}` };
  });
}

/** Middle ring: Rune names, justified so the ring closes evenly. */
function paintNames(R: Ring, names: string[], font: string) {
  const { k, c } = R;
  const g = begin(R);
  const r = 2.63 * k;
  g.strokeStyle = "rgba(242,234,217,0.2)";
  g.lineWidth = 0.008 * k;
  circle(g, c, 2.5 * k);
  g.setLineDash([0.03 * k, 0.05 * k]);
  circle(g, c, 2.76 * k);
  g.setLineDash([]);
  g.font = `500 ${0.1 * k}px ${font}`;
  const track = 0.018 * k;
  const sep = 0.26 * k;
  const circ = TAU * r;
  const list: string[] = [];
  let used = 0;
  for (let i = 0; i < 200; i++) {
    const text = names[i % names.length]!;
    const w = arcWidth(g, text, track) + sep;
    if (used + w > circ) break;
    list.push(text);
    used += w;
  }
  const gap = (sep + (circ - used) / Math.max(1, list.length)) / r;
  let a = -Math.PI / 2;
  R.segs = list.map((text) => {
    const from = a;
    g.fillStyle = "rgba(242,234,217,0.82)";
    a = arcText(g, text, c, r, a, 1, track);
    const seg = { from: -a, span: a - from, label: text };
    g.fillStyle = "rgba(164,201,36,0.9)";
    diamond(g, c + Math.cos(a + gap / 2) * r, c + Math.sin(a + gap / 2) * r, 0.022 * k);
    a += gap;
    return seg;
  });
}

/** Outer ring: a 2° scale with the protocol's facts set into it. */
function paintHud(R: Ring, font: string) {
  const { k, c } = R;
  const g = begin(R);
  g.strokeStyle = "rgba(242,234,217,0.16)";
  g.lineWidth = 0.01 * k;
  circle(g, c, 3.24 * k);
  g.beginPath();
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * TAU;
    const out = (i % 5 ? 3.31 : 3.37) * k;
    g.moveTo(c + Math.cos(a) * 3.27 * k, c + Math.sin(a) * 3.27 * k);
    g.lineTo(c + Math.cos(a) * out, c + Math.sin(a) * out);
  }
  g.strokeStyle = "rgba(242,234,217,0.34)";
  g.stroke();
  g.fillStyle = "rgba(164,201,36,0.9)";
  for (let i = 0; i < 12; i++) diamond(g, c + Math.cos((i / 12) * TAU) * 3.24 * k, c + Math.sin((i / 12) * TAU) * 3.24 * k, 0.025 * k);
  g.font = `500 ${0.075 * k}px ${font}`;
  g.fillStyle = "rgba(255,178,122,0.88)";
  const track = 0.02 * k;
  const r = 3.48 * k;
  R.segs = NOTES.map((note, i) => {
    const mid = (i / NOTES.length) * TAU - Math.PI / 2 + TAU / 12;
    const span = arcWidth(g, note, track) / r;
    const end = arcText(g, note, c, r, mid - span / 2, 1, track);
    return { from: -end, span, label: note };
  });
}

/** The seal around the logo: BLOCKRISE across the top, the Rune name across the bottom. */
function paintSeal(R: Ring, name: string, font: string) {
  const { k, c } = R;
  const g = begin(R);
  const r = 1.5 * k;
  g.strokeStyle = "rgba(244,104,6,0.3)";
  g.lineWidth = 0.008 * k;
  circle(g, c, 1.33 * k);
  g.fillStyle = "rgba(164,201,36,0.9)";
  diamond(g, c - r, c, 0.022 * k);
  diamond(g, c + r, c, 0.022 * k);
  g.font = `700 ${0.13 * k}px ${font}`;
  g.fillStyle = "rgba(242,234,217,0.92)";
  const wt = 0.07 * k;
  const ww = arcWidth(g, "BLOCKRISE", wt) / r;
  arcText(g, "BLOCKRISE", c, r, -Math.PI / 2 - ww / 2, 1, wt);
  if (!name) return;
  g.font = `700 100px ${font}`;
  const em = arcWidth(g, name, 0) / 100 + 0.08 * [...name].length; // width per px of font size, tracking included
  const fs = Math.min(0.17 * k, (Math.PI * 0.82 * r) / em);
  g.font = `700 ${fs}px ${font}`;
  g.fillStyle = "rgba(255,214,170,1)";
  const nw = arcWidth(g, name, fs * 0.08) / r;
  arcText(g, name, c, r, Math.PI / 2 + nw / 2, -1, fs * 0.08);
}

function glyphAtlas() {
  const cell = 64;
  const c = document.createElement("canvas");
  c.width = cell * 6;
  c.height = cell * 4;
  const g = c.getContext("2d")!;
  g.strokeStyle = "#fff";
  g.lineWidth = 5;
  g.lineCap = g.lineJoin = "round";
  FUTHARK.forEach((f, i) => {
    g.save();
    g.translate((i % 6) * cell + cell / 2, Math.floor(i / 6) * cell + cell / 2);
    strokeGlyph(g, f.strokes, cell * 0.66);
    g.restore();
  });
  return new THREE.CanvasTexture(c);
}

type Api = { setName: (name: string) => void; etch: () => void };
type Props = {
  /** The stage element in the page layout; the sigil is framed inside it. */
  anchor: RefObject<HTMLElement | null>;
  name: string;
  /** Rune names for the middle ring; read once when the scene starts. */
  runes: string[];
  etchKey: number;
  onTap?: () => void;
  onReady?: () => void;
  onFallback?: () => void;
};
type Hit = { ring: Ring | null; seg?: Seg };

export default function HeroScene({ anchor, name, runes, etchKey, onTap, onReady, onFallback }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const tap = useRef(onTap);
  const named = useRef({ name });
  const ringNames = useRef(runes);
  useEffect(() => {
    tap.current = onTap;
  }, [onTap]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const narrow = el.clientWidth < 768;
    const renderer = new THREE.WebGLRenderer({ antialias: !narrow, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.setClearColor(0x000000, 0); // transparent: the site sky shows through
    const canvas = renderer.domElement;
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:pan-y";
    el.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 400);
    const CAM = new THREE.Vector3(0, 0.6, 14);
    const LOOK = new THREE.Vector3(0, 0, 0);
    camera.position.copy(CAM);
    camera.lookAt(LOOK);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = spaceEnvironment(pmrem);
    scene.environment = envTex;

    const stars = createStars(narrow, renderer.getPixelRatio());
    scene.add(stars.points);

    const waveU = { uT: { value: 1 } };
    const wave = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: WAVE_FRAG, uniforms: waveU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    wave.position.z = -0.4;
    wave.visible = false;
    scene.add(wave);

    // The sigil: the Blockrise mark in 3D, a seal carrying the Rune name, and rune rings like an astrolabe.
    const sigil = new THREE.Group();
    scene.add(sigil);
    const logo = new THREE.Group();
    sigil.add(logo);
    const coreU = { uHeat: { value: 0 } };
    logo.add(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: CORE_FRAG, uniforms: coreU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true })));
    const DIRS = [new THREE.Vector2(-1, 1), new THREE.Vector2(1, 1), new THREE.Vector2(-1, -1), new THREE.Vector2(1, -1)].map((v) => v.normalize());
    const petals = petalGeometries().map((geo, i) => {
      const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: PETALS[i]!.fill, emissive: PETALS[i]!.fill, emissiveIntensity: 0.22, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.3 }));
      logo.add(m);
      return m;
    });

    const time = { value: 0 };
    const seal = runeRing(1.3, 1.7, narrow ? 512 : 1024, time, 0.5);
    const glyphs = runeRing(1.78, FIT_R, narrow ? 768 : 1536, time);
    const names = runeRing(2.46, 2.8, narrow ? 1024 : 1536, time);
    const hud = narrow ? null : runeRing(3.2, 3.62, 1536, time); // phones keep two rings
    const rings = [seal, glyphs, names, ...(hud ? [hud] : [])];
    // The outer rings tilt about the "/" diagonal, so they sweep from lower left to upper right, clear of the headline and the form.
    [seal, glyphs].forEach((R) => sigil.add(R.mesh));
    [names, ...(hud ? [hud] : [])].forEach((R, i) => {
      const p = new THREE.Group();
      p.rotation.z = Math.PI / 4 + (i ? 0.14 : -0.08);
      p.add(R.mesh);
      sigil.add(p);
    });
    seal.u.uSpeed.value = 0.45;
    glyphs.u.uSpeed.value = 0.7;
    names.u.uSpeed.value = -0.35;
    if (hud) hud.u.uSpeed.value = 0.25;
    const targets = [...petals, ...rings.map((R) => R.mesh)];

    const display = cssVar("--font-display-face", "monospace");
    const mono = cssVar("--font-geist-mono", "monospace");
    const repaint = () => {
      paintSeal(seal, named.current.name, display);
      seal.tex.needsUpdate = true;
    };
    const paintAll = () => {
      paintGlyphs(glyphs);
      paintNames(names, ringNames.current, mono);
      if (hud) paintHud(hud, mono);
      paintSeal(seal, named.current.name, display);
      rings.forEach((R) => (R.tex.needsUpdate = true));
    };
    let alive = true;
    paintAll();
    Promise.all([document.fonts.load(`700 100px ${display}`), document.fonts.load(`500 40px ${mono}`)])
      .then(() => alive && paintAll())
      .catch(() => {});

    // Runes rising off the rings, lit in brand colours.
    const atlas = glyphAtlas();
    const E = narrow ? 22 : 44;
    const ePos = new Float32Array(E * 3);
    const eAlpha = new Float32Array(E);
    const eGlyph = new Float32Array(E);
    const eSize = new Float32Array(E);
    const eCol = new Float32Array(E * 3);
    const tint = [new THREE.Color(1, 0.62, 0.3), new THREE.Color(0.95, 0.9, 0.8), new THREE.Color(0.68, 0.85, 0.2)];
    const embers = Array.from({ length: E }, (_, i) => {
      eGlyph[i] = Math.floor(Math.random() * FUTHARK.length);
      eSize[i] = 3.2 + Math.random() * 3;
      const c = tint[i % 9 === 0 ? 2 : i % 3 === 0 ? 1 : 0]!;
      eCol.set([c.r, c.g, c.b], i * 3);
      return { a: Math.random() * TAU, r: 1.9 + Math.random() * 1.3, speed: 0.035 + Math.random() * 0.04, phase: Math.random(), drift: (Math.random() - 0.5) * 0.6 };
    });
    const eg = new THREE.BufferGeometry();
    eg.setAttribute("position", new THREE.BufferAttribute(ePos, 3));
    eg.setAttribute("aAlpha", new THREE.BufferAttribute(eAlpha, 1));
    eg.setAttribute("aGlyph", new THREE.BufferAttribute(eGlyph, 1));
    eg.setAttribute("aSize", new THREE.BufferAttribute(eSize, 1));
    eg.setAttribute("aColor", new THREE.BufferAttribute(eCol, 3));
    const emberU = { uAtlas: { value: atlas }, uPx: { value: renderer.getPixelRatio() }, uScale: { value: 1 } };
    const emberPts = new THREE.Points(eg, new THREE.ShaderMaterial({ vertexShader: EMBER_VERT, fragmentShader: EMBER_FRAG, uniforms: emberU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    emberPts.frustumCulled = false; // positions move every frame
    sigil.add(emberPts);

    // Lights come from the sun and two rims; the point light only flashes on etch.
    const flash = new THREE.PointLight("#ff7a1a", 0, 14, 2);
    scene.add(flash);
    const sun = new THREE.DirectionalLight("#fff0dc", 2.3);
    sun.position.copy(SUN).multiplyScalar(10);
    scene.add(sun);
    const rimWarm = new THREE.DirectionalLight("#ff5414", 1.1);
    rimWarm.position.set(7, -2, -8);
    scene.add(rimWarm);
    const rimGreen = new THREE.DirectionalLight("#b8e04a", 0.55);
    rimGreen.position.set(-6, 7, -6);
    scene.add(rimGreen);
    scene.add(new THREE.AmbientLight("#1c1410", 0.4));

    // A caption that follows the pointer over a rune (or shows for a moment after a tap on touch screens).
    const tip = document.createElement("div");
    tip.className = "label pointer-events-none absolute top-0 left-0 z-10 rounded-sm border border-line-2 bg-bg/85 px-2 py-1 text-[11px] whitespace-nowrap text-fg opacity-0 transition-opacity duration-150";
    el.appendChild(tip);
    let tipUntil = 0;

    // Input: tilt with the pointer, drag to spin the rings, hover a rune to light it, tap the mark to etch.
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let scroll = 0;
    let spin = 0;
    let spinV = 0;
    let drag: { x: number; moved: number; hit: Hit } | null = null;
    let hot: Ring | null = null;
    let etchAt = -10;
    let waveAt = -10;
    let launched = true;
    let reveal = -1;
    let bump = 0;
    let boost = 0;
    let nudge = 0;
    let hover = 0;
    let hoverT = 0;
    const pick = (e: PointerEvent): Hit | null => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      for (const h of ray.intersectObjects(targets, false)) {
        const R = rings.find((x) => x.mesh === h.object);
        if (!R || !h.uv) return { ring: null }; // a petal
        const x = h.uv.x - 0.5;
        const y = h.uv.y - 0.5;
        const d = Math.hypot(x, y) * R.size;
        if (d < R.r0 || d > R.r1) continue; // the clear part of the ring's square
        if (R === seal) return { ring: null };
        const a = Math.atan2(y, x);
        return { ring: R, seg: R.segs.find((s) => (((a - s.from) % TAU) + TAU) % TAU < s.span) };
      }
      return null;
    };
    const showTip = (hit: Hit | null, e: PointerEvent) => {
      if (!hit?.ring || !hit.seg) {
        hot = null;
        tip.style.opacity = "0";
        return;
      }
      hot = hit.ring;
      hit.ring.u.uHover.value.set(hit.seg.from, hit.seg.span);
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      tip.textContent = hit.seg.label;
      tip.style.transform = x > r.width * 0.7 ? `translate(calc(${x - 14}px - 100%), ${y + 16}px)` : `translate(${x + 16}px, ${y + 16}px)`;
      tip.style.opacity = "1";
    };
    const etch = () => {
      etchAt = timer.getElapsed();
      launched = false;
      reveal = 0;
    };
    const setName = (name: string) => {
      if (name !== named.current.name) {
        nudge = 1;
        reveal = -1;
      }
      named.current = { name };
      repaint();
    };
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
        return;
      }
      if (e.pointerType !== "mouse") return;
      const hit = pick(e);
      hoverT = hit ? 1 : 0;
      canvas.style.cursor = hit ? (hit.ring ? "grab" : "pointer") : "";
      showTip(hit, e);
    };
    const onDown = (e: PointerEvent) => {
      const hit = pick(e);
      if (!hit) return;
      drag = { x: e.clientX, moved: 0, hit };
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
    };
    const onUp = (e: PointerEvent) => {
      if (!drag) return;
      if (drag.moved < 6) {
        if (!drag.hit.ring) tap.current?.();
        else if (e.pointerType !== "mouse") {
          showTip(drag.hit, e);
          tipUntil = performance.now() + 2400;
        }
      }
      drag = null;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      canvas.style.cursor = "";
    };
    const onLeave = (e: PointerEvent) => {
      hoverT = 0;
      if (e.pointerType === "mouse") showTip(null, e);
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
    canvas.addEventListener("pointerleave", onLeave);

    // Composition: centre the sigil inside the page's stage element, the glyph ring touching its shorter side.
    const base = { x: 0, y: 0, s: 1 };
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const toWorld = (px: number, py: number, W: number, H: number) => {
      ndc.set((px / W) * 2 - 1, -(py / H) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.ray.intersectPlane(plane, new THREE.Vector3()) ?? new THREE.Vector3();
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
      const c0 = toWorld(cx, cy, W, H);
      const c1 = toWorld(cx, cy + Math.min(a.w, a.h) / 2, W, H);
      base.x = c0.x;
      base.y = c0.y;
      base.s = Math.abs(c0.y - c1.y) / FIT_R;
      emberU.uScale.value = base.s;
    };
    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h, false);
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

    // Frame-time guard: drop to 1x pixels, then fall back to the static drawing if the device can't keep up.
    let stage = 0;
    let frames = 0;
    let acc = 0;
    let lastT = performance.now();

    const timer = new THREE.Timer();
    const intro = (t: number, delay: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, (t - delay) / 1.4)), 3);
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
        if (Math.abs(spinV) < 0.002) spin += (Math.round(spin / TAU) * TAU - spin) * 0.03;
      }
      if (tipUntil && performance.now() > tipUntil) {
        tipUntil = 0;
        hot = null;
        tip.style.opacity = "0";
      }
      bump *= 0.92;
      boost *= 0.982;
      nudge *= 0.86;

      // Etch: the name burns into the seal, then the petals split open around the core and lock back.
      const pe = t - etchAt;
      if (reveal >= 0 && reveal < 2) reveal = pe >= 0.6 ? 2 : Math.max(0, pe / 0.6);
      seal.u.uReveal.value = reveal;
      if (!launched && pe >= 0.55) {
        launched = true;
        waveAt = t;
        bump = 1;
        boost = 1;
        spinV += 0.27;
      }
      const L = (pe - 0.55) / 1.4;
      const split = L > 0 && L < 1 ? Math.sin(Math.PI * Math.pow(L, 0.6)) : 0;

      const ease = intro(t, 0);
      sigil.position.set(base.x, base.y + (-(1 - ease) * 0.6 + Math.sin(t * 0.6) * 0.05 + split * 0.12) * base.s + scroll * 1.4, 0);
      sigil.scale.setScalar(base.s);
      sigil.rotation.set(pointer.y * 0.1, pointer.x * 0.16, 0);
      logo.rotation.set(0.05 + Math.sin(t * 0.23) * 0.05, -0.18 + Math.sin(t * 0.3) * 0.14 + spin, 0);
      logo.scale.setScalar(1 + nudge * 0.03 + hover * 0.025);
      petals.forEach((p, i) => p.position.set(DIRS[i]!.x * split * 0.22, DIRS[i]!.y * split * 0.22, split * 0.25));
      coreU.uHeat.value = 0.75 + Math.sin(t * 1.4) * 0.12 + hover * 0.25 + split * 1.6 + bump * 0.8;
      flash.position.set(sigil.position.x, sigil.position.y, 2.2 * base.s);
      flash.intensity = bump * 6;

      // Rings assemble one after another, counter-rotate, and open toward the viewer as the page scrolls.
      const inS = intro(t, 0.2);
      const inA = intro(t, 0.4);
      const inB = intro(t, 0.6);
      seal.u.uIn.value = inS;
      glyphs.u.uIn.value = inA;
      names.u.uIn.value = inB;
      glyphs.mesh.rotation.set(0, 0, t * 0.05 + spin);
      glyphs.mesh.scale.setScalar(0.8 + 0.2 * inA);
      names.mesh.rotation.set(1.02 - scroll * 0.5, 0, -t * 0.03 - spin * 0.6);
      names.mesh.scale.setScalar((0.78 + 0.22 * inB) * (1 + scroll * 0.1));
      if (hud) {
        const inC = intro(t, 0.8);
        hud.u.uIn.value = inC;
        hud.mesh.rotation.set(1.2 - scroll * 0.55, 0, t * 0.018 + spin * 0.35);
        hud.mesh.scale.setScalar((0.75 + 0.25 * inC) * (1 + scroll * 0.16));
      }
      for (const R of rings) {
        R.u.uFlare.value = bump;
        R.u.uHot.value += ((hot === R ? 1 : 0) - R.u.uHot.value) * 0.18;
      }
      time.value += dt * (1 + boost * 2);

      const climb = 1 + boost * 5;
      embers.forEach((s, i) => {
        s.phase = (s.phase + s.speed * climb * dt) % 1;
        const l = s.phase;
        const a = s.a + l * s.drift + t * 0.02;
        ePos.set([Math.cos(a) * s.r * (1 + l * 0.3), Math.sin(a) * s.r * 0.42 - 0.4 + l * 2.6, Math.sin(a) * s.r * 0.5], i * 3);
        eAlpha[i] = Math.pow(Math.sin(Math.PI * l), 1.4) * 0.85 * inB;
      });
      eg.attributes.position!.needsUpdate = true;
      eg.attributes.aAlpha!.needsUpdate = true;

      stars.update(t, dt, Math.min(1, boost * 0.9 + hover * 0.35));

      const w = t - waveAt;
      wave.visible = w >= 0 && w < 1.6;
      if (wave.visible) {
        const k = w / 1.6;
        wave.position.set(sigil.position.x, sigil.position.y, -0.4);
        wave.scale.setScalar(base.s * (2 + Math.pow(k, 0.6) * 9));
        waveU.uT.value = k;
      }

      camera.position.set(CAM.x + pointer.x * 0.35, CAM.y - pointer.y * 0.2 + scroll * 0.5, CAM.z);
      camera.lookAt(LOOK);
      renderer.render(scene, camera);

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
      rings.forEach((R) => R.tex.dispose());
      atlas.dispose();
      envTex.dispose();
      pmrem.dispose();
      timer.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // free the GPU context now, not whenever GC gets to it
      canvas.remove();
      tip.remove();
    };
  }, [anchor, onReady, onFallback]);

  useEffect(() => {
    if (api.current) api.current.setName(name);
    else named.current = { name };
  }, [name]);
  useEffect(() => {
    if (etchKey) api.current?.etch();
  }, [etchKey]);

  return <div ref={host} className="absolute inset-0" />;
}
