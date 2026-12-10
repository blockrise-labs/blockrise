/** Procedural GLSL for the Blockrise visuals. Every shader gets uTime, uRes (px), uMouse (-1..1) and uBoost (0..1 on hover/etch). */

export const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMMON = /* glsl */ `
  precision highp float;
  uniform float uTime; uniform vec2 uRes; uniform vec2 uMouse; uniform float uBoost;
  varying vec2 vUv;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  const mat2 OCT = mat2(1.6, 1.2, -1.2, 1.6);
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = OCT * p; a *= 0.5; } return v; }
  float ridge(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { float n = 1.0 - abs(noise(p) * 2.0 - 1.0); v += a * n * n; p = OCT * p; a *= 0.5; } return v; }
  // Bitcoin plasma: ember, orange, amber, white-hot.
  vec3 ramp(float x) {
    x = clamp(x, 0.0, 1.0);
    vec3 c1 = vec3(0.10, 0.012, 0.0), c2 = vec3(0.62, 0.11, 0.0), c3 = vec3(0.98, 0.40, 0.03), c4 = vec3(1.0, 0.72, 0.40), c5 = vec3(1.0, 0.96, 0.90);
    if (x < 0.25) return mix(c1, c2, x / 0.25);
    if (x < 0.5) return mix(c2, c3, (x - 0.25) / 0.25);
    if (x < 0.75) return mix(c3, c4, (x - 0.5) / 0.25);
    return mix(c4, c5, (x - 0.75) / 0.25);
  }
  float grain(vec2 fc, float t) { return hash(fc + fract(t) * 91.7) - 0.5; }`;

/** The hero orb: filaments of plasma spiralling into a white-hot core. Drawn on a square plane; alpha follows intensity. */
export const PLASMA_ORB = /* glsl */ `
  ${COMMON}
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    p -= uMouse * 0.05;
    float r = length(p);
    float a = atan(p.y, p.x);
    float t = uTime * (0.11 + uBoost * 0.12);
    float sw = a + 1.55 / (r + 0.32) - t * 1.6;
    vec2 q = vec2(cos(sw), sin(sw)) * r * 2.3;
    vec2 w = vec2(fbm(q * 1.2 + t), fbm(q * 1.2 - t + 3.1));
    float fil = ridge(q * 1.55 + w * 1.9 + vec2(t * 0.6, -t));
    fil = pow(fil, 3.2);
    float body = smoothstep(1.0, 0.45, r);
    float rim = exp(-pow((r - 0.74) / 0.17, 2.0));
    float core = exp(-r * r * 22.0);
    float haze = exp(-r * 2.6) * 0.2;
    float I = fil * (body * 1.25 + rim * 0.75) + core * 0.55 + haze;
    I *= 0.85 + uBoost * 0.7;
    I *= smoothstep(1.0, 0.82, r);
    vec3 col = ramp(I * 0.82) * I;
    gl_FragColor = vec4(col, clamp(I * 1.2, 0.0, 1.0));
  }`;

/** Custody as a black hole: photon ring, lensed accretion disk, nothing escapes uncounted. */
export const BLACK_HOLE = /* glsl */ `
  ${COMMON}
  void main() {
    float asp = uRes.x / uRes.y;
    vec2 p = (vUv - 0.5) * vec2(asp, 1.0) * 2.0;
    p -= uMouse * vec2(0.05, 0.03);
    p.x += asp > 1.3 ? asp * 0.2 : 0.0; // wide panels: the hole sits left, the readout right
    float R = 0.54;
    float tilt = -0.2 + uMouse.y * 0.04;
    vec2 d = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * p;
    float r = length(p);
    float a = atan(p.y, p.x);
    float t = uTime * (0.22 + uBoost * 0.2);
    float n = fbm(vec2(a * 2.6 - t * 2.2, r * 7.0 - t));
    float n2 = ridge(vec2(a * 5.0 + t * 1.4, r * 12.0));
    float ring = exp(-pow((r - R) / (0.045 + 0.035 * n), 2.0));
    float halo = exp(-max(r - R, 0.0) * 4.2) * smoothstep(R * 0.86, R * 1.02, r);
    float thick = 0.016 + 0.05 * smoothstep(0.0, 1.8, abs(d.x));
    float band = exp(-pow(d.y / thick, 2.0));
    float dn = fbm(vec2(d.x * 3.5 - t * 3.0 * sign(d.x + 0.0001), d.y * 26.0));
    float disk = band * (0.45 + dn * 1.1) * smoothstep(2.2, 0.25, abs(d.x));
    float shadow = smoothstep(R * 0.93, R * 0.8, r);
    disk *= 1.0 - shadow * step(0.0, d.y) * 0.92;
    float I = ring * (1.3 + n2 * 0.8) + halo * (0.45 + n * 0.3) + disk * 1.25;
    I *= 0.9 + uBoost * 0.35;
    vec3 col = ramp(I * 0.68) * I;
    col = mix(col, vec3(0.025, 0.006, 0.0), shadow * (1.0 - min(ring * 1.5, 1.0)));
    col += vec3(0.34, 0.07, 0.0) * exp(-r * 1.4) * 0.5;
    col += grain(gl_FragCoord.xy, uTime) * 0.05;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }`;

