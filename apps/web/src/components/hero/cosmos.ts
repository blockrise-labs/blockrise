import * as THREE from "three";

/**
 * The hero's world: a giant ringed planet (Bitcoin) lit from the upper left, magma rifts glowing on its night side,
 * an amber atmosphere, rings shadowed by the planet, a small lime moon (Robinhood Chain) and stars in depth.
 * Shaders write display values straight to a transparent canvas, so the site's sky shows through everywhere else.
 */

const NOISE3 = /* glsl */ `
  float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h3(i + vec3(0.0, 1.0, 0.0)), h3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
               mix(mix(h3(i + vec3(0.0, 0.0, 1.0)), h3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h3(i + vec3(0.0, 1.0, 1.0)), h3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
  }
  float fbm3(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * n3(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }
  float ridge3(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { float n = 1.0 - abs(n3(p) * 2.0 - 1.0); v += a * n * n; p = p * 2.07 + 5.3; a *= 0.5; } return v; }`;

const SPHERE_VERT = /* glsl */ `
  varying vec3 vObj; varying vec3 vN; varying vec3 vView;
  void main() {
    vObj = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

/** Rust deserts and basalt seas by day; magma rifts by night; amber scattering on the limb. */
const PLANET_FRAG = /* glsl */ `
  uniform float uTime; uniform float uBoost; uniform vec3 uSun;
  varying vec3 vObj; varying vec3 vN; varying vec3 vView;
  ${NOISE3}
  void main() {
    vec3 p = normalize(vObj);
    float w = fbm3(p * 1.8 + 2.0);
    float h = (fbm3(p * 3.0 + w * 1.7) - 0.5) * 1.7 + 0.5;
    float fine = fbm3(p * 15.0 + w * 3.0);
    float bands = sin(p.y * 16.0 + w * 6.0) * 0.5 + 0.5;
    vec3 basalt = vec3(0.085, 0.058, 0.045);
    vec3 rust = vec3(0.42, 0.19, 0.08);
    vec3 dune = vec3(0.7, 0.44, 0.24);
    vec3 alb = mix(basalt, rust, smoothstep(0.38, 0.62, h));
    alb = mix(alb, dune, smoothstep(0.55, 0.8, h + fine * 0.12) * (0.5 + bands * 0.5));
    alb *= 0.76 + fine * 0.48;
    float ndl = dot(vN, uSun);
    vec3 col = alb * smoothstep(-0.06, 1.0, ndl) * 1.2;
    float rifts = pow(ridge3(p * 4.2 + w * 2.2 + vec3(uTime * 0.004, 0.0, 0.0)), 8.0);
    float night = smoothstep(0.1, -0.28, ndl);
    col += vec3(1.0, 0.34, 0.04) * rifts * night * (0.9 + uBoost * 1.6);
    float fres = 1.0 - max(dot(vN, vView), 0.0);
    col += vec3(1.0, 0.52, 0.2) * pow(fres, 3.0) * smoothstep(-0.35, 0.55, ndl) * 0.65;
    col += vec3(0.55, 0.2, 0.05) * exp(-pow(ndl / 0.14, 2.0)) * 0.05;
    gl_FragColor = vec4(col, 1.0);
  }`;

const SHELL_VERT = /* glsl */ `
  varying vec3 vNw; varying float vZ;
  void main() {
    vNw = normalize(mat3(modelMatrix) * normal);
    vZ = normalize(normalMatrix * normal).z;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/** Back faces of a thin shell: the atmosphere outside the limb, bright toward the sun, faint on the night side. */
const ATMO_FRAG = /* glsl */ `
  uniform vec3 uSun; uniform float uBoost; uniform vec3 uTint; uniform float uEdge;
  varying vec3 vNw; varying float vZ;
  void main() {
    float g = pow(smoothstep(0.0, uEdge, -vZ), 2.0);
    float s = smoothstep(-0.25, 0.7, dot(vNw, uSun));
    vec3 c = uTint * g * (0.05 + 0.75 * s) * (1.0 + uBoost * 0.5);
    gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
  }`;

const RING_VERT = /* glsl */ `
  varying vec2 vL; varying vec3 vW;
  void main() {
    vL = position.xy;
    vW = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;

/** Dust rings: fine bands, one dark gap, and the planet's shadow falling across them. */
const RING_FRAG = /* glsl */ `
  uniform vec3 uSun; uniform vec3 uC; uniform float uR;
  varying vec2 vL; varying vec3 vW;
  float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
  float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
  void main() {
    float r = length(vL);
    float k = (r - 1.3) / 0.52;
    float bands = n1(r * 55.0) * 0.45 + n1(r * 160.0) * 0.3 + n1(r * 21.0) * 0.45;
    float gap = exp(-pow((k - 0.64) / 0.018, 2.0));
    float a = smoothstep(0.0, 0.08, k) * smoothstep(1.0, 0.82, k) * (0.1 + bands * 0.45) * (1.0 - gap * 0.92);
    vec3 col = mix(vec3(0.36, 0.25, 0.17), vec3(0.8, 0.68, 0.52), n1(r * 34.0 + 3.0));
    vec3 d = vW - uC;
    float b = dot(d, uSun);
    float shadow = (b < 0.0 && b * b - (dot(d, d) - uR * uR) > 0.0) ? 1.0 : 0.0;
    gl_FragColor = vec4(col * (0.9 - shadow * 0.78), a * 0.55);
  }`;

/** A cratered grey-green moon with a lime rim. */
const MOON_FRAG = /* glsl */ `
  uniform vec3 uSun;
  varying vec3 vObj; varying vec3 vN; varying vec3 vView;
  ${NOISE3}
  void main() {
    vec3 p = normalize(vObj);
    float c = fbm3(p * 4.0);
    float cr = pow(ridge3(p * 7.0 + 3.0), 4.0);
    vec3 alb = mix(vec3(0.26, 0.29, 0.21), vec3(0.56, 0.62, 0.42), c) * (0.9 - cr * 0.35);
    float ndl = dot(vN, uSun);
    vec3 col = alb * smoothstep(-0.02, 1.0, ndl) * 1.15;
    float fres = 1.0 - max(dot(vN, vView), 0.0);
    col += vec3(0.62, 0.86, 0.16) * pow(fres, 3.0) * smoothstep(-0.3, 0.6, ndl) * 0.55;
    gl_FragColor = vec4(col, 1.0);
  }`;

const STAR_VERT = /* glsl */ `
  attribute float aSize; attribute float aSeed; attribute vec3 aColor;
  uniform float uTime; uniform float uPx;
  varying vec3 vC;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.55 + 0.45 * sin(uTime * (0.5 + aSeed * 1.7) + aSeed * 40.0);
    vC = aColor * tw;
    gl_PointSize = aSize * uPx * (40.0 / -mv.z);
  }`;

const STAR_FRAG = /* glsl */ `
  varying vec3 vC;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    vec3 c = vC * pow(smoothstep(0.5, 0.0, r), 2.0);
    gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
  }`;

export const PLANET_Z = -40;
export const MOON_Z = -70;
/** One sun for the whole hero: the planet, the moon and the block are all lit from here. */
export const SUN = new THREE.Vector3(-0.62, 0.42, 0.66).normalize();
const glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true } as const;

export function createCosmos(narrow: boolean, pixelRatio: number) {
  const group = new THREE.Group();
  const shared = { uTime: { value: 0 }, uBoost: { value: 0 }, uSun: { value: SUN }, uPx: { value: pixelRatio } };

  // Stars in front of the site's sky: brighter, fewer, and they parallax with the camera.
  const N = narrow ? 220 : 520;
  const pos = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const seed = new Float32Array(N);
  const col = new Float32Array(N * 3);
  const palette = [new THREE.Color("#f2ead9"), new THREE.Color("#ffb27a"), new THREE.Color("#c9e86a"), new THREE.Color("#c4d4ff")];
  for (let i = 0; i < N; i++) {
    const z = -16 - Math.pow(Math.random(), 0.6) * 70;
    const spread = (14 - z) * 0.62;
    pos.set([(Math.random() - 0.5) * spread * 2.2, (Math.random() - 0.5) * spread * 1.3, z], i * 3);
    size[i] = Math.random() < 0.08 ? 2.4 + Math.random() * 1.6 : 0.8 + Math.random() * 1.1;
    seed[i] = Math.random();
    const r = Math.random();
    const c = palette[r < 0.68 ? 0 : r < 0.86 ? 1 : r < 0.94 ? 3 : 2]!;
    const b = 0.5 + Math.random() * 0.6;
    col.set([c.r * b, c.g * b, c.b * b], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  sg.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  sg.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  sg.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: shared, ...glow }));
  stars.renderOrder = -2;
  group.add(stars);

  // The planet, its atmosphere and its rings share one frame; axis and rings tilt together.
  const planetFrame = new THREE.Group();
  const segs = narrow ? [96, 64] : [160, 112];
  const planet = new THREE.Mesh(new THREE.SphereGeometry(1, segs[0], segs[1]), new THREE.ShaderMaterial({ vertexShader: SPHERE_VERT, fragmentShader: PLANET_FRAG, uniforms: shared }));
  planet.rotation.z = -0.3;
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(1.06, 96, 64),
    new THREE.ShaderMaterial({ vertexShader: SHELL_VERT, fragmentShader: ATMO_FRAG, uniforms: { ...shared, uTint: { value: new THREE.Color(1, 0.46, 0.14) }, uEdge: { value: 0.33 } }, side: THREE.BackSide, ...glow }),
  );
  const ringU = { uSun: shared.uSun, uC: { value: new THREE.Vector3() }, uR: { value: 1 } };
  const rings = new THREE.Mesh(
    new THREE.RingGeometry(1.3, 1.82, narrow ? 160 : 256, 1),
    new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, uniforms: ringU, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  rings.rotation.order = "ZYX";
  rings.rotation.set(-1.32, 0, -0.3); // near side passes low across the planet, seen from just above the plane
  planetFrame.add(planet, atmo, rings);
  group.add(planetFrame);

  const moon = new THREE.Group();
  moon.add(
    new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({ vertexShader: SPHERE_VERT, fragmentShader: MOON_FRAG, uniforms: shared })),
    new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 48, 32),
      new THREE.ShaderMaterial({ vertexShader: SHELL_VERT, fragmentShader: ATMO_FRAG, uniforms: { ...shared, uTint: { value: new THREE.Color(0.6, 0.85, 0.15) }, uEdge: { value: 0.45 } }, side: THREE.BackSide, ...glow }),
    ),
  );
  group.add(moon);

  const moonBase = new THREE.Vector3();
  let planetY = 0;
  return {
    group,
    /** World-space centres and radii, computed by the scene from screen pixels at PLANET_Z and MOON_Z. */
    layout(p: { x: number; y: number; r: number }, m: { x: number; y: number; r: number }) {
      planetFrame.position.set(p.x, p.y, PLANET_Z);
      planetFrame.scale.setScalar(p.r);
      ringU.uC.value.set(p.x, p.y, PLANET_Z);
      planetY = p.y;
      ringU.uR.value = p.r;
      moonBase.set(m.x, m.y, MOON_Z);
      moon.scale.setScalar(m.r);
    },
    update(t: number, dt: number, boost: number, lift: number) {
      shared.uTime.value += dt * (1 + boost * 3);
      shared.uBoost.value = Math.min(1, boost);
      planet.rotation.y += dt * (0.008 + boost * 0.05);
      planetFrame.position.y = ringU.uC.value.y = planetY + lift * 0.35;
      moon.position.set(moonBase.x + Math.sin(t * 0.05) * moon.scale.x * 0.6, moonBase.y + lift * 0.2, MOON_Z);
      moon.rotation.y = t * 0.02;
      stars.rotation.z = t * 0.003;
    },
  };
}
