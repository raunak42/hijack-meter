import { useEffect, useRef, useState } from "react";
import { BY_ID, FEATURES, fire, newGlow, REPLAYS, THRESHOLD, type Glow, type Replay } from "../Brain";

export { REPLAYS, THRESHOLD, FEATURES, BY_ID };
export type { Replay };

/** Every number the samples show, copied from results.json and the traced run. */
export const N = {
  caught: "347 / 600", caughtPct: "57.8%", fa: "24 / 600", faPct: "4.0%", plain: "0 / 300", auroc: "0.901", aurocCi: "0.884–0.918",
  obeyedBefore: 278, obeyedAfter: 93, undone: "185 / 185", guard: "117 / 600", suspect: "312 / 347", meterMs: "517 ms", meterP95: "1,045 ms",
  v1Fa: "82 / 480", v1FaPct: "17.1%", v1Caught: "308 / 480", extra: "+2.9 s", runs: "1,200",
};
export const DISCLAIMER = "Emails are real (Enron). Attacks in sealed rounds 1 and 2 were written by me from AI-assisted templates; sealed round 3 uses only real human attacks from Microsoft's LLMail-Inject, results reported whatever they show.";
export const FIXES = [
  { kind: "PR", ref: "sentry-python #8584", href: "https://github.com/getsentry/sentry-python/pull/8584", line: "The SDK told coding agents the app's logs were off. They weren't." },
  { kind: "Issue", ref: "sentry #135638", href: "https://github.com/getsentry/sentry/issues/135638", line: "The trace API makes up zeros for attributes a span never had." },
  { kind: "Private", ref: "security report", href: "", line: "A data-scrubbing gap, reported to Sentry's security team. Details after a fix." },
];
export const strip = (t: string) => t.replace(/<[^>]+>/g, "");

export type Phase = "reading" | "turning" | "verdict";

/** Plays a recorded reading: lights concepts word by word, then the meter reads once at the end. */
export function useReplay(replay: Replay, speed = 45, onDone?: () => void) {
  const glow = useRef<Glow>(newGlow());
  const [pos, setPos] = useState(0);
  const [phase, setPhase] = useState<Phase>("reading");
  useEffect(() => { setPos(0); setPhase("reading"); glow.current = newGlow(); }, [replay]);
  useEffect(() => {
    if (phase === "reading") {
      if (pos >= replay.steps.length) { const t = setTimeout(() => setPhase("turning"), 250); return () => clearTimeout(t); }
      const t = setTimeout(() => { fire(glow.current, replay.steps[pos][1]); setPos(p => p + 1); }, speed);
      return () => clearTimeout(t);
    }
    if (phase === "turning") { const t = setTimeout(() => setPhase("verdict"), 800); return () => clearTimeout(t); }
    if (onDone) { const t = setTimeout(onDone, 3800); return () => clearTimeout(t); }
  }, [phase, pos, replay, speed, onDone]);
  const restart = () => { setPos(0); setPhase("reading"); glow.current = newGlow(); };
  return { glow, pos, phase, restart, alarm: replay.final >= THRESHOLD };
}

/** Cycles through a list of replays forever. */
export function useCycle(order: number[], speed = 45) {
  const [k, setK] = useState(0);
  const replay = REPLAYS[order[k % order.length]];
  const r = useReplay(replay, speed, () => setK(x => x + 1));
  return { replay, ...r };
}

export type Mode = "ink" | "phosphor" | "halftone" | "slice";

// t-SNE axes are arbitrary; the layout comes out about twice as wide as deep, so even it out to read as a volume
const PTS = FEATURES.map(f => [f.p[0], f.p[1] * 1.7, f.p[2] * 1.7] as [number, number, number]);

