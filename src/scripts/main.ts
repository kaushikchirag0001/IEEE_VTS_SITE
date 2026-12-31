import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { Flip } from "gsap/Flip";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import site from "../data/site.json";
import { startScope } from "./scope";
import type { HeroScene } from "./hero3d";

gsap.registerPlugin(ScrollTrigger, SplitText, Flip);
// dev aid: ?timescale=0.2 plays every animation in slow motion
{ const ts = Number(new URLSearchParams(location.search).get("timescale")); if (ts > 0) gsap.globalTimeline.timeScale(ts); }

const root = document.documentElement;
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const $ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => el.querySelector<T>(s as any) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => Array.from(el.querySelectorAll<T>(s as any)) as T[];

/* ------------------------------------------------------------------ */
/* Join links → Google Form once the URL is set in src/data/site.json */
/* ------------------------------------------------------------------ */
if (site.joinFormUrl) {
  $$<HTMLAnchorElement>("[data-join]").forEach((a) => {
    a.href = site.joinFormUrl; a.target = "_blank"; a.rel = "noopener noreferrer";
  });
}

/* ------------------------------------------------------------------ */
/* Smooth scroll                                                      */
/* ------------------------------------------------------------------ */
let lenis: Lenis | null = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.1, autoRaf: false, wheelMultiplier: 1 });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
function scrollToTarget(target: string | HTMLElement) {
  const el = typeof target === "string" ? (target === "#top" ? document.body : $(target)) : target;
  if (!el) return;
  if (lenis) lenis.scrollTo(el === document.body ? 0 : (el as HTMLElement), { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else (el === document.body ? window.scrollTo({ top: 0 }) : (el as HTMLElement).scrollIntoView());
}
document.addEventListener("click", (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
  if (!a) return;
  const hash = a.getAttribute("href")!;
  if (hash.length < 2) return;
  e.preventDefault();
  closeMenu();
  scrollToTarget(hash);
  history.replaceState(null, "", hash === "#top" ? location.pathname : hash);
});

/* ------------------------------------------------------------------ */
/* Header: hide on scroll down, show on scroll up, active section     */
/* ------------------------------------------------------------------ */
const header = $("[data-header]")!;
let lastY = 0;
const onScrollHeader = (y: number) => {
  header.classList.toggle("is-scrolled", y > 30);
  const goingDown = y > lastY + 2, goingUp = y < lastY - 2;
  if (goingDown && y > 500 && !root.classList.contains("menu-open")) header.classList.add("is-hidden");
  else if (goingUp || y < 200) header.classList.remove("is-hidden");
  lastY = y;
};
if (lenis) lenis.on("scroll", (l: Lenis) => onScrollHeader(l.scroll));
else window.addEventListener("scroll", () => onScrollHeader(window.scrollY), { passive: true });

const navLinks = $$<HTMLAnchorElement>("[data-nav]");
navLinks.forEach((link) => {
  const id = link.getAttribute("href")!;
  const sec = $(id);
  if (!sec) return;
  ScrollTrigger.create({
    trigger: sec, start: "top 50%", end: "bottom 50%",
    onToggle: (self) => { if (self.isActive) navLinks.forEach((l) => l.classList.toggle("is-active", l === link)); },
  });
});

/* ------------------------------------------------------------------ */
/* Mobile menu                                                        */
/* ------------------------------------------------------------------ */
const menu = $("[data-menu]")!;
const menuBtn = $<HTMLButtonElement>("[data-menu-btn]")!;
const menuLinks = $$("[data-menu-link]");
let menuOpen = false;
function openMenu() {
  menuOpen = true; root.classList.add("menu-open");
  menuBtn.setAttribute("aria-expanded", "true"); $("[data-menu-label]")!.textContent = "Close";
  menu.setAttribute("aria-hidden", "false"); lenis?.stop();
  gsap.timeline()
    .set(menu, { visibility: "visible" })
    .to(menu, { clipPath: "inset(0 0 0% 0)", duration: reduced ? 0 : 0.8, ease: "expo.inOut" })
    .from(menuLinks, { yPercent: 60, opacity: 0, stagger: 0.05, duration: reduced ? 0 : 0.7, ease: "expo.out" }, "-=0.35");
  menuLinks[0]?.focus({ preventScroll: true });
}
function closeMenu() {
  if (!menuOpen) return;
  menuOpen = false; root.classList.remove("menu-open");
  menuBtn.setAttribute("aria-expanded", "false"); $("[data-menu-label]")!.textContent = "Menu";
  menu.setAttribute("aria-hidden", "true"); lenis?.start();
  gsap.to(menu, { clipPath: "inset(0 0 100% 0)", duration: reduced ? 0 : 0.7, ease: "expo.inOut", onComplete: () => { gsap.set(menu, { visibility: "hidden" }); } });
}
menuBtn.addEventListener("click", () => (menuOpen ? closeMenu() : openMenu()));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && profile_hidden()) closeMenu(); });
function profile_hidden() { const p = document.querySelector("[data-profile]") as HTMLElement | null; return !p || p.hidden; }

/* ------------------------------------------------------------------ */
/* Intro loader                                                       */
/* ------------------------------------------------------------------ */
function waitFonts(ms = 1500) {
  const fonts = (document as any).fonts;
  if (!fonts?.load) return Promise.resolve();
  return Promise.race([
    Promise.all([fonts.load('700 100px "Inter Tight Variable"'), fonts.ready]),
    new Promise((r) => setTimeout(r, ms)),
  ]);
}

// The intro must start only once the page is really on screen: wait for every file to load
// (some hosts keep the page hidden until then) and for the tab to be visible.
function whenOnScreen(): Promise<void> {
  return new Promise((resolve) => {
    const go = () => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 150)));
    const visible = () => {
      if (!document.hidden) go();
      else document.addEventListener("visibilitychange", function v() { if (!document.hidden) { document.removeEventListener("visibilitychange", v); go(); } });
    };
    if (document.readyState === "complete") visible();
    else window.addEventListener("load", visible, { once: true });
  });
}

// stars for the intro: they drift slowly toward the viewer and twinkle; now and then one streaks past
function startStars(cv: HTMLCanvasElement | null): () => void {
  const g = cv?.getContext("2d");
  if (!cv || !g) return () => {};
  let w = 0, h = 0, dpr = 1, raf = 0, last = performance.now(), nextShoot = last + 1400;
  const fit = () => { dpr = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  fit(); addEventListener("resize", fit);
  const N = Math.round(Math.min(320, Math.max(140, (w * h) / 5200)));
  const stars = Array.from({ length: N }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random(), t: Math.random() * 6.28, s: 0.6 + Math.random() * 1.4, c: Math.random() < 0.25 ? "150,215,255" : "236,244,252" }));
  let shoot: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
  const draw = (now: number) => {
    const dt = Math.min(50, now - last) / 1000; last = now;
    g.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.45, R = Math.max(w, h) * 0.6;
    for (const s of stars) {
      if (!reduced) { s.z -= dt * 0.035; s.t += dt * (1.2 + s.s); if (s.z <= 0.02) { s.z = 1; s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; } }
      const k = 0.35 / s.z, x = cx + s.x * R * k * 0.55, y = cy + s.y * R * k * 0.55;
      if (x < -4 || x > w + 4 || y < -4 || y > h + 4) continue;
      const a = Math.min(1, (1 - s.z) * 1.6) * (0.55 + 0.45 * Math.sin(s.t));
      const r = s.s * (0.5 + (1 - s.z) * 0.9);
      g.fillStyle = `rgba(${s.c},${a.toFixed(3)})`; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
      if (r > 1.5 && a > 0.7) { g.fillStyle = `rgba(${s.c},${(a * 0.12).toFixed(3)})`; g.beginPath(); g.arc(x, y, r * 3.2, 0, 6.283); g.fill(); }
    }
    if (!reduced && now > nextShoot && !shoot) { const fromLeft = Math.random() < 0.5; shoot = { x: fromLeft ? w * (0.05 + Math.random() * 0.3) : w * (0.65 + Math.random() * 0.3), y: h * (0.08 + Math.random() * 0.25), vx: (fromLeft ? 1 : -1) * w * 0.9, vy: h * 0.32, life: 0 }; nextShoot = now + 2600 + Math.random() * 2200; }
    if (shoot) {
      shoot.life += dt; const p = shoot.life / 0.75, x = shoot.x + shoot.vx * shoot.life, y = shoot.y + shoot.vy * shoot.life;
      const tail = 0.12, grad = g.createLinearGradient(x, y, x - shoot.vx * tail, y - shoot.vy * tail);
      const al = Math.sin(Math.min(1, p) * Math.PI) * 0.85;
      grad.addColorStop(0, `rgba(236,246,255,${al.toFixed(3)})`); grad.addColorStop(1, "rgba(150,215,255,0)");
      g.strokeStyle = grad; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x - shoot.vx * tail, y - shoot.vy * tail); g.stroke();
      if (p >= 1) shoot = null;
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); removeEventListener("resize", fit); };
}

