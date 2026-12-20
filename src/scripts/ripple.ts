/**
 * Signature effect for the webmaster's portrait: a real water-ripple simulation (2D wave equation
 * running on the GPU) that bends the photo, with a faint blue/cyan "signal" split at the ripple edges.
 * Rings start where the pointer moves (or where a finger taps), spread, bounce and fade.
 * The loop sleeps a few seconds after the last touch, so it costs nothing while idle.
 */
import {
  Camera, HalfFloatType, LinearFilter, LinearSRGBColorSpace, Mesh, PlaneGeometry, RGBAFormat, Scene,
  ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget,
} from "three";

export type Ripple = { dispose: () => void };

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// r = height now, g = height one step ago
const SIM = /* glsl */ `
  uniform sampler2D uPrev;
  uniform vec2 uTexel;
  uniform vec3 uDrop;     // xy = uv, z = strength
  uniform float uRadius;
  uniform vec2 uAspect;
  uniform float uDamp;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(uPrev, vUv);
    float n = texture2D(uPrev, vUv + vec2(uTexel.x, 0.0)).r + texture2D(uPrev, vUv - vec2(uTexel.x, 0.0)).r
            + texture2D(uPrev, vUv + vec2(0.0, uTexel.y)).r + texture2D(uPrev, vUv - vec2(0.0, uTexel.y)).r;
    float next = (n * 0.5 - c.g) * uDamp;
    vec2 d = (vUv - uDrop.xy) * uAspect;
    next += uDrop.z * exp(-dot(d, d) / (uRadius * uRadius));
    gl_FragColor = vec4(next, c.r, 0.0, 1.0);
  }
`;

