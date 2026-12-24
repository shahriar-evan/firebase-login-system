// Banknote-style line pattern. The seed decides its shape, richness (0 to 1) how many lines it has.
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
function shape(seed) {
  let h = hash(seed || "authflow") || 1;
  const next = (a, b) => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return a + (h % (b - a + 1)); };
  for (let i = 0; i < 4; i++) next(0, 1);
  return [[0.93, 0.055], [0.74, 0.12], [0.5, 0.12], [0.24, 0.17]].map(([r, amp]) => ({ r, amp, n: next(7, 18), m: next(3, 9), spin: next(0, 1) ? 1 : -1, bias: next(35, 75) / 100 }));
}
export function pattern(canvas, { colors, seed = "", rich = 0.45, cx = 0.5, cy = 0.5, size = 0.47, live = true }) {
  const g = canvas.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)");
  let rings = shape(seed), waiting = null, open = 1, level = rich, goal = rich, last = 0, W = 0, H = 0, phase = 0;
  const POINTS = 420;
  function draw() {
    const R = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * R) || canvas.height !== Math.round(H * R)) { canvas.width = W * R; canvas.height = H * R; }
    g.setTransform(R, 0, 0, R, 0, 0); g.clearRect(0, 0, W, H);
    const S = Math.min(W, H) * size * 1.02, X = W * cx, Y = H * cy, lines = Math.round(3 + level * 15);
    rings.forEach((k, ri) => {
      g.strokeStyle = colors[ri % colors.length]; g.lineWidth = Math.max(0.55, S / 560);
      for (let l = 0; l < lines; l++) {
        const ph = (l / lines) * Math.PI * 2, d = phase * k.spin * (0.5 + ri * 0.2); g.globalAlpha = 0.5 + 0.4 * (l / lines); g.beginPath();
        for (let i = 0; i <= POINTS; i++) {
          const a = (i / POINTS) * Math.PI * 2;
          const r = S * (k.r + k.amp * open * (k.bias * Math.sin(k.n * a + ph + d) + (1 - k.bias) * Math.sin(k.m * a - ph + d)));
          const x = X + Math.cos(a) * r, y = Y + Math.sin(a) * r; i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
    });
    g.globalAlpha = 1;
  }
  function fit() { W = canvas.clientWidth; H = canvas.clientHeight; if (W && H) draw(); }
  function loop(t) {
    requestAnimationFrame(loop);
    if (!W || document.hidden || still.matches || t - last < 32) return;
    const dt = Math.min(0.1, (t - last) / 1000); last = t; phase += dt * 0.16;
    if (waiting) { open -= dt * 4; if (open <= 0) { open = 0; rings = waiting; waiting = null; } } else open += (1 - open) * Math.min(1, dt * 4);
    level += (goal - level) * Math.min(1, dt * 4); draw();
  }
  new ResizeObserver(fit).observe(canvas); fit(); if (live) requestAnimationFrame(loop);
  const quiet = () => !live || still.matches;
  return {
    seed(s) { if (s === seed) return; seed = s; if (quiet()) { rings = shape(s); draw(); } else waiting = shape(s); },
    rich(v) { goal = v; if (quiet()) { level = v; draw(); } },
    colors(c) { colors = c; if (quiet()) draw(); },
  };
}