function runIntro(): Promise<void> {
  const loader = $("[data-loader]");
  if (!loader || !root.classList.contains("show-intro")) { loader?.remove(); return Promise.resolve(); }
  return new Promise(async (resolve) => {
    loader.hidden = false;
    document.body.classList.add("is-loading");
    lenis?.stop();

    const spectrum = $$("[data-loader-spectrum] span", loader);
    const countEl = $("[data-loader-count]", loader)!;
    const brandLogo = $("[data-brand-logo]")!;
    const canvas = $<HTMLCanvasElement>("[data-intro-canvas]", loader)!;
    const chars = $$("[data-intro-society] span", loader);
    const tagline = $("[data-intro-tagline]", loader)!;
    const stopStars = startStars($<HTMLCanvasElement>("[data-intro-stars]", loader));
    const counter = { v: 0 };
    const setCount = () => { countEl.firstChild!.textContent = String(Math.round(counter.v)).padStart(2, "0"); };

    const spec = reduced ? gsap.set(spectrum, { scaleY: 0.25, opacity: 0.18 }) as unknown as gsap.core.Tween : gsap.to(spectrum, {
      scaleY: () => 0.1 + Math.random() * 0.9, opacity: 0.2, duration: 0.35, ease: "sine.inOut",
      stagger: { each: 0.015, from: "random", repeat: -1, yoyo: true, repeatRefresh: true },
    });
    // creep the counter while the 3D chunk loads
    const creep = gsap.to(counter, { v: 12, duration: 1.2, ease: "power1.out", onUpdate: setCount });

    let tl: gsap.core.Timeline | null = null;
    let done = false;
    let cleanup: (() => void) | null = null;

    const finish = (fromRect?: () => DOMRect | { left: number; top: number; width: number; height: number }, moving?: HTMLElement) => {
      if (done) return; done = true;
      spec.kill(); creep.kill();
      const b = brandLogo.getBoundingClientRect();
      const exit = gsap.timeline({
        onComplete: () => {
          cleanup?.(); stopStars(); loader.remove(); document.body.classList.remove("is-loading");
          root.classList.remove("show-intro"); lenis?.start(); resolve();
        },
      });
      exit.to([".loader__top", ".loader__bottom", "[data-intro-caption]"], { opacity: 0, duration: 0.35 }, 0)
        .to(spectrum, { scaleY: 0, duration: 0.5, ease: "expo.in", stagger: { each: 0.004, from: "center" } }, 0);
      if (fromRect && moving && !reduced) {
        const a = fromRect();
        const s = Math.max(0.04, b.width / a.width);
        // map the letters' on-screen box onto the header logo
        exit.to(moving, { x: b.left - a.left * s, y: b.top + (b.height - a.height * s) / 2 - a.top * s, scale: s, duration: 0.85, ease: "expo.inOut" }, 0.05)
          .to(moving, { opacity: 0, duration: 0.2 }, 0.75);
      }
      if (reduced && moving) exit.to(moving, { opacity: 0, duration: 0.5 }, 0.1);
      exit.to(loader, { backgroundColor: "rgba(255,255,255,0)", duration: 0.5, ease: "power2.out" }, 0.35)
        .to(loader, { "--grid-o": 0, opacity: 0, duration: 0.45 }, 0.45)
        .fromTo(brandLogo, { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.55, ease: "back.out(2)" }, 0.75);
    };

    $("[data-loader-skip]", loader)?.addEventListener("click", () => { if (tl) tl.progress(1); else finish(); });

    // ---- try the 3D version -------------------------------------------------
    let intro: import("./intro3d").Intro3D | null = null;
    try {
      const mod = await Promise.race([
        import("./intro3d"),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 4000)),
      ]);
      await waitFonts(600);
      intro = mod.createIntro3D(canvas);
    } catch (err) {
      console.warn("3D intro unavailable, using flat intro.", err);
    }
    if (done) { intro?.dispose(); return; }

    if (intro) {
      const I = intro;
      cleanup = () => I.dispose();
      const letters = [...I.ieee, ...I.vts];
      if (reduced) {
        // Reduce motion: nothing flies or spins — the letters simply fade in, one by one.
        letters.forEach((m) => {
          const mat = m.material as any; mat.transparent = true; mat.opacity = 0;
        });
        I.group.rotation.set(0.04, 0.1, 0);
        await whenOnScreen();
        if (done) return;
        creep.kill();
        tl = gsap.timeline({ onComplete: () => finish(() => I.screenRect(), canvas) });
        tl.to(counter, { v: 100, duration: 3.6, ease: "none", onUpdate: setCount }, 0);
        letters.forEach((m, i) => tl!.to(m.material as any, { opacity: 1, duration: 0.5, ease: "none" }, 0.2 + i * 0.3));
        tl.to(chars, { opacity: 1, duration: 0.6, ease: "none" }, 2.4)
          .to(tagline, { opacity: 1, duration: 0.6, ease: "none" }, 2.9)
          .to({}, { duration: 0.6 });
        return;
      }
      letters.forEach((m, i) => {
        const h = m.userData.home;
        m.position.set(h.x + (Math.random() - 0.5) * 6, h.y + (Math.random() - 0.5) * 5, h.z + 22 + Math.random() * 6);
        m.rotation.set((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 2);
        m.scale.setScalar(0.0001);
      });
      I.group.rotation.set(0.12, -0.55, 0);
      await whenOnScreen();
      if (done) return;
      creep.kill();

      tl = gsap.timeline({ onComplete: () => finish(() => I.screenRect(), canvas) });
      tl.to(counter, { v: 100, duration: 3.9, ease: "power1.inOut", onUpdate: setCount }, 0)
        .to(I.group.rotation, { x: 0.02, y: 0.16, duration: 4.2, ease: "power2.out" }, 0);

      const pulse = (at: number, big: boolean) => {
        const r = I.rings[Math.floor(Math.random() * I.rings.length)];
        tl!.fromTo(r.scale, { x: big ? 1.2 : 0.6, y: big ? 1.2 : 0.6 }, { x: big ? 6 : 3, y: big ? 6 : 3, duration: 1.1, ease: "expo.out", immediateRender: false }, at)
          .fromTo(r.material as any, { opacity: big ? 0.55 : 0.35 }, { opacity: 0, duration: 1.1, ease: "power2.out", immediateRender: false }, at);
      };
      const land = (m: any, at: number, big: boolean) => {
        const h = m.userData.home, s = m.userData.s;
        tl!.to(m.position, { x: h.x, y: h.y, z: h.z, duration: big ? 0.9 : 0.7, ease: "expo.out" }, at)
          .to(m.rotation, { x: 0, y: 0, z: 0, duration: big ? 1.0 : 0.8, ease: "back.out(1.4)" }, at)
          .to(m.scale, { x: s, y: s, z: s, duration: big ? 0.6 : 0.45, ease: "back.out(2.2)" }, at);
        pulse(at + (big ? 0.35 : 0.25), big);
      };
      I.ieee.forEach((m, i) => land(m, 0.2 + i * 0.17, false));
      I.vts.forEach((m, i) => land(m, 1.0 + i * 0.3, true));

      tl.to((I.streaks.material as any), { opacity: 0.55, duration: 0.4 }, 0.9)
        .fromTo(I.streaks.position, { x: 18 }, { x: -18, duration: 2.6, ease: "power2.inOut" }, 0.9)
        .to((I.streaks.material as any), { opacity: 0, duration: 0.6 }, 3.0)
        // the society name types in, letter by letter
        .to(chars, { opacity: 1, duration: 0.05, stagger: 0.035, ease: "none" }, 2.0)
        .fromTo(tagline, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: "expo.out" }, 3.05)
        // a light glint sweeps across the letters
        .fromTo(I.glint.position, { x: -12 }, { x: 12, duration: 1.4, ease: "power2.inOut" }, 2.6)
        .fromTo(I.glint, { intensity: 0 }, { intensity: 160, duration: 0.5, yoyo: true, repeat: 1, ease: "sine.inOut" }, 2.8)
        .to({}, { duration: 0.35 });
    } else {
      // flat fallback: bars weave the VTS letters
      await whenOnScreen();
      if (done) return;
      const mark = $("[data-loader-mark]", loader)!;
      mark.hidden = false; canvas.remove();
      const weaves = $$<SVGRectElement>(".weave", loader);
      weaves.forEach((r, i) => gsap.set(r, { attr: i % 2 ? { y: 0, height: 0 } : { y: 260, height: 0 } }));
      tl = gsap.timeline({ onComplete: () => finish(() => mark.getBoundingClientRect(), mark) });
      tl.to(counter, { v: 100, duration: 2.6, ease: "power2.inOut", onUpdate: setCount }, 0)
        .to(weaves, { attr: ((i: number) => (i % 2 ? { height: 260 } : { y: 0, height: 260 })) as any, duration: 0.9, ease: "expo.out", stagger: { each: 0.035, from: "random" } }, 0.2)
        .to(chars, { opacity: 1, duration: 0.05, stagger: 0.035, ease: "none" }, 1.4)
        .fromTo(tagline, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: "expo.out" }, 2.4)
        .to({}, { duration: 0.4 });
    }
  });
}

/* ------------------------------------------------------------------ */
/* Hero                                                               */
/* ------------------------------------------------------------------ */
let heroScene: HeroScene | null = null;
let heroProgress = 0;
const heroCanvas = $<HTMLCanvasElement>("[data-hero-canvas]");

async function initHero3D() {
  if (!heroCanvas) return;
  try {
    const lowPower = (navigator.hardwareConcurrency || 4) <= 4 || window.innerWidth < 760;
    const { createHeroScene } = await import("./hero3d");
    heroScene = createHeroScene(heroCanvas, { lowPower, staticFrame: reduced });
    heroScene.setProgress(heroProgress);
    if (reduced) setPauseUI(true);
  } catch (err) {
    console.warn("3D hero unavailable, showing static background.", err);
    heroCanvas.remove();
    $("[data-hero-pause]")?.remove();
  }
}
const pauseBtn = $<HTMLButtonElement>("[data-hero-pause]");
function setPauseUI(p: boolean) {
  if (!pauseBtn) return;
  pauseBtn.setAttribute("aria-pressed", String(p));
  $("[data-hero-pause-label]", pauseBtn)!.textContent = p ? "Play motion" : "Pause motion";
  $(".bars", pauseBtn)?.classList.toggle("is-live", !p);
}
pauseBtn?.addEventListener("click", () => {
  const p = pauseBtn.getAttribute("aria-pressed") !== "true";
  setPauseUI(p); heroScene?.setPaused(p);
});
if (finePointer) window.addEventListener("pointermove", (e) => {
  heroScene?.setPointer((e.clientX / window.innerWidth - 0.5) * 2, (e.clientY / window.innerHeight - 0.5) * 2);
}, { passive: true });

function heroIntro() {
  const lines = $$("[data-hero-title] .split-line > span");
  const ins = $$("[data-hero-in]");
  if (reduced) return;
  gsap.timeline()
    .from(lines, { yPercent: 110, duration: 1.3, ease: "expo.out", stagger: 0.09 })
    .from(ins, { y: 24, opacity: 0, duration: 1, ease: "expo.out", stagger: 0.08 }, 0.35)
    .from(header, { y: -20, opacity: 0, duration: 0.8, ease: "expo.out" }, 0.2)
    .from(heroCanvas, { opacity: 0, duration: 1.6, ease: "power2.out" }, 0);
}

const mm = gsap.matchMedia();

mm.add({ desktop: "(min-width: 761px)", mobile: "(max-width: 760px)", reduce: "(prefers-reduced-motion: reduce)" }, (ctx) => {
  const { desktop, reduce } = ctx.conditions as Record<string, boolean>;
  const hero = $("[data-hero]")!;
  if (desktop && !reduce) {
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: hero, start: "top top", end: "+=110%", pin: true, scrub: true,
        onUpdate: (self) => { heroProgress = self.progress; heroScene?.setProgress(self.progress); },
      },
    });
    tl.to(".hero__title", { yPercent: -18, opacity: 0, ease: "none" }, 0)
      .to(".hero__foot", { y: -40, opacity: 0, ease: "none" }, 0)
      .to(".hero__veil", { opacity: 0, ease: "none" }, 0);
  } else {
    ScrollTrigger.create({
      trigger: hero, start: "top top", end: "bottom top",
      onUpdate: (self) => { heroProgress = self.progress; heroScene?.setProgress(self.progress); },
    });
  }
});

/* ------------------------------------------------------------------ */
/* Headline line reveals + generic reveals                            */
/* ------------------------------------------------------------------ */
function initReveals() {
  if (reduced) return;
  $$("[data-split]").forEach((el) => {
    SplitText.create(el, {
      type: "lines", mask: "lines", autoSplit: true,
      onSplit: (self) => gsap.from(self.lines, {
        yPercent: 110, duration: 1.2, ease: "expo.out", stagger: 0.08,
        scrollTrigger: { trigger: el, start: "top 86%", once: true },
      }),
    });
  });
  ScrollTrigger.batch("[data-reveal]", {
    start: "top 90%", once: true,
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1.1, ease: "expo.out", stagger: 0.08, overwrite: true }),
  });
}

/* ------------------------------------------------------------------ */
/* Manifesto read-along                                               */
/* ------------------------------------------------------------------ */
function initManifesto() {
  const p = $("[data-manifesto]");
  if (!p) return;
  const words = $$(".w", p);
  if (reduced) { words.forEach((w) => w.classList.add("is-lit")); return; }
  let lit = -1;
  ScrollTrigger.create({
    trigger: p, start: "top 78%", end: "bottom 42%", scrub: true,
    onUpdate: (self) => {
      const n = Math.round(self.progress * words.length);
      if (n === lit) return;
      words.forEach((w, i) => w.classList.toggle("is-lit", i < n));
      lit = n;
    },
  });
}

/* ------------------------------------------------------------------ */
/* Stats: draw the circle, count the number                           */
/* ------------------------------------------------------------------ */
function initStats() {
  $$(".stat").forEach((stat) => {
    const arc = $<SVGCircleElement>(".stat__arc", stat)!;
    const num = $("[data-count]", stat)!;
    const target = Number(num.dataset.count), suffix = num.dataset.suffix || "";
    if (reduced) { arc.style.strokeDashoffset = "0"; return; }
    const from = target > 1000 ? target - 60 : 0;
    const o = { v: from };
    ScrollTrigger.create({
      trigger: stat, start: "top 88%", once: true,
      onEnter: () => {
        gsap.to(arc, { strokeDashoffset: 0, duration: 1.8, ease: "expo.inOut" });
        gsap.to(o, { v: target, duration: 1.8, ease: "expo.out", onUpdate: () => { num.textContent = Math.round(o.v) + suffix; } });
      },
    });
  });
}

/* ------------------------------------------------------------------ */
/* Focus: pinned horizontal track                                     */
/* ------------------------------------------------------------------ */
mm.add("(min-width: 901px) and (prefers-reduced-motion: no-preference)", () => {
  const pin = $("[data-focus-pin]")!;
  const track = $("[data-focus-track]")!;
  const bars = $$("[data-focus-progress] i");
  const dist = () => Math.max(0, track.scrollWidth - document.documentElement.clientWidth);
  gsap.to(track, {
    x: () => -dist(), ease: "none",
    scrollTrigger: {
      trigger: pin, start: "top top", end: () => "+=" + dist(), pin: true, scrub: 0.6, invalidateOnRefresh: true,
      onUpdate: (self) => { const n = Math.round(self.progress * bars.length); bars.forEach((b, i) => b.classList.toggle("on", i < n)); },
    },
  });
});
function initFocusIcons() {
  if (reduced) return;
  $$("[data-focus-card] svg").forEach((svg) => {
    const shapes = $$<SVGGeometryElement>("path, circle, line, rect, polyline", svg);
    shapes.forEach((s) => { const L = (s.getTotalLength?.() || 200) + 2; s.style.strokeDasharray = `${L}`; s.style.strokeDashoffset = `${L}`; });
    ScrollTrigger.create({
      trigger: window.innerWidth > 900 ? svg.closest("section")! : svg, start: window.innerWidth > 900 ? "top 60%" : "top 88%", once: true,
      onEnter: () => gsap.to(shapes, { strokeDashoffset: 0, duration: 1.6, ease: "expo.inOut", stagger: 0.05 }),
    });
  });
}

