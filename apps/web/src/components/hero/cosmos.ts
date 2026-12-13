import * as THREE from "three";

/**
 * Stars in depth in front of the site's sky: brighter, fewer, and they parallax with the camera.
 * Shaders write display values straight to a transparent canvas, so the site's sky shows through everywhere else.
 */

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

export function createStars(narrow: boolean, pixelRatio: number) {
  const uniforms = { uTime: { value: 0 }, uPx: { value: pixelRatio } };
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
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true }),
  );
  points.renderOrder = -2;
  return {
    points,
    update(t: number, dt: number, boost: number) {
      uniforms.uTime.value += dt * (1 + boost * 3);
      points.rotation.z = t * 0.003;
    },
  };
}
