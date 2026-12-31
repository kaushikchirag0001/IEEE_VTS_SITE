/**
 * Intro: the IEEE VTS mark as extruded 3D letters (Inter Tight ExtraBold Italic outlines from
 * src/data/glyphs.json). This module only builds and renders the scene; main.ts choreographs it with GSAP.
 */
import {
  AmbientLight, Box3, BufferGeometry, CanvasTexture, Color, DirectionalLight, ExtrudeGeometry, Float32BufferAttribute,
  Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, PointLight, RingGeometry, Scene, ShapePath, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import glyphData from "../data/glyphs.json";

type Glyph = { adv: number; cmds: (string | number)[][] };
const G = glyphData as { unitsPerEm: number; glyphs: Record<string, Glyph> };

export type Intro3D = {
  ieee: Mesh[];
  vts: Mesh[];
  group: Group;
  rings: Mesh[];
  streaks: LineSegments;
  glint: PointLight;
  camera: PerspectiveCamera;
  screenRect: () => { left: number; top: number; width: number; height: number };
  dispose: () => void;
};

function glyphGeometry(ch: string) {
  const sp = new ShapePath();
  for (const c of G.glyphs[ch].cmds) {
    const [t, ...n] = c as [string, ...number[]];
    if (t === "M") sp.moveTo(n[0], n[1]);
    else if (t === "L") sp.lineTo(n[0], n[1]);
    else if (t === "Q") sp.quadraticCurveTo(n[0], n[1], n[2], n[3]);
    else if (t === "C") sp.bezierCurveTo(n[0], n[1], n[2], n[3], n[4], n[5]);
  }
  const geo = new ExtrudeGeometry(sp.toShapes(), {
    depth: 300, curveSegments: 10, bevelEnabled: true, bevelThickness: 46, bevelSize: 26, bevelSegments: 5,
  });
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.y + bb.max.y) / 2, cz = (bb.min.z + bb.max.z) / 2;
  geo.translate(-cx, -cy, -cz);
  return { geo, cx, cy, adv: G.glyphs[ch].adv };
}

function shadowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, "rgba(24,184,242,0.22)"); r.addColorStop(1, "rgba(24,184,242,0)");
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return new CanvasTexture(c);
}

export function createIntro3D(canvas: HTMLCanvasElement): Intro3D {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0xffffff, 0);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  scene.add(new AmbientLight(0xffffff, 0.35));
  const key = new DirectionalLight(0xffffff, 1.6); key.position.set(4, 6, 10); scene.add(key);
  const rim = new DirectionalLight(0x9bdcff, 1.2); rim.position.set(-6, -2, -6); scene.add(rim);
  const glint = new PointLight(0xbfeaff, 0, 30, 1.4); glint.position.set(-10, 2, 4); scene.add(glint);

  const blue = new MeshPhysicalMaterial({ color: new Color("#1683cf"), metalness: 0.3, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12 });
  const navy = new MeshPhysicalMaterial({ color: new Color("#e4edf6"), metalness: 0.35, roughness: 0.24, clearcoat: 0.9, clearcoatRoughness: 0.2 });

  const group = new Group();
  scene.add(group);

  // Layout in font units: "VTS" big, "IEEE" at 42% size above the V — like the official lock-up.
  const S_VTS = 1 / 560, S_IEEE = S_VTS * 0.42;
  const vts: Mesh[] = [], ieee: Mesh[] = [];
  let x = 0;
  for (const ch of "VTS") {
    const { geo, cx, cy, adv } = glyphGeometry(ch);
    const m = new Mesh(geo, blue.clone());
    m.scale.setScalar(S_VTS);
    m.position.set((x + cx) * S_VTS, cy * S_VTS, 0);
    x += adv - 60; // slight negative tracking
    vts.push(m); group.add(m);
  }
  const vtsWidth = x * S_VTS;
  let xi = 0;
  for (const ch of "IEEE") {
    const { geo, cx, cy, adv } = glyphGeometry(ch);
    const m = new Mesh(geo, navy.clone());
    m.scale.setScalar(S_IEEE);
    m.position.set((xi + cx) * S_IEEE + 0.55, cy * S_IEEE + 1490 * S_VTS + 0.35, 0);
    xi += adv;
    ieee.push(m); group.add(m);
  }
  [...vts, ...ieee].forEach((m) => { m.userData.home = m.position.clone(); m.userData.s = m.scale.x; });

  // centre the whole lock-up
  const box = new Box3().setFromObject(group);
  const centre = box.getCenter(new Vector3());
  group.children.forEach((c) => c.position.sub(centre));
  [...vts, ...ieee].forEach((m) => (m.userData.home as Vector3).sub(centre));

  // soft contact shadow
  const shadow = new Mesh(new PlaneGeometry(vtsWidth * 1.4, 1.6), new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, box.min.y - centre.y - 0.25, 0);
  group.add(shadow);

  // signal rings behind the letters
  const rings: Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const r = new Mesh(new RingGeometry(1, 1.02, 96), new MeshBasicMaterial({ color: 0x18b8f2, transparent: true, opacity: 0, depthWrite: false }));
    r.position.z = -1.2; group.add(r); rings.push(r);
  }

  // speed streaks — the "mobile" in Connecting the Mobile World
  const pts: number[] = [];
  for (let i = 0; i < 46; i++) {
    const y = (Math.random() - 0.5) * 6, z = -2 - Math.random() * 6, len = 1.5 + Math.random() * 5, x0 = (Math.random() - 0.5) * 30;
    pts.push(x0, y, z, x0 + len, y, z);
  }
  const sg = new BufferGeometry(); sg.setAttribute("position", new Float32BufferAttribute(pts, 3));
  const streaks = new LineSegments(sg, new LineBasicMaterial({ color: 0x18b8f2, transparent: true, opacity: 0 }));
  scene.add(streaks);

  const camera = new PerspectiveCamera(32, 1, 0.1, 100);
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // fit the lock-up to ~46% of the width or ~32% of the height, whichever is smaller,
    // and sit it a little above centre so the society name fits underneath
    const target = Math.max(vtsWidth / 0.46, ((box.max.y - box.min.y) / 0.32) * camera.aspect);
    const dist = target / 2 / Math.tan((camera.fov * Math.PI) / 360) / camera.aspect;
    const lift = (box.max.y - box.min.y) * 0.32;
    camera.position.set(0, -lift + 0.2, dist);
    camera.lookAt(0, -lift, 0);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);

  let raf = 0;
  const loop = () => { renderer.render(scene, camera); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);

  const tmp = new Vector3();
  return {
    ieee, vts, group, rings, streaks, glint, camera,
    screenRect() {
      const b = new Box3();
      [...vts, ...ieee].forEach((m) => b.expandByObject(m));
      const w = canvas.clientWidth, h = canvas.clientHeight;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const cx of [b.min.x, b.max.x]) for (const cy of [b.min.y, b.max.y]) for (const cz of [b.min.z, b.max.z]) {
        tmp.set(cx, cy, cz).project(camera);
        const sx = (tmp.x + 1) / 2 * w, sy = (1 - tmp.y) / 2 * h;
        minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
      }
      return { left: minX, top: minY, width: maxX - minX, height: maxY - minY };
    },
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      scene.traverse((o) => { const m = o as Mesh; m.geometry?.dispose?.(); });
      envTex.dispose(); pmrem.dispose(); renderer.dispose();
    },
  };
}