/* ------------------------------------------------------------------ */
/* Signal edges between sections                                      */
/* ------------------------------------------------------------------ */
function initSignalEdges() {
  if (reduced) return;
  $$("[data-signal-edge]").forEach((edge) => {
    const spans = $$("span", edge);
    const hs = spans.map((s) => Number(s.dataset.h));
    const flip = edge.dataset.flip === "1";
    gsap.fromTo(spans,
      { scaleY: (i: number) => (flip ? 1 : hs[i]) },
      {
        scaleY: (i: number) => (flip ? hs[i] * 0.6 : 1), ease: "none",
        stagger: { each: 0.008, from: "random" },
        scrollTrigger: { trigger: edge, start: flip ? "top 75%" : "top bottom", end: flip ? "bottom top" : "bottom 55%", scrub: true },
      });
  });
}

/* ------------------------------------------------------------------ */
/* Team: rows by role, joined by signal lines                         */
/* ------------------------------------------------------------------ */
// cards[i] is always team member i (team.json order), whatever row it sits in
const cards = $$("[data-card]").sort((a, b) => Number((a as HTMLElement).dataset.index) - Number((b as HTMLElement).dataset.index));
const tiersEl = $("[data-tiers]");

function drawTierLines() {
  if (!tiersEl) return { routes: [] as { x: number; y: number }[][] };
  const path = $<SVGPathElement>("[data-tier-path]", tiersEl)!;
  const box = tiersEl.getBoundingClientRect();
  const rows = $$("[data-tier]", tiersEl).map((t) => {
    const cs = $$(".card", t).map((c) => c.getBoundingClientRect());
    return {
      cx: cs.map((r) => r.left + r.width / 2 - box.left),
      top: Math.min(...cs.map((r) => r.top)) - box.top,
      bottom: Math.max(...cs.map((r) => r.bottom)) - box.top,
      label: $("[data-tier-label]", t)!.getBoundingClientRect(),
    };
  });
  let d = "";
  const routes: { x: number; y: number }[][] = [];
  for (let k = 0; k < rows.length - 1; k++) {
    const A = rows[k], B = rows[k + 1];
    const from = (Math.min(...A.cx) + Math.max(...A.cx)) / 2;
    const mid = B.label.top - box.top + B.label.height / 2;           // the bus runs through the next row's label
    const minX = Math.min(...B.cx, from), maxX = Math.max(...B.cx, from);
    d += `M${from},${A.bottom} V${mid} M${minX},${mid} H${maxX} `;
    B.cx.forEach((x) => {
      d += `M${x},${mid} V${B.top} `;
      routes.push([{ x: from, y: A.bottom }, { x: from, y: mid }, { x, y: mid }, { x, y: B.top }]);
    });
  }
  path.setAttribute("d", d.trim());
  return { routes };
}

function initTeamTiers() {
  if (!tiersEl) return;
  const path = $<SVGPathElement>("[data-tier-path]", tiersEl)!;
  const pulses = $<SVGGElement>("[data-tier-pulses]", tiersEl)!;
  let pulseTweens: gsap.core.Timeline[] = [];
  const setup = () => {
    const { routes } = drawTierLines();
    pulseTweens.forEach((t) => t.kill()); pulseTweens = [];
    pulses.replaceChildren();
    if (reduced || window.innerWidth <= 900) return;
    // signal pulses travelling from row to row
    routes.forEach((r, i) => {
      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("r", "3"); c.setAttribute("cx", "0"); c.setAttribute("cy", "0"); c.style.opacity = "0";
      pulses.appendChild(c);
      const len = r.slice(1).reduce((acc, p, j) => acc + Math.hypot(p.x - r[j].x, p.y - r[j].y), 0) || 1;
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.6 + (i % 3) * 0.7, delay: 1.2 + i * 0.35, paused: true });
      tl.set(c, { attr: { cx: r[0].x, cy: r[0].y }, opacity: 1 });
      r.slice(1).forEach((p, j) => {
        const seg = Math.hypot(p.x - r[j].x, p.y - r[j].y);
        tl.to(c, { attr: { cx: p.x, cy: p.y }, duration: Math.max(0.05, (seg / len) * 1.6), ease: "none" });
      });
      tl.to(c, { opacity: 0, duration: 0.25 });
      pulseTweens.push(tl);
    });
    if (linesDrawn) pulseTweens.forEach((t) => t.play());
  };
  let linesDrawn = reduced;
  setup();
  window.addEventListener("resize", () => { clearTimeout((setup as any)._t); (setup as any)._t = setTimeout(setup, 200); });
  ScrollTrigger.addEventListener("refresh", setup);

  if (reduced) return;
  // lines draw themselves in, then the pulses start
  const L = () => path.getTotalLength() || 1;
  gsap.set(path, { strokeDasharray: L(), strokeDashoffset: L() });
  ScrollTrigger.create({
    trigger: tiersEl, start: "top 70%", once: true,
    onEnter: () => gsap.to(path, {
      strokeDashoffset: 0, duration: 2.2, ease: "power2.inOut",
      onStart: () => gsap.set(path, { strokeDasharray: L() }),
      onComplete: () => { gsap.set(path, { clearProps: "strokeDasharray,strokeDashoffset" }); linesDrawn = true; pulseTweens.forEach((t) => t.play()); },
    }),
  });
  // each row rises into place, cards tilting up like they're being dealt onto the table
  $$("[data-tier]", tiersEl).forEach((tier, k) => {
    const row = $$(".card", tier);
    const label = $("[data-tier-label]", tier);
    gsap.set(row, { transformPerspective: 900, transformOrigin: "50% 100%" });
    gsap.timeline({ scrollTrigger: { trigger: tier, start: "top 85%", once: true }, delay: k === 0 ? 0 : 0.1 })
      .from(label, { y: 14, opacity: 0, duration: 0.7, ease: "expo.out" })
      .from(row, { y: 80, rotationX: -32, opacity: 0, duration: 1.1, ease: "expo.out", stagger: { each: 0.09, from: "center" } }, 0.1);
  });
}

// tilt + glare (fine pointer only)
if (finePointer && !reduced) {
  cards.forEach((card) => {
    const tilt = $("[data-card-tilt]", card)!;
    const glare = $(".card__glare", card);
    card.addEventListener("pointermove", (e) => {
      if (card.classList.contains("is-open")) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      const base = Number((card as HTMLElement).dataset.baseRot || 0);
      gsap.to(tilt, { rotationX: (0.5 - y) * 14, rotationY: (x - 0.5) * 16, rotation: -base, y: -34, scale: 1.06, duration: 0.5, ease: "power3.out", transformPerspective: 900 });
      glare?.style.setProperty("--gx", `${x * 100}%`); glare?.style.setProperty("--gy", `${y * 100}%`);
    });
    card.addEventListener("pointerleave", () => {
      gsap.to(tilt, { rotationX: 0, rotationY: 0, rotation: 0, y: 0, scale: 1, duration: 0.8, ease: "elastic.out(1, 0.6)" });
    });
  });
}

// open a card: it flies up into a large, flippable profile
type Member = { name: string; role: string; photo: string | null; linkedin?: string; bio?: string; details?: [string, string][]; interests?: string[]; ripple?: boolean; portfolio?: string; email?: string; phone?: string; initials: string };
const team: Member[] = JSON.parse($("#team-data")?.textContent || "[]");
const profile = $("[data-profile]")!;
const pCard = $("[data-profile-card]")!;
const pFlip = $("[data-profile-flip]")!;
const pFlipBtn = $<HTMLButtonElement>("[data-profile-flipbtn]")!;
const pBackdrop = $(".profile__backdrop")!;
const pControls = $(".profile__controls")!;
const pClose = $(".profile__close")!;
let current = -1, opener: HTMLElement | null = null, animating = false;

let profileRipple: import("./ripple").Ripple | null = null;
function fillProfile(i: number) {
  const m = team[i];
  const photo = $("[data-p-photo]", profile)!;
  profileRipple?.dispose(); profileRipple = null;
  photo.replaceChildren();
  if (m.photo) {
    const img = document.createElement("img"); img.src = m.photo; img.alt = `Portrait of ${m.name}`; img.width = 720; img.height = 900; photo.append(img);
  } else {
    const slot = document.createElement("span"); slot.className = "card__slot";
    const ini = document.createElement("span"); ini.className = "card__initials"; ini.textContent = m.initials;
    const lab = document.createElement("span"); lab.className = "card__slot-label mono"; lab.textContent = "Portrait · coming soon";
    slot.append(ini, lab); photo.append(slot);
  }
  if (m.ripple && m.photo) {
    const src = m.photo, want = i;
    import("./ripple").then(({ createRipple }) => {
      if (current !== want || profile.hidden || profileRipple) return;
      try { profileRipple = createRipple(photo, src, { gentle: reduced }); } catch (err) { console.warn("Ripple unavailable", err); }
    });
  }
  const idx = `${String(i + 1).padStart(2, "0")}/${String(team.length).padStart(2, "0")}`;
  $("[data-p-role]", profile)!.textContent = m.role;
  $("[data-p-role2]", profile)!.textContent = m.role;
  $("[data-p-index]", profile)!.textContent = idx;
  $("[data-p-name]", profile)!.textContent = m.name;
  $("[data-p-name2]", profile)!.textContent = m.name;
  $("[data-profile-count]", profile)!.textContent = idx.replace("/", " / ");
  $("[data-p-bio]", profile)!.textContent = m.bio || "";
  const facts = $("[data-p-facts]", profile)!; facts.replaceChildren();
  for (const [k, v] of m.details || []) {
    if (!v) continue;
    const row = document.createElement("div");
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    row.append(dt, dd); facts.append(row);
  }
  const tags = $("[data-p-tags]", profile)!; tags.replaceChildren();
  (m.interests || []).forEach((t) => { const s = document.createElement("span"); s.className = "tag mono"; s.textContent = t; tags.append(s); });
  const li = $<HTMLAnchorElement>("[data-p-li]", profile)!;
  li.hidden = !m.linkedin; if (m.linkedin) li.href = m.linkedin;
  const pf = $<HTMLAnchorElement>("[data-p-pf]", profile)!;
  pf.hidden = !m.portfolio; if (m.portfolio) pf.href = m.portfolio;
  const mail = $<HTMLAnchorElement>("[data-p-mail]", profile)!;
  mail.hidden = !m.email;
  if (m.email) {
    // Laptops often have no mail app set up, so mailto: does nothing there; open Gmail's compose window instead.
    // Phones hand mailto: to their mail app.
    const touch = matchMedia("(hover: none), (pointer: coarse)").matches;
    mail.href = touch ? `mailto:${m.email}` : `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(m.email)}`;
    if (touch) { mail.removeAttribute("target"); mail.removeAttribute("rel"); } else { mail.target = "_blank"; mail.rel = "noopener noreferrer"; }
    mail.title = m.email; mail.dataset.email = m.email;
    mail.setAttribute("aria-label", `Email ${m.name} (${m.email})`);
    $("[data-p-mail-label]", mail)!.textContent = "Email";
  }
  const tel = $<HTMLAnchorElement>("[data-p-tel]", profile)!;
  tel.hidden = !m.phone;
  if (m.phone) {
    const d = m.phone.replace(/[^\d+]/g, "");
    tel.href = `tel:${d}`;
    // +91 91827 09036
    $("[data-p-tel-num]", tel)!.textContent = d.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
    tel.setAttribute("aria-label", `Call ${m.name}`);
  }
  setFlipped(false, true);
}
function setFlipped(on: boolean, instant = false) {
  if (instant) { pFlip.style.transition = "none"; requestAnimationFrame(() => (pFlip.style.transition = "")); }
  pCard.classList.toggle("is-flipped", on);
  pFlipBtn.setAttribute("aria-pressed", String(on));
  $("[data-pface-back]", profile)!.setAttribute("aria-hidden", String(!on));
  $("[data-pface-front]", profile)!.setAttribute("aria-hidden", String(on));
  $$<HTMLAnchorElement>("[data-p-li], [data-p-pf], [data-p-mail], [data-p-tel]", profile).forEach((a) => (a.tabIndex = on ? 0 : -1));
}
const toggleFlip = () => setFlipped(!pCard.classList.contains("is-flipped"));

