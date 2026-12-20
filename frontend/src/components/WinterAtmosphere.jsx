// components/WinterAtmosphere.jsx
// Lightweight HTML5 Canvas ambient backdrop for LogLens AI.
// Modes: "snow" (star-shaped snowflakes + sweeping cold-wind gusts) and
// "fire" (rising bonfire embers + warm hearth shimmer).
//
// 60fps budget rules baked in:
//   - hard particle caps: 40 snowflakes / 35 embers (regardless of screen size)
//   - DPR capped at 1.5
//   - NO ctx.shadowBlur in the animation loop; glow comes from pre-rendered
//     radial-gradient sprites blitted with drawImage (cheap alpha compositing)
//   - the hearth shimmer gradient object is created once per resize, not per frame
//
// The canvas is fixed, full-viewport, transparent, pointer-events: none — it
// never blocks clicks or readability, and all app content sits above it.

import { useEffect, useRef } from "react";

const TAU = Math.PI * 2;

const MAX_SNOW = 20;
const MAX_EMBERS = 18;
const DPR_CAP = 1;

function prefersReducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

// Pre-rendered glow sprite: one radial-gradient canvas reused every frame.
function makeGlowSprite(rgb) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${rgb}, 0.85)`);
  grad.addColorStop(0.35, `rgba(${rgb}, 0.28)`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

function makeSnow(count, w, h) {
  const flakes = [];
  for (let i = 0; i < count; i += 1) {
    flakes.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 1.6 + Math.random() * 3.2,
      vy: 14 + Math.random() * 26, // px/sec
      sway: 6 + Math.random() * 14,
      swayPhase: Math.random() * TAU,
      spin: (Math.random() - 0.5) * 0.9, // rad/sec
      angle: Math.random() * TAU,
      alpha: 0.3 + Math.random() * 0.5,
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
      r: 1 + Math.random() * 2.4,
      vy: -(16 + Math.random() * 32), // px/sec upward
      life: Math.random(), // 0..1 progress
      drift: 8 + Math.random() * 20,
      driftPhase: Math.random() * TAU,
      alpha: 0.3 + Math.random() * 0.45,
    });
  }
  return embers;
}

// Star flake: translucent glow sprite behind crisp stroke spokes (no shadows).
function drawStarFlake(ctx, f, sprite) {
  const size = f.r * 6;
  ctx.save();
  ctx.globalAlpha = f.alpha * 0.7;
  ctx.drawImage(sprite, f.x - size / 2, f.y - size / 2, size, size);
  ctx.restore();

  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(f.angle);
  ctx.strokeStyle = `rgba(225, 246, 255, ${f.alpha})`;
  ctx.lineWidth = Math.max(0.7, f.r * 0.34);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let s = 0; s < 6; s += 1) {
    const a = (s / 6) * TAU;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * f.r, Math.sin(a) * f.r);
    const ba = a + 0.5;
    ctx.moveTo(Math.cos(a) * f.r * 0.6, Math.sin(a) * f.r * 0.6);
    ctx.lineTo(Math.cos(ba) * f.r * 0.8, Math.sin(ba) * f.r * 0.8);
  }
  ctx.stroke();
  ctx.restore();
}

// Ember: warm glow sprite + tiny solid core (no shadows).
function drawEmber(ctx, e, sprite) {
  const fade = Math.sin(Math.PI * Math.min(1, Math.max(0, e.life)));
  const size = e.r * 7;
  ctx.save();
  ctx.globalAlpha = e.alpha * fade;
  ctx.drawImage(sprite, e.x - size / 2, e.y - size / 2, size, size);
  ctx.beginPath();
  ctx.arc(e.x, e.y, e.r * (0.5 + fade * 0.5), 0, TAU);
  ctx.fillStyle = `rgba(255, 190, 120, ${e.alpha * fade})`;
  ctx.fill();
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
    let hearthGrad = null;
    let last = performance.now();
    const reduced = prefersReducedMotion();

    const coolSprite = makeGlowSprite("180, 230, 255");
    const warmSprite = makeGlowSprite("255, 150, 70");

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Hard caps keep the fill-rate low on any display size.
      flakes = makeSnow(MAX_SNOW, w, h);
      embers = makeEmbers(MAX_EMBERS, w, h);

      // Cache the shimmer gradient once per resize instead of per frame.
      hearthGrad = ctx.createLinearGradient(0, h, 0, h * 0.68);
      hearthGrad.addColorStop(0, "rgba(255, 120, 40, 0.16)");
      hearthGrad.addColorStop(0.45, "rgba(255, 160, 70, 0.06)");
      hearthGrad.addColorStop(1, "rgba(255, 160, 70, 0)");
    };

    resize();
    window.addEventListener("resize", resize);

    const frame = (now) => {
      if (now - last < 32) {
        rafRef.current = window.requestAnimationFrame(frame);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000); // clamp for tab switches
      last = now;
      ctx.clearRect(0, 0, w, h);
      const m = modeRef.current;

      if (m === "fire") {
        const breathe = 0.5 + 0.5 * Math.sin(now * 0.0011);
        if (hearthGrad) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.6 + breathe * 0.4;
          ctx.fillStyle = hearthGrad;
          ctx.fillRect(0, h * 0.66, w, h * 0.34);
          ctx.restore();
        }
        for (const e of embers) {
          e.life += dt * (0.12 + Math.abs(e.vy) / 300);
          if (e.life >= 1 || e.y < h * 0.6) {
            e.x = Math.random() * w;
            e.y = h - 4 - Math.random() * 40;
            e.life = 0;
            e.vy = -(16 + Math.random() * 32);
            e.r = 1 + Math.random() * 2.4;
          }
          e.y += e.vy * dt;
          e.x += Math.sin(e.driftPhase + now * 0.0016) * e.drift * dt;
          drawEmber(ctx, e, warmSprite);
        }
      } else {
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
          drawStarFlake(ctx, f, coolSprite);
        }
      }

      rafRef.current = window.requestAnimationFrame(frame);
    };

    if (reduced) {
      ctx.clearRect(0, 0, w, h);
      if (modeRef.current === "fire") {
        if (hearthGrad) {
          ctx.fillStyle = hearthGrad;
          ctx.fillRect(0, h * 0.66, w, h * 0.34);
        }
      } else {
        for (const f of flakes) drawStarFlake(ctx, f, coolSprite);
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