const VIEW = /* glsl */ `
  uniform sampler2D uImg;
  uniform sampler2D uSim;
  uniform vec2 uTexel;
  uniform vec4 uCover;    // xy = scale, zw = offset (object-fit: cover)
  uniform float uStrength;
  varying vec2 vUv;
  void main() {
    float hL = texture2D(uSim, vUv - vec2(uTexel.x, 0.0)).r;
    float hR = texture2D(uSim, vUv + vec2(uTexel.x, 0.0)).r;
    float hD = texture2D(uSim, vUv - vec2(0.0, uTexel.y)).r;
    float hU = texture2D(uSim, vUv + vec2(0.0, uTexel.y)).r;
    vec2 g = vec2(hR - hL, hU - hD);
    vec2 uv = vUv * uCover.xy + uCover.zw;
    vec2 off = g * uStrength;
    // chromatic "signal" split: red, green and blue bend by slightly different amounts
    float r = texture2D(uImg, uv + off * 1.35).r;
    float gg = texture2D(uImg, uv + off).g;
    float b = texture2D(uImg, uv + off * 0.7).b;
    vec3 col = vec3(r, gg, b);
    float edge = clamp(length(g) * 7.0, 0.0, 1.0);
    col = mix(col, col + vec3(0.09, 0.72, 0.95) * 0.32, edge * 0.55);
    vec3 n = normalize(vec3(-g * 9.0, 1.0));
    float spec = pow(max(dot(n, normalize(vec3(-0.45, 0.6, 1.0))), 0.0), 42.0);
    col += spec * 0.22;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createRipple(host: HTMLElement, src: string, opts: { gentle?: boolean } = {}): Ripple {
  // gentle = visitor has Reduce motion on: smaller waves that settle quickly, still only moved by their own pointer
  const gentle = !!opts.gentle;
  const canvas = document.createElement("canvas");
  canvas.className = "ripple-canvas";
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);

  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = SRGBColorSpace;

  const camera = new Camera();
  const quad = new PlaneGeometry(2, 2);
  const simScene = new Scene(), viewScene = new Scene();

  let simW = 160, simH = 200;
  const rtOpts = { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false };
  let rtA = new WebGLRenderTarget(simW, simH, rtOpts);
  let rtB = new WebGLRenderTarget(simW, simH, rtOpts);

  const simMat = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: SIM,
    uniforms: {
      uPrev: { value: rtA.texture }, uTexel: { value: new Vector2(1 / simW, 1 / simH) },
      uDrop: { value: new Vector3(0, 0, 0) }, uRadius: { value: 0.035 }, uAspect: { value: new Vector2(1, 1.25) },
      uDamp: { value: gentle ? 0.974 : 0.982 },
    },
  });
  const viewMat = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: VIEW,
    uniforms: {
      uImg: { value: null }, uSim: { value: rtA.texture }, uTexel: { value: new Vector2(1 / simW, 1 / simH) },
      uCover: { value: new Vector4(1, 1, 0, 0) }, uStrength: { value: 0.9 },
    },
  });
  simScene.add(new Mesh(quad, simMat));
  viewScene.add(new Mesh(quad, viewMat));

  let imgAspect = 0.8;
  let small = false;
  new TextureLoader().load(src, (tex) => {
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter;
    const img = tex.image as HTMLImageElement;
    imgAspect = img.width / img.height;
    viewMat.uniforms.uImg.value = tex;
    resize();
    host.classList.add("has-ripple");
    renderOnce();
  });
  // keep the sim texture linear so heights aren't colour-converted
  rtA.texture.colorSpace = rtB.texture.colorSpace = LinearSRGBColorSpace;

  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    const a = w / h;
    // object-fit: cover, object-position: center 25%
    const cover = viewMat.uniforms.uCover.value as Vector4;
    if (a > imgAspect) {
      const sy = imgAspect / a;
      cover.set(1, sy, 0, 1 - 0.25 * (1 - sy) - sy);
    } else {
      const sx = a / imgAspect;
      cover.set(sx, 1, (1 - sx) / 2, 0);
    }
    simMat.uniforms.uAspect.value.set(1, 1 / a);
    small = w < 320;
    viewMat.uniforms.uStrength.value = (small ? 1.6 : 0.9) * (gentle ? 0.85 : 1); // the little deck card needs a stronger bend to read
    const nw = 160, nh = Math.round(160 / a);
    if (nw !== simW || nh !== simH) {
      simW = nw; simH = nh;
      rtA.setSize(simW, simH); rtB.setSize(simW, simH);
      simMat.uniforms.uTexel.value.set(1 / simW, 1 / simH);
      viewMat.uniforms.uTexel.value.set(1 / simW, 1 / simH);
    }
    renderOnce();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  // ---- simulation loop (sleeps when idle) ----------------------------------
  const drop = simMat.uniforms.uDrop.value as Vector3;
  let pending: { x: number; y: number; s: number; r: number } | null = null;
  let raf = 0, lastTouch = 0;
  function step() {
    if (pending) { drop.set(pending.x, pending.y, pending.s); simMat.uniforms.uRadius.value = pending.r; pending = null; }
    for (let i = 0; i < 2; i++) {
      simMat.uniforms.uPrev.value = rtA.texture;
      renderer.setRenderTarget(rtB);
      renderer.render(simScene, camera);
      [rtA, rtB] = [rtB, rtA];
      drop.z = 0;
    }
    viewMat.uniforms.uSim.value = rtA.texture;
    renderer.setRenderTarget(null);
    renderer.render(viewScene, camera);
  }
  function loop() {
    step();
    raf = performance.now() - lastTouch < 3500 ? requestAnimationFrame(loop) : 0;
  }
  function wake() { lastTouch = performance.now(); if (!raf) raf = requestAnimationFrame(loop); }
  function renderOnce() {
    if (raf || !viewMat.uniforms.uImg.value) return;
    viewMat.uniforms.uSim.value = rtA.texture;
    renderer.setRenderTarget(null);
    renderer.render(viewScene, camera);
  }

  // ---- input -----------------------------------------------------------------
  let lx = -1, ly = -1, lt = 0;
  const toUv = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height };
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    const p = toUv(e);
    const now = performance.now();
    const dist = lx < 0 ? 0 : Math.hypot(p.x - lx, p.y - ly);
    const speed = dist / Math.max(1, now - lt) * 1000;
    lx = p.x; ly = p.y; lt = now;
    pending = { x: p.x, y: p.y, s: Math.min(0.06, 0.012 + speed * 0.02), r: small ? 0.045 : 0.03 };
    wake();
  };
  const onDown = (e: PointerEvent) => {
    const p = toUv(e);
    pending = { x: p.x, y: p.y, s: 0.16, r: 0.06 };
    wake();
  };
  const onLeave = () => { lx = -1; };
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointerleave", onLeave);

  return {
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointerleave", onLeave);
      rtA.dispose(); rtB.dispose(); simMat.dispose(); viewMat.dispose(); quad.dispose();
      (viewMat.uniforms.uImg.value as { dispose?: () => void } | null)?.dispose?.();
      renderer.dispose(); canvas.remove(); host.classList.remove("has-ripple");
    },
  };
}