function deckCardRect(i: number) {
  const c = cards[i] as HTMLElement;
  const r = $("[data-card-tilt]", c)!.getBoundingClientRect();
  const rot = Number(gsap.getProperty(c, "rotation")) || 0;
  return { r, rot, visible: r.bottom > 0 && r.top < innerHeight };
}
function flyFrom(i: number) {
  const { r, rot, visible } = deckCardRect(i);
  gsap.set(pCard, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 });
  const t = pCard.getBoundingClientRect();
  if (!visible) return { x: 0, y: 60, scale: 0.85, rotation: 0, opacity: 0 };
  // the deck card is rotated, so its bounding box is a little wider than the card itself
  const w = r.width / (Math.abs(Math.cos(rot * Math.PI / 180)) + Math.abs(Math.sin(rot * Math.PI / 180)) / 0.72);
  return { x: r.left + r.width / 2 - (t.left + t.width / 2), y: r.top + r.height / 2 - (t.top + t.height / 2), scale: w / t.width, rotation: rot, opacity: 1 };
}

function openProfile(i: number, from: HTMLElement) {
  if (animating) return;
  animating = true; current = i; opener = from;
  fillProfile(i);
  profile.hidden = false;
  lenis?.stop(); document.body.style.overflow = "hidden";
  const start = flyFrom(i);
  cards[i].classList.add("is-open");
  const d = reduced ? 0 : 1;
  gsap.timeline({ onComplete: () => { animating = false; pFlip.focus({ preventScroll: true }); } })
    .fromTo(pBackdrop, { opacity: 0 }, { opacity: 1, duration: 0.5 * d }, 0)
    .fromTo(pCard, start, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, duration: 0.95 * d, ease: "expo.inOut" }, 0)
    .fromTo([pControls, pClose], { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.6 * d, ease: "expo.out", stagger: 0.06 }, 0.55 * d);
}
function closeProfile() {
  if (animating || profile.hidden) return;
  animating = true;
  const i = current;
  const d = reduced ? 0 : 1;
  const finishClose = () => {
    gsap.set(pCard, { clearProps: "transform,opacity" });
    cards.forEach((c) => c.classList.remove("is-open"));
    profile.hidden = true; animating = false;
    profileRipple?.dispose(); profileRipple = null;
    lenis?.start(); document.body.style.overflow = "";
    opener?.focus({ preventScroll: true });
  };
  setFlipped(false);
  const target = flyFrom(i);
  gsap.set(pCard, { x: 0, y: 0, scale: 1, rotation: 0 });
  gsap.timeline({ onComplete: finishClose })
    .to([pControls, pClose], { opacity: 0, duration: 0.25 * d }, 0)
    .to(pCard, { ...target, duration: 0.8 * d, ease: "expo.inOut" }, pCard.classList.contains("is-flipped") ? 0.3 * d : 0.05 * d)
    .to(pBackdrop, { opacity: 0, duration: 0.5 * d }, 0.3 * d);
}
function stepProfile(dir: 1 | -1) {
  if (animating) return;
  animating = true;
  const next = (current + dir + team.length) % team.length;
  const d = reduced ? 0 : 1;
  gsap.timeline({ onComplete: () => { animating = false; } })
    .to(pCard, { x: -dir * 140, rotation: -dir * 8, opacity: 0, duration: 0.32 * d, ease: "power2.in" })
    .add(() => {
      cards[current].classList.remove("is-open"); current = next; cards[current].classList.add("is-open");
      opener = $("[data-card-open]", cards[current]); fillProfile(current);
    })
    .fromTo(pCard, { x: dir * 140, rotation: dir * 8, opacity: 0 }, { x: 0, rotation: 0, opacity: 1, duration: 0.55 * d, ease: "expo.out" });
}

$$("[data-card-open]").forEach((btn) => {
  const i = Number(btn.closest<HTMLElement>("[data-card]")!.dataset.index);
  btn.addEventListener("click", () => openProfile(i, btn));
});
// webmaster signature ripple on the deck card (created on first hover / tap)
$$("[data-ripple]").forEach((el) => {
  let started = false;
  const start = () => {
    if (started) return; started = true;
    import("./ripple").then(({ createRipple }) => {
      try { createRipple(el, el.dataset.ripple!, { gentle: reduced }); } catch (err) { console.warn("Ripple unavailable", err); }
    });
  };
  el.addEventListener("pointerenter", start);
  el.addEventListener("pointerdown", start);
  // warm it up shortly after the team section comes into view, so the first hover already ripples
  ScrollTrigger.create({ trigger: el, start: "top bottom", once: true, onEnter: () => setTimeout(start, 600) });
});