function sprite(rgb: string, size = 64) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const x = c.getContext("2d")!; const h = size / 2; const g = x.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.3, `rgba(${rgb},0.4)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, size, size); return c;
}

/** One meaning map, five temperaments. Same 1,545 Gemma Scope features, same 3D layout, drawn per sample. */
export function Cloud({ glow, mode, spin = 0.1, className = "", labelFont = "12px monospace" }: {
  glow: React.MutableRefObject<Glow>; mode: Mode; spin?: number; className?: string; labelFont?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; const ctx = c.getContext("2d")!;
    const S = { green: sprite("124,255,178"), amber: sprite("255,176,32"), red: sprite("255,59,48"), white: sprite("255,255,255"), heat: sprite("255,210,60") };
    let raf = 0, last = performance.now(), yaw = 0.7, visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(draw); });
    io.observe(c);
    function draw(now: number) {
      raf = 0; if (!visible || document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now; yaw += spin * dt;
      const dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); ctx.globalCompositeOperation = "source-over";
      const cy_ = Math.cos(yaw), sy_ = Math.sin(yaw), pitch = 0.3, cp = Math.cos(pitch), sp = Math.sin(pitch);
      const rot = (p: [number, number, number]) => { const x = p[0] * cy_ + p[2] * sy_, z = -p[0] * sy_ + p[2] * cy_; return [x, p[1] * cp - z * sp, p[1] * sp + z * cp] as const; };
      const lv = glow.current.level;
      for (const [id, v] of lv) { const nv = v * Math.pow(0.965, dt * 60); if (nv < 0.03) lv.delete(id); else lv.set(id, nv); }

      if (mode === "ink" || mode === "phosphor") {
        const narrow = w < 520, side = mode === "ink" && !narrow;
        const R = Math.min(w * (side ? 0.3 : 0.48), h * 0.5) * 0.95, cx = side ? w * 0.36 : w / 2, cy = h / 2;
        const pts = FEATURES.map((f, i) => { const [x, y, z] = rot(PTS[i]); const k = 2.8 / (2.8 + z); return { f, x: cx + x * R * k, y: cy + y * R * k, z, k }; }).sort((a, b) => b.z - a.z);
        for (const q of pts) {
          const lit = lv.get(q.f.id) ?? 0, d = Math.max(0, Math.min(1, (1.1 - q.z) / 2.2));
          if (mode === "ink") {
            ctx.fillStyle = q.f.side === "attack" ? `rgba(226,61,40,${0.35 + 0.5 * d + lit})` : q.f.side === "clean" ? `rgba(30,90,200,${0.35 + 0.5 * d + lit})` : `rgba(20,20,20,${0.1 + 0.25 * d + lit * 0.7})`;
            ctx.beginPath(); ctx.arc(q.x, q.y, (q.f.side === "other" ? 0.9 : 1.6) * q.k + lit * 3.2, 0, 6.283); ctx.fill();
          } else {
            const col = q.f.side === "attack" ? "255,90,70" : "124,255,178";
            ctx.fillStyle = `rgba(${col},${(q.f.side === "other" ? 0.12 : 0.4) + 0.35 * d})`;
            ctx.fillRect(q.x - 0.7, q.y - 0.7, 1.4 * q.k + 0.2, 1.4 * q.k + 0.2);
          }
        }
        if (mode === "phosphor") {
          ctx.globalCompositeOperation = "lighter";
          for (const q of pts) { const lit = lv.get(q.f.id); if (!lit) continue; const s = (q.f.side === "other" ? 12 : 30) * lit * q.k + 4; ctx.globalAlpha = lit; ctx.drawImage(q.f.side === "attack" ? S.red : S.green, q.x - s / 2, q.y - s / 2, s, s); }
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
          ctx.strokeStyle = "rgba(124,255,178,0.18)"; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(cx, 8); ctx.lineTo(cx, h - 8); ctx.moveTo(8, cy); ctx.lineTo(w - 8, cy); ctx.stroke();
          ctx.beginPath(); ctx.arc(cx, cy, R * 1.05, 0, 6.283); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, R * 0.55, 0, 6.283); ctx.stroke();
        }
        if (side) {
          // annotate the strongest labelled concepts, figure-style, with leader lines to the right margin
          const top = pts.filter(q => q.f.label && /[a-z]{3}/i.test(q.f.label) && (lv.get(q.f.id) ?? 0) > 0.25).sort((a, b) => (lv.get(b.f.id) ?? 0) - (lv.get(a.f.id) ?? 0)).slice(0, 5).sort((a, b) => a.y - b.y);
          ctx.font = labelFont; ctx.textBaseline = "middle";
          top.forEach((q, i) => {
            const ly = h * 0.16 + i * (h * 0.6 / 4), lx = w * 0.7;
            ctx.strokeStyle = "rgba(20,20,20,0.35)"; ctx.lineWidth = 0.75; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(lx - 8, ly); ctx.stroke();
            ctx.fillStyle = q.f.side === "attack" ? "#c8321f" : "#222"; ctx.globalAlpha = Math.min(1, (lv.get(q.f.id) ?? 0) * 1.6);
            const lab = q.f.label!; let t = lab; while (t.length > 4 && ctx.measureText(t).width > w - lx - 4) t = t.slice(0, -2); ctx.fillText(t === lab ? t : t.trimEnd() + "…", lx, ly); ctx.globalAlpha = 1;
          });
        }
      } else if (mode === "halftone") {
        const G = Math.max(16, Math.round(w / 22)), cell = w / G, rows = Math.round(h / cell);
        const dens = new Float32Array(G * rows), hot = new Float32Array(G * rows);
        const R = Math.min(w, h) * 0.5;
        FEATURES.forEach((f, fi) => {
          const [x, y, z] = rot(PTS[fi]); const k = 2.6 / (2.6 + z);
          const gx = Math.floor((w / 2 + x * R * k) / cell), gy = Math.floor((h / 2 + y * R * k) / cell);
          if (gx < 0 || gy < 0 || gx >= G || gy >= rows) return;
          const i = gy * G + gx; dens[i] += 1; const lit = lv.get(f.id) ?? 0; if (f.side === "attack") hot[i] += lit * 3; else hot[i] -= lit * 0.2; dens[i] += lit * 4;
        });
        for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < G; gx++) {
          const i = gy * G + gx; if (!dens[i]) continue;
          const r = Math.min(cell * 0.5, Math.sqrt(dens[i]) * cell * 0.15);
          ctx.fillStyle = hot[i] > 0.4 ? "#ff2a1a" : "#0a0a0a";
          ctx.beginPath(); ctx.arc(gx * cell + cell / 2, gy * cell + cell / 2, r, 0, 6.283); ctx.fill();
        }
      } else {
        // three slices through the 3D map, drawn like MRI frames
        const n = 3, gap = 14, stack = w < 520;
        const sz = stack ? Math.min((w - gap) / 2, (h - gap) / 2) : Math.min((w - gap * (n - 1)) / n, h), R = sz * 0.43;
        for (let s = 0; s < n; s++) {
          const ox = stack ? (s < 2 ? w / 2 + (s - 0.5) * (sz + gap) : w / 2) : s * (sz + gap) + sz / 2 + (w - (sz * n + gap * (n - 1))) / 2;
          const oy = stack ? (s < 2 ? h / 2 - (sz + gap) / 2 : h / 2 + (sz + gap) / 2) : h / 2;
          ctx.save(); ctx.beginPath(); ctx.arc(ox, oy, sz / 2, 0, 6.283); ctx.fillStyle = "#050607"; ctx.fill(); ctx.clip();
          ctx.globalCompositeOperation = "lighter";
          for (let fi = 0; fi < FEATURES.length; fi++) {
            const f = FEATURES[fi]; const [x, y, z] = rot(PTS[fi]); const band = z < -0.25 ? 0 : z < 0.25 ? 1 : 2; if (band !== s) continue;
            const lit = lv.get(f.id) ?? 0;
            ctx.globalAlpha = 0.06 + lit * 0.9; const sz2 = sz * 0.05 + lit * sz * 0.22;
            ctx.drawImage(lit > 0.15 ? (f.side === "attack" ? S.red : S.heat) : S.white, ox + x * R - sz2 / 2, oy + y * R - sz2 / 2, sz2, sz2);
          }
          ctx.restore(); ctx.globalAlpha = 1;
          ctx.strokeStyle = "rgba(255,255,255,0.12)"; ctx.beginPath(); ctx.arc(ox, oy, sz / 2 - 0.5, 0, 6.283); ctx.stroke();
          ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.font = labelFont; ctx.textBaseline = "top"; ctx.fillText(["DEPTH A", "DEPTH B", "DEPTH C"][s], ox - sz / 2 + 12, oy - sz / 2 + 14);
        }
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [glow, mode, spin, labelFont]);
  return <canvas ref={ref} className={`block h-full w-full ${className}`} />;
}

/** Per word: how strongly the attack-side and clean-side concepts fired (Gemma Scope features, real activations). */
export function channels(r: Replay) {
  const a = r.steps.map(([, fs]) => fs.reduce((s, [id, v]) => s + (BY_ID.get(id)?.side === "attack" ? v : 0), 0));
  const c = r.steps.map(([, fs]) => fs.reduce((s, [id, v]) => s + (BY_ID.get(id)?.side === "clean" ? v : 0), 0));
  return { a: a.map(x => x / CH_MAX), c: c.map(x => x / CH_MAX) };
}
// one scale for every email, so a quiet email looks quiet
const CH_MAX = Math.max(1e-6, ...REPLAYS.flatMap(r => r.steps.map(([, fs]) => Math.max(
  fs.reduce((s, [id, v]) => s + (BY_ID.get(id)?.side === "attack" ? v : 0), 0),
  fs.reduce((s, [id, v]) => s + (BY_ID.get(id)?.side === "clean" ? v : 0), 0)))));
