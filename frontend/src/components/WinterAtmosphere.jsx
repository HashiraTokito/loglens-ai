// components/WinterAtmosphere.jsx
// Lightweight HTML5 Canvas ambient backdrop for LogLens AI.
// Two modes: "snow" (star-shaped snowflakes + sweeping cold-wind gusts) and
// "fire" (rising bonfire embers + warm hearth shimmer).
// The canvas is fixed, full-viewport, and pointer-events: none, so it never
// blocks clicks, selection, or readability. Animation is delta-time based and
// caps particle counts to stay smooth at 60fps.

import { useEffect, useRef } from "react";

const TAU = Math.PI * 2;

function prefersReducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function makeSnow(count, w, h) {
  const flakes = [];
  for (let i = 0; i < count; i += 1) {
    flakes.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 1.6 + Math.random() * 3.4, // spoke length scale
      vy: 14 + Math.random() * 26, // px/sec
      sway: 6 + Math.random() * 16,
      swayPhase: Math.random() * TAU,
      spin: (Math.random() - 0.5) * 0.9, // rad/sec
      angle: Math.random() * TAU,
      alpha: 0.25 + Math.random() * 0.5,
    });
  }
  return flakes;
}

function makeEmbers(count, w, h) {
  const embers = [];
  for (let i = 0; i < count; i += 1) {
    embers.push({
      x: Math.random() * w,
      y: h - Math.random() * h * 0.25,
      r: 1 + Math.random() * 2.6,
      vy: -(16 + Math.random() * 34), // px/sec upward
      life: Math.random(), // 0..1 progress
      drift: 8 + Math.random() * 22,
      driftPhase: Math.random() * TAU,
      hue: 18 + Math.random() * 22, // 18-40 -> orange/amber
      alpha: 0.25 + Math.random() * 0.45,
    });
  }
  return embers;
}

function drawStarFlake(ctx, f, coldGust) {
  const glow = Math.min(1, 0.35 + coldGust * 0.6);
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(f.angle);
  ctx.strokeStyle = `rgba(225, 246, 255, ${f.alpha})`;
  ctx.lineWidth = Math.max(0.7, f.r * 0.34);
  ctx.lineCap = "round";
  ctx.shadowColor = `rgba(140, 220, 255, ${0.55 * glow})`;
  ctx.shadowBlur = 6 + f.r * (1 + coldGust * 1.6);
  ctx.beginPath();
  for (let s = 0; s < 6; s += 1) {
    const a = (s / 6) * TAU;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * f.r, Math.sin(a) * f.r);
    // tiny tip branch for the star shape
    const ba = a + 0.5;
    ctx.moveTo(Math.cos(a) * f.r * 0.6, Math.sin(a) * f.r * 0.6);
    ctx.lineTo(Math.cos(ba) * f.r * 0.8, Math.sin(ba) * f.r * 0.8);
  }
  ctx.stroke();
  ctx.restore();
}

function drawEmber(ctx, e) {
  const fade = Math.sin(Math.PI * Math.min(1, Math.max(0, e.life)));
  const alpha = e.alpha * fade;
  ctx.save();
  ctx.beginPath();
  ctx.arc(e.x, e.y, e.r * (0.6 + fade * 0.6), 0, TAU);
  ctx.fillStyle = `hsla(${e.hue}, 95%, 62%, ${alpha})`;
  ctx.shadowColor = `hsla(${e.hue}, 100%, 55%, ${alpha})`;
  ctx.shadowBlur = 8 + e.r * 4;
  ctx.fill();
  ctx.restore();
}

function drawHearthShimmer(ctx, w, h, t) {
  const breathe = 0.5 + 0.5 * Math.sin(t * 0.0011);
  const grad = ctx.createLinearGradient(0, h, 0, h * 0.68);
  grad.addColorStop(0, `rgba(255, 120, 40, ${0.14 + breathe * 0.07})`);
  grad.addColorStop(0.45, `rgba(255, 160, 70, ${0.05 + breathe * 0.03})`);
  grad.addColorStop(1, "rgba(255, 160, 70, 0)");
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = grad;
  ctx.fillRect(0, h * 0.66, w, h * 0.34);
  ctx.restore();
}

export default function WinterAtmosphere({ mode = "snow" }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const modeRef = useRef(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");

    let w = window.innerWidth;
    let h = window.innerHeight;
    let flakes = [];
    let embers = [];
    let last = performance.now();
    const reduced = prefersReducedMotion();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const area = w * h;
      flakes = makeSnow(Math.min(110, Math.round(area / 16000)), w, h);
      embers = makeEmbers(Math.min(90, Math.round(area / 22000)), w, h);
    };

    resize();
    window.addEventListener("resize", resize);

    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); // clamp for tab switches
      last = now;
      ctx.clearRect(0, 0, w, h);
      const m = modeRef.current;

      if (m === "fire") {
        drawHearthShimmer(ctx, w, h, now);
        for (const e of embers) {
          e.life += dt * (0.12 + Math.abs(e.vy) / 300);
          if (e.life >= 1 || e.y < h * 0.6) {
            // respawn near the bottom edge
            e.x = Math.random() * w;
            e.y = h - 4 - Math.random() * 40;
            e.life = 0;
            e.vy = -(16 + Math.random() * 34);
            e.r = 1 + Math.random() * 2.6;
          }
          e.y += e.vy * dt;
          e.x += Math.sin(e.driftPhase + now * 0.0016) * e.drift * dt;
          drawEmber(ctx, e);
        }
      } else {
        // Cold-wind gust: slow, sweeping lateral force across the screen.
        const gust =
          Math.sin(now * 0.00021) * 0.6 +
          Math.sin(now * 0.00047 + 1.7) * 0.4;
        for (const f of flakes) {
          f.y += f.vy * dt;
          f.x += (gust * 46 + Math.sin(f.swayPhase + now * 0.0009) * f.sway) * dt;
          f.angle += f.spin * dt;
          if (f.y - f.r > h + 8) {
            f.y = -f.r - 8;
            f.x = Math.random() * w;
          }
          if (f.x < -f.r * 2) f.x = w + f.r;
          if (f.x > w + f.r * 2) f.x = -f.r;
          drawStarFlake(ctx, f, Math.abs(gust));
        }
      }

      rafRef.current = window.requestAnimationFrame(frame);
    };

    if (reduced) {
      // Draw one calm static frame for users who prefer reduced motion.
      ctx.clearRect(0, 0, w, h);
      if (modeRef.current === "fire") {
        drawHearthShimmer(ctx, w, h, performance.now());
      } else {
        for (const f of flakes) drawStarFlake(ctx, f, 0.2);
      }
    } else {
      rafRef.current = window.requestAnimationFrame(frame);
    }

    return () => {
      window.cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`winter-atmosphere atmo-${mode}`}
      aria-hidden="true"
    />
  );
}