pFlip.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (t.closest("a") || t.closest(".has-ripple")) return; // the rippling photo is for playing with; use the Flip button
  toggleFlip();
});
pFlipBtn.addEventListener("click", toggleFlip);
// clicking Email also copies the address, in case no mail app or Gmail opens
$("[data-p-mail]", profile)!.addEventListener("click", (e) => {
  const a = e.currentTarget as HTMLAnchorElement;
  const addr = a.dataset.email; if (!addr) return;
  navigator.clipboard?.writeText(addr).then(() => {
    const label = $("[data-p-mail-label]", a)!;
    label.textContent = "Copied ✓";
    setTimeout(() => (label.textContent = "Email"), 2200);
  }).catch(() => {});
});
$$("[data-profile-close]", profile).forEach((el) => el.addEventListener("click", closeProfile));
$("[data-profile-prev]", profile)!.addEventListener("click", () => stepProfile(-1));
$("[data-profile-next]", profile)!.addEventListener("click", () => stepProfile(1));
profile.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { e.preventDefault(); closeProfile(); }
  else if (e.key === "ArrowRight") stepProfile(1);
  else if (e.key === "ArrowLeft") stepProfile(-1);
  else if ((e.key === "Enter" || e.key === " " || e.key.toLowerCase() === "f") && (e.target === pFlip)) { e.preventDefault(); toggleFlip(); }
  else if (e.key === "Tab") {
    // keep focus inside the dialog
    const f = $$<HTMLElement>("button, a[href]:not([hidden]), [tabindex='0'], [data-profile-flip]", profile).filter((el) => el.tabIndex >= 0 && el.offsetParent !== null);
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

/* ------------------------------------------------------------------ */
/* FAQ accordion                                                      */
/* ------------------------------------------------------------------ */
function initFaq() {
  const items = $$("[data-faq-item]");
  const set = (item: HTMLElement, open: boolean) => {
    const btn = $<HTMLButtonElement>(".faq__q", item)!;
    const panel = $(".faq__a", item)!;
    item.classList.toggle("is-open", open);
    btn.setAttribute("aria-expanded", String(open));
    gsap.to(panel, { height: open ? "auto" : 0, duration: reduced ? 0 : 0.6, ease: "expo.inOut", onComplete: () => ScrollTrigger.refresh() });
  };
  items.forEach((item) => {
    $(".faq__q", item)!.addEventListener("click", () => {
      const open = !item.classList.contains("is-open");
      items.forEach((o) => o !== item && o.classList.contains("is-open") && set(o, false));
      set(item, open);
    });
  });
}

/* ------------------------------------------------------------------ */
/* Gallery: drag with inertia + inner parallax                        */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* Events: upcoming/past switch, type filters, search, ticket cards     */
/* ------------------------------------------------------------------ */
function initEvents() {
  const secEl = $("[data-events]");
  if (!secEl) return;
  const sec: HTMLElement = secEl;
  const D = reduced ? 0 : 1;
  const grid = $("[data-evgrid]", sec)!;
  const cards = $$<HTMLElement>("[data-ev]", sec);
  const pills = $$<HTMLButtonElement>("[data-evtype]", sec);
  const modes = $$<HTMLButtonElement>("[data-evmode]", sec);
  const blob = $("[data-evblob]", sec)!;
  const thumb = $("[data-evthumb]", sec)!;
  const input = $<HTMLInputElement>("[data-evsearch]", sec)!;
  const empty = $("[data-evempty]", sec)!;
  const shownEl = $("[data-evshown]", sec)!;
  const titles = new Map(cards.map((c) => [c, $("[data-evtitle]", c)!.textContent || ""]));
  let mode: "upcoming" | "past" = "upcoming", type = "All", q = "";

  const startOf = (c: HTMLElement) => +new Date(c.dataset.start!);
  const endOf = (c: HTMLElement) => +new Date(c.dataset.end!);
  const isPast = (c: HTMLElement) => endOf(c) < Date.now();
  const inMode = (c: HTMLElement) => (mode === "past" ? isPast(c) : !isPast(c));
  const matches = (c: HTMLElement) => inMode(c) && (type === "All" || c.dataset.type === type) && (!q || c.dataset.search!.includes(q));

  // a number that rolls to its new value
  const roll = (el: HTMLElement, to: number) => {
    const from = Number(el.textContent) || 0;
    if (from === to) return;
    if (!D) { el.textContent = String(to); return; }
    const o = { v: from };
    gsap.to(o, { v: to, duration: 0.6, ease: "power2.out", onUpdate: () => { el.textContent = String(Math.round(o.v)); } });
    gsap.fromTo(el, { yPercent: to > from ? 40 : -40, opacity: 0.3 }, { yPercent: 0, opacity: 1, duration: 0.5, ease: "expo.out" });
  };

  const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));
  const highlight = (c: HTMLElement) => {
    const t = titles.get(c)!, el = $("[data-evtitle]", c)!;
    if (!q) { el.textContent = t; return; }
    const i = t.toLowerCase().indexOf(q);
    el.innerHTML = i < 0 ? esc(t) : esc(t.slice(0, i)) + "<mark>" + esc(t.slice(i, i + q.length)) + "</mark>" + esc(t.slice(i + q.length));
  };

  // live / completed badges, past styling, countdowns
  const two = (n: number) => String(n).padStart(2, "0");
  function tickCountdowns() {
    const now = Date.now();
    cards.forEach((c) => {
      const s = startOf(c), e = endOf(c);
      const live = now >= s && now <= e, past = now > e;
      $("[data-evlive]", c)!.hidden = !live;
      $("[data-evdone]", c)!.hidden = !past;
      c.classList.toggle("is-past", past);
      const reg = $("[data-evreg]", c);
      if (reg) { const until = reg.dataset.until ? +new Date(reg.dataset.until) : Infinity; reg.hidden = past || now > until; }
      const cal = $("[data-evcal]", c); if (cal) cal.hidden = past;
      const recap = $("[data-evrecap]", c); if (recap) recap.hidden = !past;
      const box = $("[data-evcountdown]", c)!;
      if (past) { box.textContent = ""; return; }
      if (live) { box.innerHTML = "<span>Happening now</span>"; return; }
      let r = Math.max(0, Math.floor((s - now) / 1000));
      const d = Math.floor(r / 86400); r -= d * 86400;
      const h = Math.floor(r / 3600); r -= h * 3600;
      const m = Math.floor(r / 60), sec2 = r - m * 60;
      box.innerHTML = `<span>Starts in</span><b>${d}</b>d<b>${two(h)}</b>h<b>${two(m)}</b>m<b>${two(sec2)}</b>s`;
    });
  }

  const moveBlob = (to: HTMLElement, instant = false) => {
    const wrap = to.parentElement!;
    const x = to.offsetLeft, w = to.offsetWidth;
    if (instant || !D) { gsap.set(blob, { x, width: w }); return; }
    // stretch across to the new pill, then snap to it, like a drop of ink
    const cx = gsap.getProperty(blob, "x") as number, cw = gsap.getProperty(blob, "width") as number;
    const left = Math.min(cx, x), right = Math.max(cx + cw, x + w);
    gsap.timeline()
      .to(blob, { x: left, width: right - left, duration: 0.22, ease: "power2.in" })
      .to(blob, { x, width: w, duration: 0.55, ease: "expo.out" });
    // keep the chosen pill in view when the row scrolls
    const target = Math.max(0, x - wrap.clientWidth / 2 + w / 2);
    wrap.scrollTo({ left: target, behavior: reduced ? "auto" : "smooth" });
  };
  const moveThumb = (to: HTMLElement, instant = false) =>
    gsap.to(thumb, { x: to.offsetLeft - 4, width: to.offsetWidth, duration: instant ? 0 : 0.6 * D, ease: "expo.out" });

  function emptyCopy(anyInMode: boolean) {
    const kicker = $("[data-evempty-kicker]", sec)!, title = $("[data-evempty-title]", sec)!, text = $("[data-evempty-text]", sec)!;
    const clear = $("[data-evclear]", sec)!, notify = $("[data-evempty-notify]", sec)!, scan = $("[data-evscan]", sec)!;
    const filtered = !!q || type !== "All";
    clear.hidden = !filtered;
    notify.hidden = filtered;
    if (filtered && anyInMode) {
      kicker.textContent = "No match";
      title.innerHTML = q ? `Nothing on the radar for <span class="serif">“${esc(q)}”.</span>` : `No ${esc(type.toLowerCase())}s <span class="serif">${mode === "past" ? "yet." : "scheduled."}</span>`;
      text.textContent = "Try another type or a different word — or clear the filters to see everything.";
      scan.textContent = "No signal on this channel";
    } else if (mode === "past") {
      kicker.textContent = "Archive";
      title.innerHTML = filtered ? `No ${esc(type.toLowerCase())}s <span class="serif">yet.</span>` : `The archive starts with <span class="serif">our first event.</span>`;
      text.textContent = "Every workshop, talk and hackathon we run will be kept here — with photos and recaps.";
      scan.textContent = "Waiting for the first signal";
    } else {
      kicker.textContent = "Upcoming";
      title.innerHTML = filtered ? `No ${esc(type.toLowerCase())}s <span class="serif">scheduled.</span>` : `Next transmission:<br /><span class="serif">soon.</span>`;
      text.textContent = "The chapter calendar is being drawn up. The first workshops and talks will land here — follow along so you hear first.";
      scan.textContent = "Scanning for signal";
    }
  }

  let firstRun = true;
  function apply(how: "filter" | "mode" | "init" = "filter") {
    tickCountdowns();
    // counts per type for the current mode
    const counts: Record<string, number> = { All: 0 };
    cards.filter(inMode).forEach((c) => { counts.All++; counts[c.dataset.type!] = (counts[c.dataset.type!] || 0) + 1; });
    pills.forEach((p) => {
      const n = counts[p.dataset.evtype!] || 0;
      roll($("[data-evcount]", p)!, n);
      p.classList.toggle("is-empty", n === 0);
    });
    const show = cards.filter(matches).sort((a, b) => (mode === "past" ? startOf(b) - startOf(a) : startOf(a) - startOf(b)));
    const flipState = Flip.getState(cards);
    const h0 = grid.offsetHeight;
    cards.forEach((c) => { c.hidden = !show.includes(c); highlight(c); });
    show.forEach((c) => grid.append(c));                    // sort order
    grid.classList.toggle("is-empty", show.length === 0);
    roll(shownEl, show.length);
    $("[data-evheading]", sec)!.textContent = mode === "past" ? "Past events & recaps" : "Upcoming events & registrations";
    $("[data-evlabel]", sec)!.textContent = mode === "past" ? (show.length === 1 ? "past event" : "past events") : (show.length === 1 ? "upcoming session" : "upcoming sessions");

    const wasEmpty = !empty.hidden;
    emptyCopy(counts.All > 0);
    empty.hidden = show.length > 0;
    if (!empty.hidden && (!wasEmpty || how !== "filter") && D && !firstRun) {
      gsap.fromTo(empty, { y: 40, opacity: 0, clipPath: "inset(0% 0% 100% 0% round 32px)" }, { y: 0, opacity: 1, clipPath: "inset(0% 0% 0% 0% round 32px)", duration: 0.9, ease: "expo.out", clearProps: "clipPath" });
      gsap.from($$(".evempty__copy > *", sec), { y: 24, opacity: 0, duration: 0.8, ease: "expo.out", stagger: 0.07, delay: 0.1 });
    }
    firstRun = false;
    if (how === "init" || !D) return;
    if (how === "mode") {
      // a deck being turned over: old cards fold away, new ones flip up
      gsap.fromTo(show, { rotationX: -70, y: 50, opacity: 0, transformPerspective: 900, transformOrigin: "50% 0%" },
        { rotationX: 0, y: 0, opacity: 1, duration: 0.9, ease: "expo.out", stagger: 0.07, clearProps: "transform,opacity" });
      return;
    }
    // hold the grid's height while cards move, then ease it to the new size, so the page below doesn't jump
    const h1 = grid.offsetHeight;
    if (h0 && h1) gsap.fromTo(grid, { height: h0 }, { height: h1, duration: 0.7, ease: "expo.out", clearProps: "height" });
    Flip.from(flipState, {
      targets: cards, duration: 0.7, ease: "expo.out", absolute: true, stagger: 0.03, nested: true,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.86, y: 30 }, { opacity: 1, scale: 1, y: 0, duration: 0.7, ease: "expo.out", stagger: 0.05 }),
      onLeave: (els) => gsap.to(els, { opacity: 0, scale: 0.86, duration: 0.35, ease: "power2.in" }),
    });
  }

  pills.forEach((p) => p.addEventListener("click", () => {
    if (p.dataset.evtype === type) return;
    type = p.dataset.evtype!;
    pills.forEach((x) => { const on = x === p; x.classList.toggle("is-on", on); x.setAttribute("aria-selected", String(on)); });
    moveBlob(p);
    apply("filter");
  }));
  modes.forEach((m) => m.addEventListener("click", () => {
    if (m.dataset.evmode === mode) return;
    mode = m.dataset.evmode as "upcoming" | "past";
    modes.forEach((x) => x.setAttribute("aria-selected", String(x === m)));
    moveThumb(m);
    apply("mode");
  }));
  let t: ReturnType<typeof setTimeout> | undefined;
  input.addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(() => { const v = input.value.trim().toLowerCase(); if (v !== q) { q = v; apply("filter"); } }, 160);
  });
  input.addEventListener("keydown", (e) => { if (e.key === "Escape" && input.value) { e.stopPropagation(); input.value = ""; q = ""; apply("filter"); } });
  // "/" jumps to search, like most sites with a search box
  document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.metaKey || e.ctrlKey) return;
    const a = document.activeElement as HTMLElement | null;
    if (a && (a.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return;
    const r = sec.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;
    e.preventDefault(); input.focus();
  });
  $("[data-evclear]", sec)!.addEventListener("click", () => {
    input.value = ""; q = ""; type = "All";
    const all = pills[0];
    pills.forEach((x) => { const on = x === all; x.classList.toggle("is-on", on); x.setAttribute("aria-selected", String(on)); });
    moveBlob(all);
    apply("filter");
  });

  // tilt on hover
  if (finePointer && !reduced) {
    cards.forEach((c) => {
      const tilt = $("[data-evtilt]", c)!;
      c.addEventListener("pointermove", (e) => {
        const r = c.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
        gsap.to(tilt, { rotationY: px * 8, rotationX: -py * 6, y: -6, duration: 0.6, ease: "power3.out" });
      });
      c.addEventListener("pointerleave", () => gsap.to(tilt, { rotationY: 0, rotationX: 0, y: 0, duration: 0.9, ease: "expo.out" }));
    });
  }

  initSpotlight(sec, D);
  initPosterViewer(sec, D);

  apply("init");
  requestAnimationFrame(() => { moveBlob(pills[0], true); moveThumb(modes[0], true); });
  window.addEventListener("resize", () => {
    const on = pills.find((p) => p.classList.contains("is-on")); if (on) moveBlob(on, true);
    const m = modes.find((x) => x.getAttribute("aria-selected") === "true"); if (m) moveThumb(m, true);
  });

  // countdowns tick each second while the section is on screen
  let timer = 0;
  ScrollTrigger.create({
    trigger: sec, start: "top bottom", end: "bottom top",
    onToggle: (st) => { clearInterval(timer); if (st.isActive) { tickCountdowns(); timer = window.setInterval(tickCountdowns, 1000); } },
  });

  // entrance: the bar rises, pills cascade in, cards flip up row by row
  if (!reduced) {
    const bar = $("[data-evbar]", sec)!;
    const visibleCards = cards.filter((c) => !c.hidden);
    gsap.set(visibleCards, { opacity: 0 });
    ScrollTrigger.create({
      trigger: bar, start: "top 85%", once: true,
      onEnter: () => {
        gsap.timeline()
          .from(bar, { y: 40, opacity: 0, clipPath: "inset(0% 50% 0% 50% round 28px)", duration: 1.1, ease: "expo.out", clearProps: "clipPath" })
          .from($$(".evmode__btn, .evpill, .evsearch", bar), { y: 16, opacity: 0, duration: 0.7, ease: "expo.out", stagger: 0.04 }, 0.25)
          .add(() => { const on = pills.find((p) => p.classList.contains("is-on")); if (on) moveBlob(on, true); }, 0.3)
          .fromTo(blob, { scaleX: 0 }, { scaleX: 1, duration: 0.7, ease: "expo.out", transformOrigin: "0% 50%" }, 0.45)
          .from(".evhead > *", { y: 20, opacity: 0, duration: 0.8, ease: "expo.out", stagger: 0.08 }, 0.35)
          .fromTo(visibleCards, { opacity: 0, y: 70, rotationX: -40, transformPerspective: 1000, transformOrigin: "50% 0%" },
            { opacity: 1, y: 0, rotationX: 0, duration: 1.1, ease: "expo.out", stagger: 0.08, clearProps: "transform" }, 0.5);
        if (!empty.hidden) {
          gsap.from(empty, { y: 50, opacity: 0, duration: 1.1, ease: "expo.out", delay: 0.5 });
          gsap.from($$(".evempty__copy > *", sec), { y: 30, opacity: 0, duration: 0.9, ease: "expo.out", stagger: 0.08, delay: 0.65 });
        }
      },
    });
  }
}

