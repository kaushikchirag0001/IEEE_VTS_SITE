/**
 * Hero scene — a calm, white, line-drawn city street.
 * Cars drive along the road while data packets travel between them and roadside towers (V2X).
 * Scroll progress moves the camera from street level to a top-down "network" view.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, EdgesGeometry, Float32BufferAttribute,
  Fog, Group, Line, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, PerspectiveCamera, Points,
  PointsMaterial, QuadraticBezierCurve3, Scene, SphereGeometry, Vector3, WebGLRenderer,
} from "three";

export type HeroScene = {
  setProgress: (p: number) => void;
  setPaused: (paused: boolean) => void;
  setPointer: (x: number, y: number) => void;
  destroy: () => void;
};

const BLUE = new Color("#00629b");
const CYAN = new Color("#18b8f2");

function rand(seed: number) {
  // small deterministic PRNG so the city looks the same on every load
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function edgesOf(geo: BufferGeometry, x: number, y: number, z: number, out: number[]) {
  const e = new EdgesGeometry(geo);
  const p = e.getAttribute("position").array as ArrayLike<number>;
  for (let i = 0; i < p.length; i += 3) out.push(p[i] + x, p[i + 1] + y, p[i + 2] + z);
  e.dispose();
}

function makeCar() {
  const g = new Group();
  const solid = new MeshBasicMaterial({ color: 0xffffff });
  const body = new BoxGeometry(1.8, 0.7, 4.2);
  const cabin = new BoxGeometry(1.5, 0.6, 2.1);
  const bodyMesh = new Mesh(body, solid); bodyMesh.position.y = 0.6;
  const cabMesh = new Mesh(cabin, solid); cabMesh.position.set(0, 1.25, -0.25);
  g.add(bodyMesh, cabMesh);

  const pts: number[] = [];
  edgesOf(body, 0, 0.6, 0, pts);
  edgesOf(cabin, 0, 1.25, -0.25, pts);
  // wheels: circles in the YZ plane
  for (const wx of [-0.92, 0.92]) for (const wz of [-1.35, 1.35]) {
    const r = 0.38, seg = 16;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      pts.push(wx, 0.38 + Math.sin(a0) * r, wz + Math.cos(a0) * r, wx, 0.38 + Math.sin(a1) * r, wz + Math.cos(a1) * r);
    }
  }
  // headlight ticks
  pts.push(-0.6, 0.7, -2.11, -0.3, 0.7, -2.11, 0.3, 0.7, -2.11, 0.6, 0.7, -2.11);
  const lg = new BufferGeometry();
  lg.setAttribute("position", new Float32BufferAttribute(pts, 3));
  g.add(new LineSegments(lg, new LineBasicMaterial({ color: BLUE })));
  return g;
}

function makeTower(height: number) {
  const g = new Group();
  const pts: number[] = [];
  const base = 1.4;
  const levels = 9;
  for (let i = 0; i < levels; i++) {
    const y0 = (i / levels) * height, y1 = ((i + 1) / levels) * height;
    const w0 = base * (1 - (i / levels) * 0.75), w1 = base * (1 - ((i + 1) / levels) * 0.75);
    // two legs + a zigzag brace
    pts.push(-w0, y0, 0, -w1, y1, 0, w0, y0, 0, w1, y1, 0);
    pts.push(i % 2 ? -w0 : w0, y0, 0, i % 2 ? w1 : -w1, y1, 0);
  }
  pts.push(0, height, 0, 0, height + 2.2, 0); // antenna
  pts.push(-0.9, height + 0.6, 0, 0.9, height + 0.6, 0);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pts, 3));
  g.add(new LineSegments(geo, new LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0.85 })));

  const rings: Mesh[] = [];
  const ringGeo = new EdgesGeometry(new CircleGeometry(1, 48));
  for (let i = 0; i < 3; i++) {
    const ring = new LineSegments(ringGeo, new LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0 }));
    ring.position.y = height + 1.2;
    g.add(ring);
    rings.push(ring as unknown as Mesh);
  }
  return { group: g, rings, top: new Vector3(0, height + 1.2, 0) };
}

export function createHeroScene(canvas: HTMLCanvasElement, opts: { lowPower?: boolean; staticFrame?: boolean } = {}): HeroScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.lowPower ? 1.25 : 1.75));
  renderer.setClearColor(0xffffff, 0);

  const scene = new Scene();
  scene.fog = new Fog(0xffffff, 28, 120);
  const camera = new PerspectiveCamera(42, 1, 0.1, 400);

  const R = rand(7);

  // --- ground grid ---------------------------------------------------------
  {
    const pts: number[] = [];
    for (let x = -60; x <= 60; x += 4) pts.push(x, 0, 30, x, 0, -170);
    for (let z = 30; z >= -170; z -= 4) pts.push(-60, 0, z, 60, 0, z);
    const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pts, 3));
    scene.add(new LineSegments(g, new LineBasicMaterial({ color: 0xdfe8f0 })));
  }
  // --- road ---------------------------------------------------------------
  {
    const road = new Mesh(new BoxGeometry(12.4, 0.02, 220), new MeshBasicMaterial({ color: 0xf6f9fc }));
    road.position.set(0, 0.005, -70); scene.add(road);
    const edge: number[] = [];
    for (const x of [-6.2, 6.2]) edge.push(x, 0.03, 30, x, 0.03, -170);
    const eg = new BufferGeometry(); eg.setAttribute("position", new Float32BufferAttribute(edge, 3));
    scene.add(new LineSegments(eg, new LineBasicMaterial({ color: 0x7aa5c4 })));
    const dash: number[] = [];
    for (const x of [-2.07, 2.07]) for (let z = 30; z > -170; z -= 6) dash.push(x, 0.03, z, x, 0.03, z - 2.6);
    const dg = new BufferGeometry(); dg.setAttribute("position", new Float32BufferAttribute(dash, 3));
    scene.add(new LineSegments(dg, new LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0.55 })));
  }
  // --- city blocks (one merged geometry) ----------------------------------
  {
    const pts: number[] = [];
    const count = opts.lowPower ? 46 : 84;
    const solid = new MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const w = 3 + R() * 6, d = 3 + R() * 7, h = 3 + Math.pow(R(), 1.6) * 30;
      const x = side * (10 + R() * 34), z = 20 - R() * 180;
      const box = new BoxGeometry(w, h, d);
      edgesOf(box, x, h / 2, z, pts);
      const m = new Mesh(box, solid); m.position.set(x, h / 2, z); scene.add(m);
      // floor lines on taller buildings
      if (h > 12) for (let y = 3; y < h; y += 3) {
        pts.push(x - w / 2, y, z + d / 2, x + w / 2, y, z + d / 2);
        pts.push(x + side * -w / 2, y, z - d / 2, x + side * -w / 2, y, z + d / 2);
      }
    }
    const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pts, 3));
    scene.add(new LineSegments(g, new LineBasicMaterial({ color: 0xa9bfd1, transparent: true, opacity: 0.9 })));
  }
  // --- towers --------------------------------------------------------------
  const towers = [
    { ...makeTower(16), pos: new Vector3(11, 0, -26) },
    { ...makeTower(19), pos: new Vector3(-12, 0, -70) },
    { ...makeTower(15), pos: new Vector3(11.5, 0, -118) },
  ];
  towers.forEach((t) => { t.group.position.copy(t.pos); scene.add(t.group); });

  // --- cars ----------------------------------------------------------------
  const lanes = [-4.14, 0, 4.14];
  const cars = Array.from({ length: opts.lowPower ? 5 : 8 }, (_, i) => {
    const g = makeCar();
    const lane = lanes[i % 3];
    g.position.set(lane, 0, 14 - i * 21 - R() * 8);
    scene.add(g);
    return { g, speed: 5 + R() * 5 + (i % 3) * 1.5 };
  });

  // --- V2I links: car -> nearest tower, with a travelling packet ----------
  const SEG = 28;
  const packetGeo = new SphereGeometry(0.2, 12, 12);
  const links = cars.map((c, i) => {
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(SEG * 3), 3));
    const line = new Line(geo, new LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0.0 }));
    scene.add(line);
    const packet = new Mesh(packetGeo, new MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0 }));
    scene.add(packet);
    return { line, packet, phase: (i * 0.37) % 1 };
  });
  // --- V2V links between nearby cars -------------------------------------
  const v2vMax = cars.length * 2;
  const v2vGeo = new BufferGeometry();
  v2vGeo.setAttribute("position", new BufferAttribute(new Float32Array(v2vMax * 6), 3));
  const v2v = new LineSegments(v2vGeo, new LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0.45 }));
  scene.add(v2v);

  // --- signal dust ----------------------------------------------------------
  {
    const n = opts.lowPower ? 260 : 520;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = (R() - 0.5) * 90; p[i * 3 + 1] = R() * 30 + 1; p[i * 3 + 2] = 20 - R() * 170; }
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(p, 3));
    scene.add(new Points(g, new PointsMaterial({ color: 0x6fb4de, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.55 })));
  }

  // --- camera path -----------------------------------------------------------
  const camA = new Vector3(0.6, 4.2, 15), lookA = new Vector3(-0.4, 2.3, -26);
  const camB = new Vector3(3, 44, -6), lookB = new Vector3(0, 0, -44);
  const camPos = new Vector3(), look = new Vector3(), tmp = new Vector3();
  let progress = 0, smooth = 0;
  let px = 0, py = 0, spx = 0, spy = 0;
  const ease = (t: number) => t * t * (3 - 2 * t);

  let vw = 1, vh = 1;
  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    vw = w; vh = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // on narrow portrait screens pull back so the road stays in view
    camera.fov = w / h < 0.8 ? 58 : 42;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const curve = new QuadraticBezierCurve3(new Vector3(), new Vector3(), new Vector3());
  let last = performance.now(), time = 0, raf = 0, paused = false, visible = true;

  function update(dt: number) {
    time += dt;
    smooth += (progress - smooth) * Math.min(1, dt * 6);
    spx += (px - spx) * Math.min(1, dt * 3); spy += (py - spy) * Math.min(1, dt * 3);
    const t = ease(smooth);
    camPos.lerpVectors(camA, camB, t); look.lerpVectors(lookA, lookB, t);
    camPos.x += spx * 1.4; camPos.y += -spy * 0.8;
    camera.position.copy(camPos); camera.lookAt(look);
    // push the vanishing point to the right of the headline on wide screens
    const shift = (vw / vh > 1.1 ? 0.2 : 0) * (1 - t);
    camera.setViewOffset(vw, vh, -shift * vw, 0, vw, vh);

    for (const c of cars) {
      c.g.position.z -= c.speed * dt;
      if (c.g.position.z < -165) c.g.position.z += 185;
    }
    for (const tw of towers) tw.rings.forEach((r, i) => {
      const k = (time * 0.45 + i / 3) % 1;
      r.scale.setScalar(0.6 + k * 7);
      ((r as unknown as LineSegments).material as LineBasicMaterial).opacity = (1 - k) * 0.6;
      r.lookAt(camera.position);
    });
    links.forEach((l, i) => {
      const c = cars[i].g.position;
      let best = towers[0], bd = Infinity;
      for (const tw of towers) { const d = Math.abs(tw.pos.z - c.z); if (d < bd) { bd = d; best = tw; } }
      const top = tmp.copy(best.top).add(best.pos);
      curve.v0.set(c.x, 1.7, c.z);
      curve.v2.copy(top);
      curve.v1.set((c.x + top.x) / 2, Math.max(top.y, 2) + 6, (c.z + top.z) / 2);
      const arr = (l.line.geometry.getAttribute("position") as BufferAttribute);
      for (let s = 0; s < SEG; s++) { const p = curve.getPoint(s / (SEG - 1)); arr.setXYZ(s, p.x, p.y, p.z); }
      arr.needsUpdate = true;
      const near = Math.max(0, 1 - bd / 34);
      (l.line.material as LineBasicMaterial).opacity = near * 0.55;
      const k = (time * 0.55 + l.phase) % 1;
      l.packet.position.copy(curve.getPoint(k));
      (l.packet.material as MeshBasicMaterial).opacity = near;
    });
    const arr = v2vGeo.getAttribute("position") as BufferAttribute;
    let n = 0;
    for (let a = 0; a < cars.length && n < v2vMax; a++) for (let b = a + 1; b < cars.length && n < v2vMax; b++) {
      const A = cars[a].g.position, B = cars[b].g.position;
      if (A.distanceTo(B) < 16) { arr.setXYZ(n * 2, A.x, 1.1, A.z); arr.setXYZ(n * 2 + 1, B.x, 1.1, B.z); n++; }
    }
    v2vGeo.setDrawRange(0, n * 2); arr.needsUpdate = true;
  }

  function frame(now: number) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt);
    renderer.render(scene, camera);
    if (!paused && visible) raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && !paused && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }, { threshold: 0 });
  io.observe(canvas);
  const onVis = () => { visible = !document.hidden; if (visible) start(); };
  document.addEventListener("visibilitychange", onVis);

  if (opts.staticFrame) { update(0.016); time = 3; update(0.016); renderer.render(scene, camera); paused = true; }
  else start();

  return {
    setProgress(p) {
      progress = Math.max(0, Math.min(1, p));
      if (paused) { smooth = progress; update(0); renderer.render(scene, camera); }
    },
    setPaused(v) { paused = v; if (!v) start(); },
    setPointer(x, y) { px = x; py = y; },
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", onVis); renderer.dispose(); },
  };
}
