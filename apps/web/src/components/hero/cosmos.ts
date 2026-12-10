import * as THREE from "three";
import { GLSL_COMMON } from "../fx/shaders";

/**
 * The world behind the Rune block: a dark Bitcoin core veined with magma, a thin corona, three orbits with
 * satellites, a star field in depth and a dim nebula. Light lives only in veins, rims and points, so nothing glares.
 */

const NOISE3 = /* glsl */ `
  float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h3(i + vec3(0.0, 1.0, 0.0)), h3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
               mix(mix(h3(i + vec3(0.0, 0.0, 1.0)), h3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h3(i + vec3(0.0, 1.0, 1.0)), h3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
  }
  float fbm3(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * n3(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }
  float ridge3(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { float n = 1.0 - abs(n3(p) * 2.0 - 1.0); v += a * n * n; p = p * 2.07 + 5.3; a *= 0.5; } return v; }`;

const CORE_VERT = /* glsl */ `
  varying vec3 vObj; varying vec3 vN; varying vec3 vView;
  void main() {
    vObj = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

/** Basalt plates drifting over magma; the cracks carry the heat, the limb carries the corona. */
const CORE_FRAG = /* glsl */ `
  uniform float uTime; uniform float uBoost;
  varying vec3 vObj; varying vec3 vN; varying vec3 vView;
  ${NOISE3}
  void main() {
    vec3 p = normalize(vObj);
    float t = uTime * (0.045 + uBoost * 0.1);
    vec3 w = vec3(fbm3(p * 1.5 + t), fbm3(p * 1.5 - t + 4.1), fbm3(p * 1.5 + 8.3 + t * 0.5));
    float plates = fbm3(p * 2.4 + w * 1.3);
    float cracks = pow(ridge3(p * 2.8 + w * 1.7 + vec3(0.0, t * 0.7, 0.0)), 6.0);
    float fres = 1.0 - max(dot(vN, vView), 0.0);
    vec3 basalt = mix(vec3(0.008, 0.006, 0.005), vec3(0.04, 0.022, 0.015), smoothstep(0.3, 0.8, plates));
    vec3 magma = mix(vec3(0.7, 0.16, 0.01), vec3(1.0, 0.55, 0.18), smoothstep(0.35, 0.9, cracks));
    vec3 col = basalt + magma * cracks * (1.15 + uBoost * 2.2);
    col += vec3(0.95, 0.36, 0.05) * pow(fres, 5.0) * (0.42 + uBoost * 0.5);
    col += vec3(0.5, 0.72, 0.1) * pow(fres, 4.0) * smoothstep(0.1, -0.9, vN.y) * 0.35;
    gl_FragColor = vec4(col, 1.0);
  }`;

const HALO_VERT = /* glsl */ `
  varying float vZ;
  void main() { vZ = normalize(normalMatrix * normal).z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Back faces of a slightly larger shell: brightest at the core's edge, gone at the shell's. */
const HALO_FRAG = /* glsl */ `
  uniform float uBoost; varying float vZ;
  void main() {
    float g = pow(smoothstep(0.04, 0.5, -vZ), 3.2);
    gl_FragColor = vec4(vec3(1.0, 0.38, 0.06) * g * (0.2 + uBoost * 0.5), 1.0);
  }`;

const UV_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Far dust: ember clouds with pockets of lime, never brighter than a dim room. */
const NEBULA_FRAG = /* glsl */ `
  ${GLSL_COMMON}
  void main() {
    vec2 p = (vUv - 0.5) * vec2(5.6, 3.2);
    float t = uTime * 0.01;
    vec2 q = vec2(fbm(p + t), fbm(p + vec2(5.2, 1.3) - t));
    float f = fbm(p * 1.2 + q * 2.2);
    vec3 ember = vec3(0.16, 0.032, 0.008) * pow(f, 3.0);
    vec3 lime = vec3(0.07, 0.1, 0.012) * pow(fbm(p * 0.7 - q * 1.4 + 7.0), 3.5);
    float lane = smoothstep(0.9, 0.0, abs(p.y + p.x * 0.28 - 0.2)); // a faint galactic band
    float vign = smoothstep(2.6, 0.4, length(p * vec2(0.55, 0.9)));
    gl_FragColor = vec4((ember * (0.6 + lane) + lime) * vign, 1.0);
  }`;

const STAR_VERT = /* glsl */ `
  attribute float aSize; attribute float aSeed; attribute vec3 aColor;
  uniform float uTime; uniform float uPx;
  varying vec3 vC;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.5 + 0.5 * sin(uTime * (0.5 + aSeed * 1.7) + aSeed * 40.0);
    vC = aColor * (0.35 + 0.65 * tw);
    gl_PointSize = aSize * uPx * (34.0 / -mv.z);
  }`;

const STAR_FRAG = /* glsl */ `
  varying vec3 vC;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, r);
    gl_FragColor = vec4(vC * a * a, 1.0);
  }`;

const ORBITS = [
  { r: 1.18, tilt: 1.06, roll: 0.22, speed: 0.16, color: "#ff8a3d" },
  { r: 1.5, tilt: 1.18, roll: -0.3, speed: -0.1, color: "#b8dc3a" },
  { r: 1.9, tilt: 1.28, roll: 0.06, speed: 0.06, color: "#efe6d3" },
] as const;

const TRAIL = 0.9; // radians of fading trail behind each satellite

/** A thin arc that brightens toward the satellite's end. */
function trailGeometry(r: number, color: string, headAtEnd: boolean) {
  const g = new THREE.RingGeometry(r - 0.005, r + 0.005, 96, 1, 0, TRAIL);
  const p = g.attributes.position!;
  const base = new THREE.Color(color);
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getY(i), p.getX(i));
    const k = Math.pow(Math.min(1, Math.max(0, headAtEnd ? a / TRAIL : 1 - a / TRAIL)), 2);
    c.set([base.r * k, base.g * k, base.b * k], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}

export const CORE_Z = -9;
export const ORBIT_Z = -0.2;

export function createCosmos(narrow: boolean, pixelRatio: number) {
  const group = new THREE.Group();
  const shared = { uTime: { value: 0 }, uBoost: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uMouse: { value: new THREE.Vector2() }, uPx: { value: pixelRatio } };

  const nebula = new THREE.Mesh(new THREE.PlaneGeometry(300, 170), new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: NEBULA_FRAG, uniforms: shared, depthWrite: false }));
  nebula.position.z = -90;
  nebula.renderOrder = -2;
  group.add(nebula);

  // Stars in depth: the camera's pointer drift turns the layers into parallax.
  const N = narrow ? 700 : 1600;
  const pos = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const seed = new Float32Array(N);
  const col = new Float32Array(N * 3);
  const palette = [new THREE.Color("#f2ead9"), new THREE.Color("#ffb27a"), new THREE.Color("#c9e86a")];
  for (let i = 0; i < N; i++) {
    const z = -14 - Math.pow(Math.random(), 0.7) * 60;
    const spread = (14 - z) * 0.62;
    pos.set([(Math.random() - 0.5) * spread * 2.2, (Math.random() - 0.5) * spread * 1.3, z], i * 3);
    const big = Math.random() < 0.06;
    size[i] = big ? 2.2 + Math.random() * 1.6 : 0.6 + Math.random() * 1.1;
    seed[i] = Math.random();
    const c = palette[Math.random() < 0.72 ? 0 : Math.random() < 0.6 ? 1 : 2]!;
    const b = big ? 1.1 : 0.45 + Math.random() * 0.4;
    col.set([c.r * b, c.g * b, c.b * b], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  sg.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  sg.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  sg.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  stars.renderOrder = -1;
  group.add(stars);

  const core = new THREE.Mesh(new THREE.SphereGeometry(1, narrow ? 72 : 128, narrow ? 48 : 96), new THREE.ShaderMaterial({ vertexShader: CORE_VERT, fragmentShader: CORE_FRAG, uniforms: shared }));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.18, 64, 48), new THREE.ShaderMaterial({ vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, uniforms: shared, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const coreGroup = new THREE.Group();
  coreGroup.add(core, halo);
  coreGroup.rotation.z = 0.35;
  group.add(coreGroup);

  // Orbits around the block: hairline rings with one satellite each; they pass in front of and behind it.
  const circle = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 257 }, (_, i) => new THREE.Vector3(Math.cos((i / 256) * Math.PI * 2), Math.sin((i / 256) * Math.PI * 2), 0)));
  const orbitRoot = new THREE.Group();
  const orbits = ORBITS.map((o) => {
    const g = new THREE.Group();
    g.rotation.set(o.tilt, 0, o.roll);
    const line = new THREE.Line(circle, new THREE.LineBasicMaterial({ color: "#efe6d3", transparent: true, opacity: 0.16, depthWrite: false }));
    line.scale.setScalar(o.r);
    const sat = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(o.color).multiplyScalar(1.6) }));
    const trail = new THREE.Mesh(trailGeometry(o.r, o.color, o.speed > 0), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    g.add(line, sat, trail);
    orbitRoot.add(g);
    return { ...o, g, sat, trail, a: Math.random() * Math.PI * 2 };
  });
  group.add(orbitRoot);

  let orbitY = 0;
  let coreY = 0;
  return {
    group,
    /** World-space layout from the scene: core centre and radius at CORE_Z, orbit centre and radius at ORBIT_Z. */
    layout(c: { x: number; y: number; r: number }, o: { x: number; y: number; r: number }) {
      coreGroup.position.set(c.x, c.y, CORE_Z);
      coreY = c.y;
      coreGroup.scale.setScalar(c.r);
      orbitRoot.position.set(o.x, o.y, ORBIT_Z);
      orbitRoot.scale.setScalar(o.r);
      orbitY = o.y;
    },
    update(t: number, dt: number, boost: number, px: number, py: number, lift: number) {
      shared.uTime.value += dt * (1 + boost * 3);
      shared.uBoost.value = Math.min(1, boost);
      coreGroup.rotation.y += dt * (0.035 + boost * 0.25);
      orbitRoot.position.y = orbitY + lift;
      coreGroup.position.y = coreY + lift * 0.5;
      orbitRoot.rotation.set(py * 0.08, px * 0.14, 0);
      for (const o of orbits) {
        o.a += dt * o.speed * (1 + boost * 4);
        o.sat.position.set(Math.cos(o.a) * o.r, Math.sin(o.a) * o.r, 0);
        o.sat.scale.setScalar(0.022 + Math.sin(t * 2 + o.r) * 0.003);
        o.trail.rotation.z = o.speed > 0 ? o.a - TRAIL : o.a;
      }
      stars.rotation.z = t * 0.004;
    },
  };
}