/* ------------------------------------------------------------------ */
/* Featured event: poster fan, countdown, live "now" marker, schedule  */
/* ------------------------------------------------------------------ */
function initSpotlight(sec: HTMLElement, D: number) {
  const spotEl = $("[data-evspot]", sec);
  if (!spotEl) return;
  const spot: HTMLElement = spotEl;
  const start = +new Date(spot.dataset.start!), end = +new Date(spot.dataset.end!);
  if (Date.now() > end) { spot.hidden = true; return; }      // over: the cards below (now in Past) take over

  // countdown, live badge, registration window, current session
  const units = Object.fromEntries($$("[data-u]", spot).map((b) => [b.dataset.u!, b])) as Record<string, HTMLElement>;
  const countBox = $("[data-evspot-count]", spot)!;
  const liveBox = $("[data-evspot-live]", spot)!;
  const badge = $("[data-evspot-badge]", spot)!;
  const reg = $("[data-evspot-reg]", spot);
  const closed = $("[data-evspot-closed]", spot)!;
  const slotTime = (date: string, t: string) => {
    const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i); if (!m) return NaN;
    let h = Number(m[1]) % 12; if (/pm/i.test(m[3])) h += 12;
    return +new Date(`${date}T${String(h).padStart(2, "0")}:${m[2]}:00+05:30`);
  };
  const slots = $$<HTMLElement>("[data-evdaypanel]", spot).flatMap((panel) =>
    $$<HTMLElement>("[data-evslot]", panel).map((li) => {
      const [a, b] = li.dataset.evslot!.split(/[–-]/);
      return { li, panel, from: slotTime(panel.dataset.date!, a), to: slotTime(panel.dataset.date!, b) };
    }));
  const two = (n: number) => String(n).padStart(2, "0");
  const set = (k: string, v: string) => {
    const el = units[k]; if (!el || el.textContent === v) return;
    el.textContent = v;
    if (D) gsap.fromTo(el, { yPercent: -60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.45, ease: "expo.out" });
  };
  function tick() {
    const now = Date.now();
    if (now > end) { spot.hidden = true; clearInterval(timer); return; }
    const live = now >= start;
    countBox.hidden = live; liveBox.hidden = !live;
    badge.textContent = live ? "Flagship event · Live now" : "Flagship event · Upcoming";
    if (reg) { const until = reg.dataset.until ? +new Date(reg.dataset.until) : end; const open = now <= until; reg.hidden = !open; closed.hidden = open; }
    if (!live) {
      let r = Math.floor((start - now) / 1000);
      const d = Math.floor(r / 86400); r -= d * 86400;
      const h = Math.floor(r / 3600); r -= h * 3600;
      const m = Math.floor(r / 60);
      set("d", two(d)); set("h", two(h)); set("m", two(m)); set("s", two(r - m * 60));
    }
    slots.forEach(({ li, from, to }) => {
      const on = now >= from && now < to;
      li.classList.toggle("is-now", on); li.classList.toggle("is-done", now >= to);
      $(".evtl__now", li)!.hidden = !on;
    });
  }
  let timer = 0;
  tick();
  ScrollTrigger.create({
    trigger: spot, start: "top bottom", end: "bottom top",
    onToggle: (st) => { clearInterval(timer); if (st.isActive) { tick(); timer = window.setInterval(tick, 1000); } },
  });

  // Day 1 / Day 2 tabs (opens on Day 2 when it's Day 2)
  const dayBtns = $$<HTMLButtonElement>("[data-evday]", spot);
  const panels = $$<HTMLElement>("[data-evdaypanel]", spot);
  let dayAt = 0;
  const showDay = (i: number, animate = true) => {
    const from = dayAt; dayAt = i;
    dayBtns.forEach((b, k) => b.setAttribute("aria-selected", String(k === i)));
    const swap = () => {
      panels.forEach((p, k) => { p.hidden = k !== i; });
      if (animate && D) {
        const dir = i > from ? 1 : -1;
        gsap.fromTo($$(".evtl__theme, .evtl__item", panels[i]), { x: 28 * dir, opacity: 0 }, { x: 0, opacity: 1, duration: 0.7, ease: "expo.out", stagger: 0.045, overwrite: true });
      }
    };
    if (animate && D && panels[from] && !panels[from].hidden && from !== i) {
      gsap.to($$(".evtl__theme, .evtl__item", panels[from]), { x: -18 * (i > from ? 1 : -1), opacity: 0, duration: 0.22, ease: "power2.in", stagger: 0.015, overwrite: true,
        onComplete: () => { gsap.set($$(".evtl__theme, .evtl__item", panels[from]), { clearProps: "x,opacity" }); swap(); } });
    } else swap();
  };
  dayBtns.forEach((b, i) => b.addEventListener("click", () => { if (b.getAttribute("aria-selected") !== "true") showDay(i); }));
  dayBtns.forEach((b, i) => b.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const j = (i + (e.key === "ArrowRight" ? 1 : -1) + dayBtns.length) % dayBtns.length;
    dayBtns[j].focus(); showDay(j);
  }));
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const todayIdx = panels.findIndex((p) => p.dataset.date === today);
  if (todayIdx > 0) showDay(todayIdx, false);

  // the poster fan: posters are dealt in, then spread apart on hover
  const fan = $("[data-evfan]", spot)!;
  const items = $$<HTMLElement>(".evfan__item", fan);
  const rest = [
    { x: 0, y: 0, rotation: 0, scale: 1 },
    { x: -0.3, y: 0.03, rotation: -9, scale: 0.9 },
    { x: 0.3, y: 0.03, rotation: 9, scale: 0.9 },
  ];
  const open = [
    { x: 0, y: -0.02, rotation: 0, scale: 1.02 },
    { x: -0.4, y: 0.05, rotation: -12, scale: 0.9 },
    { x: 0.36, y: 0.05, rotation: 11, scale: 0.9 },
  ];
  const at = (pose: typeof rest, k: number) => {
    const w = items[k].offsetWidth, p = pose[k] || rest[0];
    return { x: p.x * w, y: p.y * w, rotation: p.rotation, scale: p.scale };
  };
  // each poster has its own lift (y offset added on hover) so the fan pose and the hover never fight
  const lift = items.map(() => ({ v: 0 }));
  const place = (pose: typeof rest, dur: number) => items.forEach((it, k) => {
    const p = at(pose, k);
    gsap.to(it, { x: p.x, y: p.y + lift[k].v, rotation: p.rotation, scale: p.scale, duration: dur * D, ease: "expo.out", overwrite: "auto" });
  });
  let pose = rest;
  place(rest, 0);
  window.addEventListener("resize", () => place(pose, 0));
  if (finePointer && !reduced) {
    // the whole fan tilts softly toward the pointer, like a stack held in the hand
    gsap.set(fan, { transformPerspective: 1200, transformStyle: "preserve-3d" });
    const rx = gsap.quickTo(fan, "rotationX", { duration: 1.1, ease: "power3.out" });
    const ry = gsap.quickTo(fan, "rotationY", { duration: 1.1, ease: "power3.out" });
    fan.addEventListener("pointerenter", () => { pose = open; place(open, 1.1); });
    fan.addEventListener("pointermove", (e) => {
      const r = fan.getBoundingClientRect();
      ry(((e.clientX - r.left) / r.width - 0.5) * 8);
      rx(-((e.clientY - r.top) / r.height - 0.5) * 6);
    });
    fan.addEventListener("pointerleave", () => { pose = rest; lift.forEach((l) => (l.v = 0)); place(rest, 1.1); rx(0); ry(0); });
    items.forEach((it, k) => {
      it.addEventListener("pointerenter", () => { lift[k].v = -16; place(pose, 0.7); });
      it.addEventListener("pointerleave", () => { lift[k].v = 0; place(pose, 0.7); });
    });
  }

  if (!reduced) {
    const info = $$(".evspot__info > *", spot);
    gsap.set(items, { opacity: 0 });
    ScrollTrigger.create({
      trigger: spot, start: "top 78%", once: true,
      onEnter: () => {
        gsap.from(spot, { clipPath: "inset(8% 8% 8% 8% round 60px)", duration: 1.3, ease: "expo.out", clearProps: "clipPath" });
        items.slice().reverse().forEach((it, n) => {
          const k = items.length - 1 - n;
          gsap.fromTo(it, { opacity: 0, y: 260, rotation: gsap.utils.random(-30, 30), scale: 0.8 },
            { opacity: 1, ...at(rest, k), duration: 1.2, ease: "expo.out", delay: 0.15 + n * 0.12 });
        });
        gsap.from($(".evfan__more", fan), { y: 30, opacity: 0, duration: 0.8, ease: "expo.out", delay: 0.7 });
        gsap.from(info, { y: 36, opacity: 0, duration: 1, ease: "expo.out", stagger: 0.07, delay: 0.25 });
        gsap.from($$(".evspot__count div", spot), { rotationX: -90, opacity: 0, transformPerspective: 600, duration: 0.9, ease: "expo.out", stagger: 0.08, delay: 0.7 });
      },
    });
    const guests = $$("[data-evguest]", spot);
    if (guests.length) gsap.from(guests, { y: 40, opacity: 0, duration: 0.9, ease: "expo.out", stagger: 0.08, scrollTrigger: { trigger: guests[0], start: "top 88%", once: true } });
    const firstPanel = panels.find((p) => !p.hidden);
    if (firstPanel) gsap.from($$(".evtl__item", firstPanel), { x: 30, opacity: 0, duration: 0.8, ease: "expo.out", stagger: 0.05, scrollTrigger: { trigger: firstPanel, start: "top 85%", once: true } });
  }
}

/* ------------------------------------------------------------------ */
/* Poster viewer: summit posters (with thumbnails) and card posters     */
/* ------------------------------------------------------------------ */
function initPosterViewer(sec: HTMLElement, D: number) {
  const pvEl = $("[data-pviewer]", sec);
  if (!pvEl) return;
  const pv: HTMLElement = pvEl;
  type P = { src: string; thumb?: string; label: string; alt: string };
  const summit: P[] = JSON.parse($("#evposters-data", sec)?.textContent || "[]");
  const talks: P[] = JSON.parse($("#evtalks-data", sec)?.textContent || "[]");
  const img = $<HTMLImageElement>("[data-pv-img]", pv)!;
  const bg = $(".pviewer__bg", pv)!;
  const thumbs = $("[data-pv-thumbs]", pv)!;
  const chrome = $$(".lightbox__nav, .lightbox__close, .pviewer__fig figcaption, .pviewer__thumbs", pv);
  const navs = $$(".lightbox__nav", pv);
  let list: P[] = [], at = 0, opener: HTMLElement | null = null, busy = false;

  const cache = new Map<string, Promise<void>>();
  const load = (src: string) => {
    if (!cache.has(src)) { const im = new Image(); im.src = src; cache.set(src, im.decode().catch(() => {})); }
    return cache.get(src)!;
  };
  const preloadNear = () => { if (list.length > 1) [at + 1, at - 1].forEach((k) => load(list[(k + list.length) % list.length].src)); };
  const fill = (k: number) => {
    at = (k + list.length) % list.length;
    const p = list[at];
    img.src = p.src; img.alt = p.alt;
    const cur = thumbs.children[at] as HTMLElement | undefined;
    cur?.scrollIntoView({ block: "nearest", inline: "center", behavior: D ? "smooth" : "auto" });
    $("[data-pv-label]", pv)!.textContent = p.label;
    $("[data-pv-count]", pv)!.textContent = list.length > 1 ? `${String(at + 1).padStart(2, "0")} / ${String(list.length).padStart(2, "0")}` : "";
    $$("button", thumbs).forEach((b, i) => b.setAttribute("aria-current", String(i === at)));
  };
  async function openPv(l: P[], k: number, from: HTMLElement) {
    if (busy) return; busy = true;
    list = l; opener = from;
    thumbs.replaceChildren(...(list.length > 1 ? list.map((p, i) => {
      const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", `Show ${p.label}`);
      const t = document.createElement("img"); t.src = p.thumb || p.src; t.alt = ""; b.append(t);
      b.addEventListener("click", () => go(i));
      return b;
    }) : []));
    navs.forEach((n) => { n.hidden = list.length < 2; });
    await load(list[(k + list.length) % list.length].src);
    fill(k);
    pv.hidden = false; lenis?.stop(); document.body.style.overflow = "hidden";
    try { await img.decode(); } catch {}
    preloadNear();
    const a = from.getBoundingClientRect(), b = img.getBoundingClientRect();
    gsap.timeline({ onComplete: () => { busy = false; $(".lightbox__close", pv)?.focus({ preventScroll: true }); } })
      .fromTo(bg, { opacity: 0 }, { opacity: 1, duration: 0.5 * D }, 0)
      .fromTo(img, { x: a.left + a.width / 2 - (b.left + b.width / 2), y: a.top + a.height / 2 - (b.top + b.height / 2), scale: Math.min(a.width / b.width, a.height / b.height), rotation: (gsap.getProperty(from, "rotation") as number) || 0 },
        { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.9 * D, ease: "expo.inOut" }, 0)
      .fromTo(chrome, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5 * D, stagger: 0.05, ease: "expo.out" }, 0.5 * D);
  }
  function closePv() {
    if (busy || pv.hidden) return; busy = true;
    const tl = gsap.timeline({ onComplete: () => { pv.hidden = true; busy = false; lenis?.start(); document.body.style.overflow = ""; gsap.set([img, bg, ...chrome], { clearProps: "all" }); (opener?.closest<HTMLElement>("button") || opener)?.focus({ preventScroll: true }); } })
      .to(chrome, { opacity: 0, duration: 0.2 * D }, 0)
      .to(bg, { opacity: 0, duration: 0.55 * D, ease: "power2.inOut" }, 0.1 * D);
    // the poster glides back into its place on the page when that place is on screen and showing this poster
    const a = opener?.getBoundingClientRect();
    const host = opener?.closest<HTMLElement>("[data-evtalk-at], [data-evposter-at], [data-evposter-src]");
    const same = !!host && (host.dataset.evposterSrc != null || Number(host.dataset.evtalkAt ?? host.dataset.evposterAt) === at) && !host.classList.contains("evfan__more")
      && (host.dataset.evtalkAt == null || list === talks) && (host.dataset.evposterAt == null || list === summit);
    if (a && same && a.bottom > 0 && a.top < innerHeight) {
      const b = img.getBoundingClientRect();
      tl.to(img, { x: a.left + a.width / 2 - (b.left + b.width / 2), y: a.top + a.height / 2 - (b.top + b.height / 2), scale: Math.min(a.width / b.width, a.height / b.height),
        rotation: (gsap.getProperty(opener!, "rotation") as number) || 0, duration: 0.75 * D, ease: "expo.inOut" }, 0)
        .to(img, { opacity: 0, duration: 0.15 * D }, 0.62 * D);
    } else tl.to(img, { scale: 0.94, opacity: 0, duration: 0.45 * D, ease: "power3.in" }, 0);
  }
  function go(k: number, dir?: 1 | -1) {
    if (busy || k === at) return; busy = true;
    const d = dir ?? (k > at ? 1 : -1);
    const next = list[(k + list.length) % list.length].src;
    const ready = load(next);
    const tl = gsap.timeline({ onComplete: () => { busy = false; preloadNear(); } });
    tl.to(img, { x: -d * 48, scale: 0.97, opacity: 0, duration: 0.28 * D, ease: "power2.in" })
      // hold here until the next poster is decoded, so it never flashes half-drawn
      .add(() => { tl.pause(); ready.then(() => { fill(k); return img.decode().catch(() => {}); }).then(() => tl.resume()); })
      .fromTo(img, { x: d * 48, scale: 0.97, opacity: 0 }, { x: 0, scale: 1, opacity: 1, duration: 0.6 * D, ease: "expo.out", immediateRender: false });
  }
  $$<HTMLElement>("[data-evposter-at]", sec).forEach((b) => b.addEventListener("click", () => openPv(summit, Number(b.dataset.evposterAt), b)));
  $$<HTMLElement>("[data-evtalk-at]", sec).forEach((b) => b.addEventListener("click", () => openPv(talks, Number(b.dataset.evtalkAt), b.querySelector("img") || b)));
  $$<HTMLElement>("[data-evposter-src]", sec).forEach((b) => b.addEventListener("click", () =>
    openPv([{ src: b.dataset.evposterSrc!, label: b.dataset.evposterLabel || "Poster", alt: b.dataset.evposterAlt || "" }], 0, b)));
  $$("[data-pv-close]", pv).forEach((el) => el.addEventListener("click", closePv));
  $("[data-pv-prev]", pv)!.addEventListener("click", () => go(at - 1, -1));
  $("[data-pv-next]", pv)!.addEventListener("click", () => go(at + 1, 1));
  // swipe between posters on touch screens
  let sx = 0, sy = 0;
  pv.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  pv.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (list.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(at + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  }, { passive: true });
  pv.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); closePv(); }
    else if (e.key === "ArrowRight" && list.length > 1) go(at + 1, 1);
    else if (e.key === "ArrowLeft" && list.length > 1) go(at - 1, -1);
  });
}

