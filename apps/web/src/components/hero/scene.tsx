"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Glyph texture for the block face: the Bitcoin mark the Rune is born under. */
function glyphTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#fff";
  g.font = "600 300px Geist, ui-sans-serif, system-ui";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("₿", 256, 270);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const atmosphereVertex = /* glsl */ `
  varying vec3 vNormal; varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const atmosphereFragment = /* glsl */ `
  uniform vec3 uColor; uniform float uPower; uniform float uIntensity;
  varying vec3 vNormal; varying vec3 vView;
  void main() {
    // Back faces of the shell: brightest just outside the planet limb, fading to nothing at the outer edge.
    float d = abs(dot(vNormal, vView));
    float glow = pow(d, uPower) * uIntensity;
    gl_FragColor = vec4(uColor * glow, glow);
  }`;

const surfaceFragment = /* glsl */ `
  uniform vec3 uRim; uniform float uTime;
  varying vec3 vNormal; varying vec3 vView; varying vec3 vPos;
  float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float noise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
  void main() {
    float n = noise(vPos*0.12)*0.6 + noise(vPos*0.5)*0.3 + noise(vPos*1.6)*0.1;
    float lat = abs(fract(atan(vPos.z, vPos.x)*12.0/6.2831853) - 0.5);
    float grid = smoothstep(0.495, 0.5, lat) * 0.06;
    float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), 3.0);
    vec3 base = mix(vec3(0.010,0.012,0.016), vec3(0.035,0.040,0.030), n);
    vec3 col = base + uRim * (fres * 0.18 + pow(fres, 7.0) * 1.5 + grid * fres * 2.0);
    gl_FragColor = vec4(col, 1.0);
  }`;
const surfaceVertex = /* glsl */ `
  varying vec3 vNormal; varying vec3 vView; varying vec3 vPos;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    vPos = position;
    gl_Position = projectionMatrix * mv;
  }`;

export default function HeroScene({ onReady }: { onReady?: () => void }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 400);
    camera.position.set(0, 1.2, 14);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    // Planet: Robinhood Chain horizon, lit green from behind.
    const green = new THREE.Color("#a4c924");
    const R = 40;
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(R, 128, 96),
      new THREE.ShaderMaterial({ vertexShader: surfaceVertex, fragmentShader: surfaceFragment, uniforms: { uRim: { value: green }, uTime: { value: 0 } } }),
    );
    planet.position.set(0, -R - 2.4, -6);
    scene.add(planet);
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.025, 128, 96),
      new THREE.ShaderMaterial({
        vertexShader: atmosphereVertex,
        fragmentShader: atmosphereFragment,
        uniforms: { uColor: { value: green }, uPower: { value: 4.0 }, uIntensity: { value: 1.1 } },
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
      }),
    );
    atmo.position.copy(planet.position);
    scene.add(atmo);

    // The Rune block: Bitcoin-orange, physically shaded, lit from within.
    const glyph = glyphTexture();
    const blockGroup = new THREE.Group();
    const block = new THREE.Mesh(
      new RoundedBoxGeometry(2.6, 3.1, 1.5, 6, 0.22),
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#ec5f00"),
        roughness: 0.3,
        metalness: 0.15,
        clearcoat: 0.5,
        clearcoatRoughness: 0.25,
        sheen: 0,
        sheenColor: new THREE.Color("#ffb36b"),
        emissive: new THREE.Color("#ff5a00"),
        emissiveIntensity: 0.05,
        iridescence: 0.0,
        envMapIntensity: 0.4,
      }),
    );
    blockGroup.add(block);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 2.0),
      new THREE.MeshBasicMaterial({ map: glyph, color: new THREE.Color("#ffd2a8"), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    face.position.z = 0.752;
    blockGroup.add(face);
    blockGroup.position.set(3.2, -0.6, 0);
    blockGroup.rotation.set(0.08, -0.48, 0.02);
    scene.add(blockGroup);

    const inner = new THREE.PointLight("#ff7a1a", 5, 9, 2);
    inner.position.set(3.2, -2.2, -0.6);
    scene.add(inner);
    const key = new THREE.DirectionalLight("#fff3e6", 2.4);
    key.position.set(-5, 6, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight("#dfe9ff", 2.2);
    rim.position.set(-6, 8, -10);
    scene.add(rim);
    const bounce = new THREE.DirectionalLight("#b8e04a", 1.4);
    bounce.position.set(0, -6, 4);
    scene.add(bounce);
    scene.add(new THREE.AmbientLight("#202536", 0.6));

    // Starfield with a few brighter points.
    const N = 1400;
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
        fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d)*vA; gl_FragColor = vec4(vec3(0.92,0.94,1.0)*a, a); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    scene.add(stars);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let scroll = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    const onScroll = () => {
      scroll = Math.min(1, Math.max(0, window.scrollY / Math.max(1, el.clientHeight)));
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Keep the block in frame on narrower layouts.
      blockGroup.position.x = w < 900 ? 1.6 : 3.2;
      inner.position.x = blockGroup.position.x;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = Boolean(e?.isIntersecting)), { threshold: 0 });
    io.observe(el);

    const clock = new THREE.Clock();
    let raf = 0;
    let first = true;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden) return;
      const t = clock.getElapsedTime();
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      const lift = Math.min(1, t / 2.4);
      const ease = 1 - Math.pow(1 - lift, 3);
      blockGroup.position.y = -2.6 + ease * 2.0 + Math.sin(t * 0.6) * 0.06 + scroll * 1.6;
      blockGroup.rotation.y = -0.48 + pointer.x * 0.18 + Math.sin(t * 0.25) * 0.04;
      blockGroup.rotation.x = 0.08 + pointer.y * 0.08;
      inner.position.y = blockGroup.position.y - 1.9;
      inner.intensity = 4 + ease * 2;
      camera.position.x = pointer.x * 0.35;
      camera.position.y = 1.2 - pointer.y * 0.2 + scroll * 0.6;
      camera.lookAt(0.6, 0.2, 0);
      planet.rotation.y = t * 0.004;
      stars.rotation.y = t * 0.002;
      renderer.render(scene, camera);
      if (first) {
        first = false;
        onReady?.();
      }
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onScroll);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      glyph.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [onReady]);

  return <div ref={host} className="absolute inset-0" aria-hidden />;
}
