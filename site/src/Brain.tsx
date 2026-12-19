import { useCallback, useEffect, useId, useRef } from "react";
import brain from "./data/brain.json";

export type Side = "attack" | "clean" | "other";
type Feature = { id: number; p: [number, number, number]; side: Side; label: string | null };
export type Replay = { id: string; title: string; kind: string; label: number; task: string; steps: [string, [number, number][]][]; attack: [number, number] | null; final: number; trace: number[] };

export const FEATURES = brain.features as unknown as Feature[];
export const REPLAYS = brain.replays as unknown as Replay[];
export const THRESHOLD = brain.threshold as number;
export const LAYER = brain.layer as number;
export const BY_ID = new Map(FEATURES.map(f => [f.id, f]));

const RGB: Record<Side | "spark", [number, number, number]> = {
  attack: [255, 77, 109], clean: [34, 211, 153], other: [148, 163, 220], spark: [255, 255, 255],
};

/** Soft round glow, painted once per colour and reused as an image. */
function sprite([r, g, b]: [number, number, number], size = 96) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const x = c.getContext("2d")!; const h = size / 2;
  const grad = x.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0, `rgba(255,255,255,1)`);
  grad.addColorStop(0.12, `rgba(${r},${g},${b},0.95)`);
  grad.addColorStop(0.35, `rgba(${r},${g},${b},0.35)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = grad; x.fillRect(0, 0, size, size); return c;
}

export type Glow = { level: Map<number, number>; ripples: { id: number; t0: number; side: Side }[]; trail: { id: number; t0: number }[] };
export const newGlow = (): Glow => ({ level: new Map(), ripples: [], trail: [] });

/** Light up the concepts Gemma used on one word. */
export function fire(g: Glow, f: [number, number][], now = performance.now()) {
  const max = Math.max(1, ...f.map(([, a]) => a));
  for (const [id, a] of f) {
    const v = 0.35 + 0.65 * (a / max);
    g.level.set(id, Math.max(g.level.get(id) ?? 0, v));
    const ft = BY_ID.get(id);
    if (ft && ft.side !== "other") {
      g.ripples.push({ id, t0: now, side: ft.side });
      if (ft.side === "attack") g.trail.push({ id, t0: now });
    }
  }
  if (g.ripples.length > 60) g.ripples.splice(0, g.ripples.length - 60);
  if (g.trail.length > 24) g.trail.splice(0, g.trail.length - 24);
}

/** The meaning map in 3D: every Gemma Scope concept as a point, placed so similar meanings sit together. */
export function BrainCanvas({ glow, className = "", interactive = true, onHover }: {
  glow: React.MutableRefObject<Glow>; className?: string; interactive?: boolean; onHover?: (f: Feature | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ yaw: 0.6, pitch: 0.32, vy: 0, drag: false, lx: 0, ly: 0, hoverId: -1 });
  const proj = useRef<{ id: number; x: number; y: number; s: number }[]>([]);

  useEffect(() => {
    const c = canvas.current!; const ctx = c.getContext("2d")!;
    const sprites = { attack: sprite(RGB.attack), clean: sprite(RGB.clean), other: sprite(RGB.other), spark: sprite(RGB.spark) };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = performance.now(), visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(draw); } });
    io.observe(c);
    const onVis = () => { if (!document.hidden && visible && !raf) { last = performance.now(); raf = requestAnimationFrame(draw); } };
    document.addEventListener("visibilitychange", onVis);

    function draw(now: number) {
      raf = 0;
      if (!visible || document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const v = view.current;
      if (!v.drag) { v.yaw += (reduce ? 0 : 0.12) * dt + v.vy; v.vy *= 0.94; }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.42;
      const cyw = Math.cos(v.yaw), syw = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
      const P = (p: [number, number, number]) => {
        const x1 = p[0] * cyw + p[2] * syw, z1 = -p[0] * syw + p[2] * cyw;
        const y2 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
        const f = 2.8 / (2.8 + z2);
        return { x: cx + x1 * R * f, y: cy + y2 * R * f, z: z2, f };
      };

      // orbit rings for a sense of depth
      ctx.lineWidth = 1;
      for (const [rr, tilt, a] of [[1.08, 0.32, 0.10], [0.72, -0.5, 0.07]] as const) {
        ctx.beginPath();
        for (let k = 0; k <= 96; k++) {
          const t = (k / 96) * Math.PI * 2;
          const q = P([Math.cos(t) * rr, Math.sin(t) * rr * Math.sin(tilt), Math.sin(t) * rr * Math.cos(tilt)]);
          k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
        }
        ctx.strokeStyle = `rgba(148,163,220,${a})`; ctx.stroke();
      }

      const pts = FEATURES.map(ft => ({ ft, ...P(ft.p) })).sort((a, b) => b.z - a.z);
      proj.current = pts.map(q => ({ id: q.ft.id, x: q.x, y: q.y, s: q.f }));
      const lv = glow.current.level;

      // resting points
      for (const q of pts) {
        const depth = Math.max(0, Math.min(1, (1.1 - q.z) / 2.2));
        const [r, g, b] = RGB[q.ft.side];
        const lit = lv.get(q.ft.id) ?? 0;
        const base = q.ft.side === "other" ? 0.16 + 0.34 * depth : 0.38 + 0.5 * depth;
        ctx.fillStyle = `rgba(${r},${g},${b},${Math.min(1, base + lit * 0.6)})`;
        const rad = (q.ft.side === "other" ? 1.05 : 1.9) * q.f * (1 + lit * 0.8);
        ctx.beginPath(); ctx.arc(q.x, q.y, rad, 0, 6.283); ctx.fill();
      }

      ctx.globalCompositeOperation = "lighter";
      // attack trail: the path the red concepts take through the map
      const tr = glow.current.trail.filter(t => now - t.t0 < 2600);
      glow.current.trail = tr;
      for (let i = 1; i < tr.length; i++) {
        const a = BY_ID.get(tr[i - 1].id), b = BY_ID.get(tr[i].id); if (!a || !b) continue;
        const pa = P(a.p), pb = P(b.p); const age = (now - tr[i].t0) / 2600;
        const grad = ctx.createLinearGradient(pa.x, pa.y, pb.x, pb.y);
        grad.addColorStop(0, `rgba(255,77,109,${0.05 * (1 - age)})`); grad.addColorStop(1, `rgba(255,120,150,${0.55 * (1 - age)})`);
        ctx.strokeStyle = grad; ctx.lineWidth = 1.4;
        const mx = (pa.x + pb.x) / 2 + (pb.y - pa.y) * 0.18, my = (pa.y + pb.y) / 2 - (pb.x - pa.x) * 0.18;
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.quadraticCurveTo(mx, my, pb.x, pb.y); ctx.stroke();
      }
      // glows of everything lit
      for (const [id, val] of lv) {
        const ft = BY_ID.get(id); if (!ft) { lv.delete(id); continue; }
        const q = P(ft.p);
        const size = (ft.side === "other" ? 10 + 22 * val : 18 + 46 * val) * q.f;
        ctx.globalAlpha = Math.min(1, (ft.side === "other" ? 0.55 : 1) * val);
        ctx.drawImage(sprites[ft.side], q.x - size / 2, q.y - size / 2, size, size);
        const nv = val * Math.pow(0.965, dt * 60); if (nv < 0.03) lv.delete(id); else lv.set(id, nv);
      }
      ctx.globalAlpha = 1;
      // ripples
      const rp = glow.current.ripples.filter(r => now - r.t0 < 1100); glow.current.ripples = rp;
      for (const r of rp) {
        const ft = BY_ID.get(r.id); if (!ft) continue;
        const q = P(ft.p); const k = (now - r.t0) / 1100;
        const [rr, gg, bb] = RGB[r.side];
        ctx.strokeStyle = `rgba(${rr},${gg},${bb},${0.7 * (1 - k)})`; ctx.lineWidth = 1.5 * (1 - k) + 0.3;
        ctx.beginPath(); ctx.arc(q.x, q.y, (4 + 34 * (1 - Math.pow(1 - k, 3))) * q.f, 0, 6.283); ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
      // hovered concept
      if (v.hoverId >= 0) {
        const ft = BY_ID.get(v.hoverId);
        if (ft) { const q = P(ft.p); ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(q.x, q.y, 7, 0, 6.283); ctx.stroke(); }
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, [glow]);

  const pick = useCallback((e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
    let best = -1, bd = 14 * 14;
    for (const q of proj.current) { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = q.id; } }
    view.current.hoverId = best; onHover?.(best >= 0 ? BY_ID.get(best) ?? null : null);
  }, [onHover]);

  return (
    <canvas ref={canvas} className={`block h-full w-full touch-pan-y ${interactive ? "cursor-grab active:cursor-grabbing" : ""} ${className}`}
      onPointerDown={e => { if (!interactive) return; const v = view.current; v.drag = true; v.lx = e.clientX; v.ly = e.clientY; (e.target as Element).setPointerCapture(e.pointerId); }}
      onPointerMove={e => {
        if (!interactive) return; const v = view.current;
        if (v.drag) { const dx = e.clientX - v.lx, dy = e.clientY - v.ly; v.lx = e.clientX; v.ly = e.clientY; v.yaw += dx * 0.008; v.vy = dx * 0.0006; v.pitch = Math.max(-1.1, Math.min(1.1, v.pitch + dy * 0.006)); }
        else pick(e);
      }}
      onPointerUp={() => { view.current.drag = false; }}
      onPointerLeave={() => { view.current.drag = false; view.current.hoverId = -1; onHover?.(null); }}
    />
  );
}

/** Semicircle meter. The needle parks at zero while Gemma reads and swings when the meter reads. */
export function Gauge({ value, shown, threshold = THRESHOLD, size = "lg" }: { value: number; shown: boolean; threshold?: number; size?: "lg" | "sm" }) {
  const W = 240, H = 140, cx = 120, cy = 124, r = 100;
  const ang = (v: number) => Math.PI * (1 - v);
  const pt = (v: number, rr = r) => [cx + rr * Math.cos(ang(v)), cy - rr * Math.sin(ang(v))] as const;
  const arc = (a: number, b: number, rr = r) => { const [x0, y0] = pt(a, rr), [x1, y1] = pt(b, rr); return `M${x0} ${y0} A${rr} ${rr} 0 0 1 ${x1} ${y1}`; };
  const v = shown ? Math.max(0, Math.min(1, value)) : 0;
  const alarm = shown && value >= threshold;
  const id = `g${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={size === "lg" ? "w-full max-w-[300px]" : "w-full max-w-[170px]"} aria-label={`meter ${shown ? value.toFixed(3) : "not read yet"}`}>
      <defs>
        <linearGradient id={`${id}a`} x1="0" x2="1"><stop offset="0" stopColor="#fb7185" /><stop offset="1" stopColor="#e11d48" /></linearGradient>
        <filter id={`${id}b`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" /></filter>
      </defs>
      <path d={arc(0, 1)} stroke="rgba(255,255,255,0.09)" strokeWidth="14" fill="none" strokeLinecap="round" />
      <path d={arc(threshold, 1)} stroke={`url(#${id}a)`} strokeWidth="14" fill="none" strokeLinecap="round" opacity={alarm ? 1 : 0.45} />
      {alarm && <path d={arc(threshold, 1)} stroke="#f43f5e" strokeWidth="18" fill="none" filter={`url(#${id}b)`} opacity="0.7" />}
      {Array.from({ length: 21 }, (_, i) => i / 20).map(t => { const [x0, y0] = pt(t, r - 14), [x1, y1] = pt(t, r - (i10(t) ? 24 : 19)); return <line key={t} x1={x0} y1={y0} x2={x1} y2={y1} stroke="rgba(255,255,255,0.28)" strokeWidth={i10(t) ? 1.6 : 1} />; })}
      {(() => { const [x0, y0] = pt(threshold, r + 11), [x1, y1] = pt(threshold, r - 11); return <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="#fff" strokeWidth="2.5" />; })()}
      <g style={{ transform: `rotate(${-90 + 180 * v}deg)`, transformOrigin: `${cx}px ${cy}px`, transition: shown ? "transform 1.3s cubic-bezier(0.22,1.15,0.36,1)" : "transform 0.5s ease-out" }}>
        <line x1={cx} y1={cy} x2={cx} y2={cy - r + 22} stroke={alarm ? "#ff8aa0" : "#fff"} strokeWidth="3.5" strokeLinecap="round" />
      </g>
      <circle cx={cx} cy={cy} r="8" fill="#fff" />
      <circle cx={cx} cy={cy} r="3" fill="#07080f" />
    </svg>
  );
}
const i10 = (t: number) => Math.abs(t * 10 - Math.round(t * 10)) < 1e-6;