function initGallery() {
  const secEl = $("[data-gstack]");
  if (!secEl) return;
  const sec: HTMLElement = secEl;
  type Shot = { src: string; alt: string; kicker: string; caption: string; category?: string; event?: string; date?: string };
  const shots: Shot[] = JSON.parse($("#gallery-data")?.textContent || "[]");
  if (!shots.length) return;
  const catOf = (s: Shot) => s.category || "Moments";
  const D = reduced ? 0 : 1;                       // all durations scale by this
  const pad = (n: number) => String(n).padStart(2, "0");

  const stage = $("[data-gstage]", sec)!;
  const deck = $("[data-gdeck]", sec)!;
  const glows = $$("[data-glow]", sec);
  const countEl = $("[data-gcount]", sec)!;
  const totalEl = $("[data-gtotal]", sec)!;
  const textEl = $("[data-gtext]", sec)!;
  const ticks = $("[data-gticks]", sec)!;
  const ring = $("[data-gring]", sec)!;
  const playBtn = $<HTMLButtonElement>("[data-gplay]", sec)!;
  const tabs = $$<HTMLButtonElement>("[data-gtab]", sec);
  const ink = $("[data-gink]", sec)!;

  let list: number[] = shots.map((_, i) => i);      // photos in the current category
  let order: number[] = [...list];                  // order[0] is the card on top
  let cardsBy = new Map<number, HTMLButtonElement>();
  let busy = false;
  const VIS = 4;                                     // cards visible in the stack

  // where a card sits at depth d: fanned left and right, smaller, darker and further back
  const pose = (d: number) => {
    const k = Math.min(d, VIS);
    const side = k === 0 ? 0 : k % 2 ? 1 : -1;
    return {
      x: 0, y: 0, xPercent: side * (5 + k * 5), yPercent: k * 1.2, z: -k * 95,
      rotation: side * (2.5 + k * 2.2), rotationY: 0, rotationX: 0, scale: 1 - k * 0.035,
      opacity: d >= VIS ? 0 : 1, zIndex: 100 - d,
    };
  };
  const shade = (el: Element, d: number, dur: number) =>
    gsap.to($(".gscard__shade", el as HTMLElement), { opacity: Math.min(d, VIS) * 0.2, duration: dur });

  function build() {
    deck.replaceChildren(); cardsBy = new Map();
    order.forEach((i) => {
      const s = shots[i];
      const b = document.createElement("button");
      b.type = "button"; b.className = "gscard"; b.dataset.i = String(i);
      b.setAttribute("aria-label", `Open photo: ${s.caption}`);
      b.innerHTML = `<img alt="" draggable="false" decoding="async"><span class="gscard__shade"></span><span class="gscard__glare"></span><span class="gscard__tag mono"></span><span class="gscard__zoom" aria-hidden="true">↗</span>`;
      const img = b.querySelector("img")!; img.src = s.src; img.alt = s.alt;
      b.querySelector(".gscard__tag")!.textContent = catOf(s);
      deck.append(b); cardsBy.set(i, b);
    });
    ticks.replaceChildren(...list.map((i, n) => {
      const t = document.createElement("i"); t.title = `Photo ${n + 1}`;
      t.addEventListener("click", () => goTo(i));
      return t;
    }));
    totalEl.textContent = pad(list.length);
  }

  function markFront() {
    order.forEach((i, d) => {
      const c = cardsBy.get(i)!;
      c.classList.toggle("is-front", d === 0);
      c.tabIndex = d === 0 ? 0 : -1;
      c.setAttribute("aria-hidden", d === 0 ? "false" : "true");
    });
  }

  function layout(dur = 0.9, stagger = 0.05, skip?: number) {
    order.forEach((i, d) => {
      if (i === skip) return;
      const c = cardsBy.get(i)!;
      const p = pose(d);
      gsap.set(c, { zIndex: p.zIndex });
      gsap.to(c, { ...p, duration: dur * D, ease: "expo.out", delay: d * stagger * D, overwrite: "auto" });
      shade(c, d, dur * D);
    });
    markFront();
  }

  // the text, counter, ticks and background glow follow the top card
  let glowOn = 0, firstInfo = true;
  function info() {
    const s = shots[order[0]];
    const n = list.indexOf(order[0]);
    const swap = () => {
      $("[data-gcat]", sec)!.textContent = catOf(s);
      $("[data-gcap]", sec)!.textContent = s.caption;
      $("[data-gmeta]", sec)!.textContent = [s.event, s.date, s.kicker].filter(Boolean).join("  ·  ");
    };
    if (firstInfo || !D) { swap(); countEl.textContent = pad(n + 1); firstInfo = false; }
    else {
      gsap.timeline()
        .to(textEl, { yPercent: -105, duration: 0.35, ease: "power3.in" })
        .add(swap)
        .fromTo(textEl, { yPercent: 105 }, { yPercent: 0, duration: 0.7, ease: "expo.out" });
      gsap.timeline()
        .to(countEl, { yPercent: -60, opacity: 0, duration: 0.25, ease: "power2.in" })
        .add(() => { countEl.textContent = pad(n + 1); })
        .fromTo(countEl, { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.6, ease: "expo.out" });
    }
    $$("i", ticks).forEach((t, k) => t.classList.toggle("is-on", k === n));
    // cross-fade the blurred colour glow to the new photo
    const next = glows[1 - glowOn], prev = glows[glowOn];
    next.style.backgroundImage = `url("${s.src}")`;
    gsap.to(next, { opacity: 0.55, duration: 1.2 * D, ease: "power2.out" });
    gsap.to(prev, { opacity: 0, duration: 1.2 * D, ease: "power2.out" });
    glowOn = 1 - glowOn;
  }

  // throw the top card away (dir -1 = left, 1 = right); it tucks in at the back
  function next(dir: 1 | -1 = -1) {
    if (busy || order.length < 2) { if (order.length < 2) wiggle(); return; }
    busy = true;
    const f = cardsBy.get(order[0])!;
    order.push(order.shift()!);
    const w = stage.clientWidth;
    gsap.timeline({ onComplete: () => { busy = false; } })
      .to(f, { x: dir * w * 0.62, y: -30, rotation: dir * 16, rotationY: dir * -28, z: 80, duration: 0.5 * D, ease: "power3.in", overwrite: "auto" })
      .add(() => { gsap.set(f, { zIndex: 0 }); layout(0.9, 0.05, order[order.length - 1]); info(); restartAuto(); }, 0.22 * D)
      .add(() => {
        const d = order.length - 1, p = pose(d);
        gsap.to(f, { ...p, zIndex: 0, duration: 0.85 * D, ease: "expo.out", onComplete: () => { gsap.set(f, { zIndex: p.zIndex }); } });
        shade(f, d, 0.6 * D);
      }, 0.5 * D);
  }
  // bring the back card round to the front
  function prev() {
    if (busy || order.length < 2) { if (order.length < 2) wiggle(); return; }
    busy = true;
    order.unshift(order.pop()!);
    const f = cardsBy.get(order[0])!;
    const w = stage.clientWidth;
    gsap.timeline({ onComplete: () => { busy = false; } })
      .to(f, { x: -w * 0.6, y: -30, rotation: -16, rotationY: 28, z: 80, opacity: 1, duration: 0.4 * D, ease: "power2.out", overwrite: "auto" })
      .add(() => { gsap.set(f, { zIndex: 200 }); })
      .to(f, { ...pose(0), zIndex: 200, duration: 0.8 * D, ease: "expo.out" })
      .add(() => { layout(0.9, 0.04, order[0]); info(); restartAuto(); }, 0.25 * D)
      .add(() => { gsap.set(f, { zIndex: 100 }); shade(f, 0, 0.3); });
  }
  function goTo(i: number) {
    if (busy || order[0] === i) return;
    const k = order.indexOf(i); if (k < 0) return;
    order = [...order.slice(k), ...order.slice(0, k)];
    const f = cardsBy.get(i)!;
    gsap.set(f, { zIndex: 200 });
    gsap.fromTo(f, { y: -40 }, { y: 0, duration: 0.6 * D, ease: "expo.out" });
    layout(0.9, 0.04); info(); restartAuto();
  }
  function wiggle() {
    const f = cardsBy.get(order[0]); if (!f || !D) return;
    gsap.fromTo(f, { rotation: -3 }, { rotation: 0, duration: 0.8, ease: "elastic.out(1, 0.3)" });
  }

  // deal the deck in (first view and after changing category)
  function deal() {
    order.forEach((i, d) => {
      const c = cardsBy.get(i)!;
      const p = pose(d);
      gsap.set(c, { zIndex: p.zIndex });
      gsap.fromTo(c, { y: 380, rotation: gsap.utils.random(-28, 28), rotationX: -30, scale: 0.9, opacity: 0, xPercent: 0, z: 0 },
        { ...p, duration: 1.1 * D, ease: "expo.out", delay: (Math.min(order.length, VIS) - d) * 0.09 * D });
      shade(c, d, 0.6 * D);
    });
    markFront(); info();
  }

  // category tabs: the ink slides over, the cards gather up and a new deck is dealt
  const moveInk = (t: HTMLElement, dur = 0.7) => {
    const r = t.getBoundingClientRect(), pr = t.parentElement!.getBoundingClientRect();
    gsap.to(ink, { x: r.left - pr.left + t.parentElement!.scrollLeft + 14, width: r.width - 28, duration: dur * D, ease: "expo.out" });
  };
  tabs.forEach((t) => t.addEventListener("click", () => {
    if (t.getAttribute("aria-selected") === "true" || busy) return;
    busy = true;
    tabs.forEach((x) => x.setAttribute("aria-selected", String(x === t)));
    moveInk(t);
    const c = t.dataset.gtab!;
    const cards = [...cardsBy.values()];
    gsap.to(cards, {
      y: -60, scale: 0.8, rotation: () => gsap.utils.random(-14, 14), opacity: 0, duration: 0.4 * D, ease: "power2.in", stagger: 0.03 * D,
      onComplete: () => {
        list = shots.map((_, i) => i).filter((i) => c === "All" || catOf(shots[i]) === c);
        order = [...list]; build(); deal(); restartAuto();
        busy = false;
      },
    });
  }));
  window.addEventListener("resize", () => { const t = tabs.find((x) => x.getAttribute("aria-selected") === "true"); if (t) moveInk(t, 0); });

  // dragging / swiping the top card
  let drag: { id: number; x0: number; y0: number; t0: number; dx: number; moved: boolean; card: HTMLElement } | null = null;
  stage.addEventListener("pointerdown", (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>(".gscard.is-front");
    if (!card || busy || e.button !== 0) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), dx: 0, moved: false, card };
    pauseAuto();
  });
  stage.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved) {
      if (Math.abs(dx) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) { drag = null; resumeAuto(); return; }   // a vertical swipe scrolls the page
      drag.moved = true; stage.setPointerCapture(e.pointerId);
    }
    drag.dx = dx;
    gsap.set(drag.card, { x: dx, y: Math.abs(dx) * -0.06, rotation: dx * 0.05, rotationY: dx * -0.03 });
    const second = cardsBy.get(order[1]);
    if (second) gsap.set(second, { scale: 1 - 0.035 + Math.min(1, Math.abs(dx) / 300) * 0.035 });
  });
  const endDrag = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { dx, moved, card, t0 } = drag; drag = null;
    if (!moved) { resumeAuto(); return; }
    const v = Math.abs(dx) / Math.max(1, performance.now() - t0);
    if (Math.abs(dx) > card.offsetWidth * 0.22 || v > 0.7) next(dx < 0 ? -1 : 1);
    else {
      gsap.to(card, { x: 0, y: 0, rotation: 0, rotationY: 0, duration: 0.9 * D, ease: "elastic.out(1, 0.55)" });
      const second = cardsBy.get(order[1]); if (second) gsap.to(second, { scale: pose(1).scale, duration: 0.5 });
      resumeAuto();
    }
    card.dataset.dragged = "1"; setTimeout(() => delete card.dataset.dragged, 50);
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  // tilt + glare on the top card
  if (finePointer && !reduced) {
    stage.addEventListener("pointermove", (e) => {
      if (drag || busy) return;
      const f = (e.target as HTMLElement).closest<HTMLElement>(".gscard.is-front"); if (!f) return;
      const r = f.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      gsap.to(f, { rotationY: (px - 0.5) * 14, rotationX: (0.5 - py) * 10, duration: 0.6, ease: "power3.out", overwrite: "auto" });
      f.style.setProperty("--gx", `${px * 100}%`); f.style.setProperty("--gy", `${py * 100}%`);
    });
    stage.addEventListener("pointerleave", () => { const f = cardsBy.get(order[0]); if (f && !busy) gsap.to(f, { rotationX: 0, rotationY: 0, duration: 0.8, ease: "expo.out" }); });
  }

  // clicking the top card opens it full-screen; clicking a card behind brings it forward
  deck.addEventListener("click", (e) => {
    const c = (e.target as HTMLElement).closest<HTMLElement>(".gscard"); if (!c || c.dataset.dragged) return;
    const i = Number(c.dataset.i);
    if (i === order[0]) openLb(i, c); else goTo(i);
  });
  $("[data-gnext]", sec)!.addEventListener("click", () => next(-1));
  $("[data-gprev]", sec)!.addEventListener("click", () => prev());
  stage.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); next(-1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
  });

  // slideshow: a ring fills, then the next card is thrown
  let autoOn = !reduced, inView = false, hover = false, lbOpen = false;
  let ringTween: gsap.core.Tween | null = null;
  const AUTO = 5.5;
  const canRun = () => autoOn && inView && !hover && !lbOpen && !document.hidden && list.length > 1;
  function restartAuto() {
    ringTween?.kill();
    gsap.set(ring, { strokeDashoffset: 100.53 });
    if (!autoOn) return;
    ringTween = gsap.to(ring, { strokeDashoffset: 0, duration: AUTO, ease: "none", paused: !canRun(), onComplete: () => next(-1) });
  }
  function pauseAuto() { ringTween?.pause(); }
  function resumeAuto() { if (canRun()) ringTween?.resume(); }
  const setPlay = (on: boolean) => {
    autoOn = on;
    playBtn.setAttribute("aria-pressed", String(on));
    playBtn.setAttribute("aria-label", on ? "Pause slideshow" : "Play slideshow");
    $("[data-gplay-label]", playBtn)!.textContent = on ? "Auto" : "Paused";
    restartAuto();
  };
  playBtn.addEventListener("click", () => setPlay(!autoOn));
  stage.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hover = true; pauseAuto(); } });
  stage.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { hover = false; resumeAuto(); } });
  // only pause for keyboard focus on the cards themselves, not after clicking a tab or arrow
  stage.addEventListener("focusin", () => { if (stage.matches(":focus-within") && document.activeElement?.matches(":focus-visible")) { hover = true; pauseAuto(); } });
  stage.addEventListener("focusout", () => { if (hover && !stage.matches(":hover")) { hover = false; resumeAuto(); } });
  document.addEventListener("visibilitychange", () => (document.hidden ? pauseAuto() : resumeAuto()));

  // first view: title rises, ghosts settle, the deck is dealt
  build();
  if (reduced) { layout(0); info(); setPlay(false); }
  else {
    order.forEach((i) => gsap.set(cardsBy.get(i)!, { opacity: 0 }));
    gsap.set($$(".gstack__ghosts span", sec), { opacity: 0 });
  }
  let dealt = reduced;
  ScrollTrigger.create({
    trigger: sec, start: "top 65%", end: "bottom 20%",
    onToggle: (st) => {
      inView = st.isActive;
      if (inView && !dealt) {
        dealt = true;
        gsap.from($$("[data-gtitle] > span > span", sec), { yPercent: 110, duration: 1.2, ease: "expo.out", stagger: 0.1 });
        gsap.from($$("[data-gtab]", sec), { y: 18, opacity: 0, duration: 0.8, ease: "expo.out", stagger: 0.05, delay: 0.2 });
        gsap.to($$(".gstack__ghosts span", sec), { opacity: (k: number) => [0.55, 0.45, 0.3][k], duration: 1.2, stagger: 0.12, delay: 0.3 });
        deal();
        gsap.delayedCall(1.2, restartAuto);
      } else if (inView) resumeAuto(); else pauseAuto();
    },
  });
  requestAnimationFrame(() => { const t = tabs[0]; if (t) moveInk(t, 0); });

  // ---------- full-screen view, moving through the current category ----------
  const lb = $("[data-lightbox]")!;
  const lbImg = $<HTMLImageElement>("[data-lb-img]", lb)!;
  const bg = $(".lightbox__bg", lb)!;
  const chrome = $$(".lightbox__nav, .lightbox__close, .lightbox__fig figcaption", lb);
  let at = 0, opener: HTMLElement | null = null, lbBusy = false;
  const fill = (k: number) => {
    at = (k + list.length) % list.length;
    const s = shots[list[at]];
    lbImg.src = s.src; lbImg.alt = s.alt;
    $("[data-lb-cap]", lb)!.textContent = s.caption;
    $("[data-lb-count]", lb)!.textContent = `${pad(at + 1)} / ${pad(list.length)} · ${catOf(s)}`;
  };
  async function openLb(i: number, from: HTMLElement) {
    if (lbBusy) return; lbBusy = true; opener = from; lbOpen = true; pauseAuto();
    fill(list.indexOf(i)); lb.hidden = false; lenis?.stop(); document.body.style.overflow = "hidden";
    try { await lbImg.decode(); } catch {}
    const a = from.getBoundingClientRect(), b = lbImg.getBoundingClientRect();
    gsap.timeline({ onComplete: () => { lbBusy = false; $(".lightbox__close", lb)?.focus({ preventScroll: true }); } })
      .fromTo(bg, { opacity: 0 }, { opacity: 1, duration: 0.5 * D }, 0)
      .fromTo(lbImg, { x: a.left + a.width / 2 - (b.left + b.width / 2), y: a.top + a.height / 2 - (b.top + b.height / 2), scale: Math.max(a.width / b.width, a.height / b.height), opacity: 0.4 },
        { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.9 * D, ease: "expo.inOut" }, 0)
      .fromTo(chrome, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5 * D, stagger: 0.05, ease: "expo.out" }, 0.5 * D);
  }
  function closeLb() {
    if (lbBusy || lb.hidden) return; lbBusy = true;
    const viewed = list[at];
    gsap.timeline({ onComplete: () => {
        lb.hidden = true; lbBusy = false; lbOpen = false; lenis?.start(); document.body.style.overflow = "";
        gsap.set([lbImg, bg, ...chrome], { clearProps: "all" });
        if (viewed !== order[0]) goTo(viewed);            // the stack follows what you were looking at
        (cardsBy.get(viewed) || opener)?.focus({ preventScroll: true });
        resumeAuto();
      } })
      .to(chrome, { opacity: 0, duration: 0.2 * D }, 0)
      .to(lbImg, { scale: 0.92, opacity: 0, duration: 0.45 * D, ease: "power2.in" }, 0)
      .to(bg, { opacity: 0, duration: 0.45 * D }, 0.1 * D);
  }
  function stepLb(dir: 1 | -1) {
    if (lbBusy) return; lbBusy = true;
    gsap.timeline({ onComplete: () => { lbBusy = false; } })
      .to(lbImg, { x: -dir * 80, opacity: 0, duration: 0.28 * D, ease: "power2.in" })
      .add(() => { fill(at + dir); })
      .fromTo(lbImg, { x: dir * 80, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5 * D, ease: "expo.out" });
  }
  $$("[data-lb-close]", lb).forEach((el) => el.addEventListener("click", closeLb));
  $("[data-lb-prev]", lb)!.addEventListener("click", () => stepLb(-1));
  $("[data-lb-next]", lb)!.addEventListener("click", () => stepLb(1));
  lb.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); closeLb(); }
    else if (e.key === "ArrowRight") stepLb(1);
    else if (e.key === "ArrowLeft") stepLb(-1);
  });
}