/** Robinhood Chain horizon: a planet limb lit from above, lime atmosphere, slow rotation. */
export const HORIZON = /* glsl */ `
  ${COMMON}
  void main() {
    float asp = uRes.x / uRes.y;
    vec2 p = (vUv - vec2(0.5, 0.0)) * vec2(asp, 1.0);
    p -= uMouse * vec2(0.03, 0.015);
    float R = max(asp * 0.95, 1.6);
    vec2 c = vec2(0.0, 0.66 - R);
    float d = length(p - c);
    vec2 sp = (p - c) / R;
    float inside = smoothstep(R + 0.003, R - 0.003, d);
    float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));
    vec3 nrm = vec3(sp, z);
    vec2 uv = vec2(atan(nrm.x, nrm.z) + uTime * 0.012, asin(clamp(nrm.y, -1.0, 1.0))) * 3.2;
    float terr = fbm(uv * 2.0 + fbm(uv * 3.0) * 0.9);
    float speck = ridge(uv * 5.5 + terr);
    float light = clamp(dot(nrm, normalize(vec3(-0.25, 0.95, 0.3))), 0.0, 1.0);
    float limb = pow(1.0 - z, 3.0);
    vec3 lime = vec3(0.64, 0.79, 0.14);
    vec3 ice = vec3(0.93, 0.97, 0.80);
    float lit = smoothstep(0.42, 0.9, terr + speck * 0.35) * pow(light, 1.4);
    vec3 surf = mix(vec3(0.012, 0.016, 0.006), mix(lime * 0.8, ice, smoothstep(0.55, 1.0, lit)), lit);
    surf += lime * limb * (1.1 + uBoost * 0.6);
    surf *= smoothstep(-0.1, 0.45, nrm.y);
    float o2 = max(d - R, 0.0);
    vec3 atmo = lime * (exp(-o2 * 26.0) * 1.1 + exp(-o2 * 5.0) * 0.16);
    vec3 col = surf * inside + atmo * (1.0 - inside);
    col += grain(gl_FragCoord.xy, uTime) * 0.05;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }`;

/** Smoke of plasma drifting sideways: the footer strip and card art. */
export const EMBER = /* glsl */ `
  ${COMMON}
  void main() {
    float asp = uRes.x / uRes.y;
    vec2 p = vUv * vec2(asp, 1.0) * 1.4 + uMouse * 0.08;
    float t = uTime * (0.07 + uBoost * 0.08);
    vec2 q = vec2(fbm(p + vec2(t, 0.0)), fbm(p + vec2(5.2, 1.3) - t));
    vec2 r = vec2(fbm(p + 3.6 * q + vec2(1.7, 9.2) + t * 1.4), fbm(p + 3.6 * q + vec2(8.3, 2.8) - t));
    float f = fbm(p + 3.8 * r);
    float wisp = pow(ridge(p * 1.1 + r * 2.2), 4.0);
    float I = pow(f, 2.2) * 1.7 + wisp * 0.95;
    I *= 0.9 + uBoost * 0.4;
    vec3 col = ramp(I * 0.8) * I;
    col += grain(gl_FragCoord.xy, uTime) * 0.05;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }`;
