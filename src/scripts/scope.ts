/** Events empty state: a small oscilloscope that "scans for signal". */
export function startScope(canvas: HTMLCanvasElement, reduced: boolean) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let w = 0, h = 0, raf = 0, visible = false, t = 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => {
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  };
  function draw() {
    ctx!.clearRect(0, 0, w, h);
    // grid
    ctx!.strokeStyle = "rgba(255,255,255,0.07)"; ctx!.lineWidth = 1;
    for (let x = 0; x < w; x += 32) { ctx!.beginPath(); ctx!.moveTo(x + 0.5, 0); ctx!.lineTo(x + 0.5, h); ctx!.stroke(); }
    for (let y = 0; y < h; y += 32) { ctx!.beginPath(); ctx!.moveTo(0, y + 0.5); ctx!.lineTo(w, y + 0.5); ctx!.stroke(); }
    // three traces
    const traces = [
      { c: "rgba(24,184,242,0.95)", a: 0.22, f: 0.018, s: 1.6, lw: 2 },
      { c: "rgba(24,184,242,0.35)", a: 0.12, f: 0.031, s: -1.1, lw: 1 },
      { c: "rgba(255,255,255,0.25)", a: 0.06, f: 0.052, s: 2.4, lw: 1 },
    ];
    for (const tr of traces) {
      ctx!.beginPath(); ctx!.strokeStyle = tr.c; ctx!.lineWidth = tr.lw;
      for (let x = 0; x <= w; x += 3) {
        const env = Math.sin((x / w) * Math.PI);
        const pulse = Math.exp(-Math.pow((x - ((t * 120) % (w + 200)) + 100) / 60, 2)) * 0.9;
        const y = h / 2 + Math.sin(x * tr.f + t * tr.s) * h * tr.a * env + pulse * h * 0.18 * Math.sin(x * 0.2);
        x === 0 ? ctx!.moveTo(x, y) : ctx!.lineTo(x, y);
      }
      ctx!.stroke();
    }
    // sweep line
    const sx = ((t * 120) % (w + 200)) - 100;
    const g = ctx!.createLinearGradient(sx - 80, 0, sx, 0);
    g.addColorStop(0, "rgba(24,184,242,0)"); g.addColorStop(1, "rgba(24,184,242,0.18)");
    ctx!.fillStyle = g; ctx!.fillRect(sx - 80, 0, 80, h);
  }
  const loop = () => { t += 1 / 60; draw(); raf = visible && !reduced ? requestAnimationFrame(loop) : 0; };
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf && !reduced) raf = requestAnimationFrame(loop);
  }).observe(canvas);
  resize();
}