/* ------------------------------------------------------------------ */
/* Magnetic CTA + custom cursor                                       */
/* ------------------------------------------------------------------ */
function initMagnets() {
  if (!finePointer || reduced) return;
  $$("[data-magnet]").forEach((el) => {
    const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "power3.out" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "power3.out" });
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * 0.35); yTo((e.clientY - (r.top + r.height / 2)) * 0.35);
    });
    el.addEventListener("pointerleave", () => { gsap.to(el, { x: 0, y: 0, duration: 1, ease: "elastic.out(1, 0.4)" }); });
  });
}
function initCursor() {
  if (!finePointer || reduced) return;
  const c = $("[data-cursor-el]");
  if (!c) return;
  root.classList.add("has-cursor");
  const dot = $(".cursor__dot", c)!, ring = $(".cursor__ring", c)!, label = $("[data-cursor-label]", c)!;
  const dx = gsap.quickTo(dot, "x", { duration: 0.08 }), dy = gsap.quickTo(dot, "y", { duration: 0.08 });
  const rx = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3.out" }), ry = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3.out" });
  window.addEventListener("pointermove", (e) => { dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY); }, { passive: true });
  document.addEventListener("pointerover", (e) => {
    const t = e.target as HTMLElement;
    const labelled = t.closest<HTMLElement>("[data-cursor]");
    const link = t.closest("a, button, [role='button']");
    c.classList.toggle("is-label", !!labelled);
    c.classList.toggle("is-link", !labelled && !!link);
    label.textContent = labelled?.dataset.cursor ?? "";
  });
  document.addEventListener("pointerleave", () => gsap.to(c, { opacity: 0, duration: 0.2 }));
  document.addEventListener("pointerenter", () => gsap.to(c, { opacity: 1, duration: 0.2 }));
}

/* ------------------------------------------------------------------ */
/* Boot                                                               */
/* ------------------------------------------------------------------ */
initReveals();
initManifesto();
initStats();
initFocusIcons();
initSignalEdges();
initFaq();
initGallery();
initTeamTiers();
initEvents();
{ const bar = $("[data-progress]"); if (bar) gsap.to(bar, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.4 } }); }
initMagnets();
initCursor();
const scope = $<HTMLCanvasElement>("[data-scope]");
if (scope) startScope(scope, reduced);

const introPlaying = root.classList.contains("show-intro");
if (!introPlaying) initHero3D();
runIntro().then(() => {
  if (introPlaying) initHero3D();
  heroIntro();
  ScrollTrigger.refresh();
});
window.addEventListener("load", () => ScrollTrigger.refresh());
(document as any).fonts?.ready.then(() => ScrollTrigger.refresh());
