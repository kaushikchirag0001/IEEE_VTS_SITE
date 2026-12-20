import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import site from "../data/site.json";
import { startScope } from "./scope";
import type { HeroScene } from "./hero3d";

gsap.registerPlugin(ScrollTrigger, SplitText);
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
          cleanup?.(); loader.remove(); document.body.classList.remove("is-loading");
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
function initGallery() {
  const sec = $("[data-hgal]");
  if (!sec) return;
  const pin = $("[data-hgal-pin]", sec)!;
  const viewport = $("[data-hgal-viewport]", sec)!;
  const track = $("[data-hgal-track]", sec)!;
  const items = $$("[data-hgal-item]", sec);
  const countEl = $("[data-hgal-count]", sec)!;
  const bar = $("[data-hgal-progress]", sec)!;
  const pad = (i: number) => String(i + 1).padStart(2, "0");
  // which photo sits closest to the middle of the screen
  const syncCount = () => {
    const mid = window.innerWidth / 2;
    let best = 0, bestD = Infinity;
    items.forEach((it, i) => { const r = it.getBoundingClientRect(); const d = Math.abs(r.left + r.width / 2 - mid); if (d < bestD) { bestD = d; best = i; } });
    const t = pad(best);
    if (countEl.textContent !== t) {
      countEl.textContent = t;
      if (!reduced) gsap.fromTo(countEl, { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.45, ease: "expo.out" });
    }
  };

  // big screens with motion: the section pins and scrolling down slides the photos sideways
  mm.add("(min-width: 901px) and (prefers-reduced-motion: no-preference)", () => {
    const dist = () => Math.max(0, track.scrollWidth - window.innerWidth);
    const tween = gsap.to(track, {
      x: () => -dist(), ease: "none",
      onUpdate() { gsap.set(bar, { scaleX: this.progress() }); syncCount(); },
      scrollTrigger: { trigger: pin, start: "top top", end: () => "+=" + dist(), pin: true, scrub: 1, invalidateOnRefresh: true, anticipatePin: 1 },
    });

    // title lines rise in as the section arrives
    gsap.from($$("[data-hgal-title] > span", sec), {
      yPercent: 70, opacity: 0, rotationX: -40, transformPerspective: 800, transformOrigin: "50% 100%",
      duration: 1.2, ease: "expo.out", stagger: 0.09,
      scrollTrigger: { trigger: sec, start: "top 70%", once: true },
    });

    items.forEach((it) => {
      const frame = $(".hgal__frame", it)!;
      const img = $("[data-hgal-img]", it)!;
      const num = $(".hgal__num", it)!;
      const cap = $(".hgal__cap", it)!;
      // each photo opens with a wipe and settles from a slight zoom as it slides in
      gsap.fromTo(frame, { clipPath: "inset(0% 0% 0% 100% round 28px)" }, {
        clipPath: "inset(0% 0% 0% 0% round 28px)", ease: "power2.out",
        scrollTrigger: { containerAnimation: tween, trigger: it, start: "left 100%", end: "left 55%", scrub: true },
      });
      gsap.fromTo(img, { scale: 1.3 }, {
        scale: 1, ease: "power2.out",
        scrollTrigger: { containerAnimation: tween, trigger: it, start: "left 100%", end: "left 40%", scrub: true },
      });
      // parallax: the photo drifts inside its frame, the number drifts the other way
      gsap.fromTo(img, { xPercent: 7 }, {
        xPercent: -7, ease: "none",
        scrollTrigger: { containerAnimation: tween, trigger: it, start: "left right", end: "right left", scrub: true },
      });
      gsap.fromTo(num, { x: 120 }, {
        x: -60, ease: "none",
        scrollTrigger: { containerAnimation: tween, trigger: it, start: "left right", end: "right left", scrub: true },
      });
      gsap.from(cap, {
        y: 30, opacity: 0, duration: 0.9, ease: "expo.out",
        scrollTrigger: { containerAnimation: tween, trigger: it, start: "left 70%", toggleActions: "play none none reverse" },
      });
    });

    // fast scrolling leans the photos slightly, then they spring back
    const skewTo = gsap.quickTo(items.map((it) => $(".hgal__frame", it)!), "skewX", { duration: 0.6, ease: "power3.out" });
    const st = tween.scrollTrigger!;
    const onTick = () => { skewTo(gsap.utils.clamp(-5, 5, st.getVelocity() / -320)); };
    gsap.ticker.add(onTick);

    return () => { gsap.ticker.remove(onTick); gsap.set([track, bar, ...items.map((it) => $(".hgal__frame", it)!)], { clearProps: "all" }); };
  });

  // phones and reduced motion: native swipe, the counter and bar follow along
  mm.add("(max-width: 900px), (prefers-reduced-motion: reduce)", () => {
    const onScroll = () => {
      const max = viewport.scrollWidth - viewport.clientWidth;
      gsap.set(bar, { scaleX: max > 0 ? viewport.scrollLeft / max : 0 });
      syncCount();
    };
    viewport.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    if (!reduced) {
      gsap.from(items.map((it) => $(".hgal__frame", it)!), {
        clipPath: "inset(0% 0% 0% 100% round 28px)", duration: 1.2, ease: "expo.inOut", stagger: 0.12,
        scrollTrigger: { trigger: sec, start: "top 70%", once: true },
      });
    }
    return () => viewport.removeEventListener("scroll", onScroll);
  });

  // lightbox
  type Shot = { src: string; alt: string; kicker: string; caption: string };
  const shots: Shot[] = JSON.parse($("#gallery-data")?.textContent || "[]");
  const lb = $("[data-lightbox]")!;
  const img = $<HTMLImageElement>("[data-lb-img]", lb)!;
  const bg = $(".lightbox__bg", lb)!;
  const chrome = $$(".lightbox__nav, .lightbox__close, .lightbox__fig figcaption", lb);
  let at = 0, opener: HTMLElement | null = null, busy = false;
  const fill = (i: number) => {
    at = (i + shots.length) % shots.length;
    img.src = shots[at].src; img.alt = shots[at].alt;
    $("[data-lb-cap]", lb)!.textContent = shots[at].caption;
    $("[data-lb-count]", lb)!.textContent = `${String(at + 1).padStart(2, "0")} / ${String(shots.length).padStart(2, "0")} · ${shots[at].kicker}`;
  };
  const d = reduced ? 0 : 1;
  const open = async (i: number, from: HTMLElement) => {
    if (busy) return; busy = true; opener = from;
    fill(i); lb.hidden = false; lenis?.stop(); document.body.style.overflow = "hidden";
    try { await img.decode(); } catch {}
    const a = from.getBoundingClientRect(), b = img.getBoundingClientRect();
    gsap.timeline({ onComplete: () => { busy = false; $(".lightbox__close", lb)?.focus({ preventScroll: true }); } })
      .fromTo(bg, { opacity: 0 }, { opacity: 1, duration: 0.5 * d }, 0)
      .fromTo(img, { x: a.left + a.width / 2 - (b.left + b.width / 2), y: a.top + a.height / 2 - (b.top + b.height / 2), scale: Math.max(a.width / b.width, a.height / b.height), opacity: 0.4 },
        { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.9 * d, ease: "expo.inOut" }, 0)
      .fromTo(chrome, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5 * d, stagger: 0.05, ease: "expo.out" }, 0.5 * d);
  };
  const close = () => {
    if (busy || lb.hidden) return; busy = true;
    gsap.timeline({ onComplete: () => { lb.hidden = true; busy = false; lenis?.start(); document.body.style.overflow = ""; gsap.set([img, bg, ...chrome], { clearProps: "all" }); opener?.focus({ preventScroll: true }); } })
      .to(chrome, { opacity: 0, duration: 0.2 * d }, 0)
      .to(img, { scale: 0.92, opacity: 0, duration: 0.45 * d, ease: "power2.in" }, 0)
      .to(bg, { opacity: 0, duration: 0.45 * d }, 0.1 * d);
  };
  const step = (dir: 1 | -1) => {
    if (busy) return; busy = true;
    gsap.timeline({ onComplete: () => { busy = false; } })
      .to(img, { x: -dir * 80, opacity: 0, duration: 0.28 * d, ease: "power2.in" })
      .add(() => { fill(at + dir); })
      .fromTo(img, { x: dir * 80, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5 * d, ease: "expo.out" });
  };
  $$<HTMLElement>("[data-lb]", sec).forEach((t) => t.addEventListener("click", () => open(Number(t.dataset.lb), t)));
  $$("[data-lb-close]", lb).forEach((el) => el.addEventListener("click", close));
  $("[data-lb-prev]", lb)!.addEventListener("click", () => step(-1));
  $("[data-lb-next]", lb)!.addEventListener("click", () => step(1));
  lb.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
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
