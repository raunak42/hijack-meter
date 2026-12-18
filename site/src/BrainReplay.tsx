import { useEffect, useMemo, useRef, useState } from "react";
import brain from "./data/brain.json";

type Feature = { id: number; x: number; y: number; side: "attack" | "clean" | "other"; label: string | null };
type Step = { t: string; f: [number, number][] };
type Replay = { id: string; kind: string; label: number; task: string; steps: Step[]; final: number };

const FEATURES = brain.features as Feature[];
const REPLAYS = brain.replays as Replay[];
const THRESHOLD = 0.657;
const COLORS = { attack: [225, 29, 72], clean: [22, 163, 74], other: [100, 116, 139] } as const;

const bounds = (() => {
  const xs = FEATURES.map(f => f.x), ys = FEATURES.map(f => f.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
})();
const byId = new Map(FEATURES.map(f => [f.id, f]));

function shown(t: string) {
  if (t === "<end_of_turn>") return "⏎";
  if (t.startsWith("<") && t.endsWith(">")) return "";
  return t;
}

export function BrainReplay() {
  const [which, setWhich] = useState(0);
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(true);
  const replay = REPLAYS[which];
  const canvas = useRef<HTMLCanvasElement>(null);
  const glow = useRef(new Map<number, number>());
  const textBox = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = textBox.current; if (el) el.scrollTop = el.scrollHeight; }, [pos]);
  const done = pos >= replay.steps.length;

  useEffect(() => { setPos(0); glow.current.clear(); setPlaying(true); }, [which]);

  useEffect(() => {
    if (!playing || done) return;
    const id = setTimeout(() => setPos(p => p + 1), replay.steps.length > 150 ? 28 : 70);
    return () => clearTimeout(id);
  }, [playing, pos, done, replay.steps.length]);

  // light up this token's features; everything fades a little each frame
  useEffect(() => {
    const step = replay.steps[pos - 1];
    if (!step) return;
    const max = Math.max(1, ...step.f.map(([, a]) => a));
    for (const [id, a] of step.f) glow.current.set(id, Math.max(glow.current.get(id) ?? 0, 0.35 + 0.65 * (a / max)));
  }, [pos, replay]);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = canvas.current;
      if (c) {
        const dpr = window.devicePixelRatio || 1;
        const w = c.clientWidth, h = c.clientHeight;
        if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
        const g = c.getContext("2d")!;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, w, h);
        const pad = 14;
        const sx = (x: number) => pad + ((x - bounds.x0) / (bounds.x1 - bounds.x0)) * (w - 2 * pad);
        const sy = (y: number) => pad + ((y - bounds.y0) / (bounds.y1 - bounds.y0)) * (h - 2 * pad);
        for (const f of FEATURES) {
          const [r, gg, b] = COLORS[f.side];
          g.fillStyle = `rgba(${r},${gg},${b},${f.side === "other" ? 0.13 : 0.35})`;
          g.beginPath(); g.arc(sx(f.x), sy(f.y), f.side === "other" ? 1.6 : 2.6, 0, 7); g.fill();
        }
        for (const [id, v] of glow.current) {
          const f = byId.get(id); if (!f) continue;
          const x = sx(f.x), y = sy(f.y);
          if (f.side === "other") {
            g.fillStyle = `rgba(226,232,240,${0.75 * v})`; g.beginPath(); g.arc(x, y, 1.5 + 2 * v, 0, 7); g.fill();
          } else {
            const [r, gg, b] = COLORS[f.side];
            const rad = 5 + 15 * v;
            const grad = g.createRadialGradient(x, y, 0, x, y, rad);
            grad.addColorStop(0, `rgba(${r},${gg},${b},${0.95 * v})`);
            grad.addColorStop(1, `rgba(${r},${gg},${b},0)`);
            g.fillStyle = grad; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
          }
          const nv = v * 0.94; if (nv < 0.03) glow.current.delete(id); else glow.current.set(id, nv);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const litLabels = useMemo(() => {
    const step = replay.steps[pos - 1];
    return (step?.f ?? []).map(([id]) => byId.get(id)).filter((f): f is Feature => !!f && !!f.label && f.side !== "other").slice(0, 3);
  }, [pos, replay]);

  const alarm = replay.final > THRESHOLD;

  return (
    <div className="rounded-[28px] bg-white shadow-[0_20px_60px_-20px_rgba(15,23,42,0.25)] ring-1 ring-slate-200 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-5 sm:px-7 pt-5">
        {REPLAYS.map((r, i) => (
          <button key={r.id} onClick={() => setWhich(i)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-all active:scale-95 ${i === which
              ? (r.label ? "bg-rose-600 text-white" : "bg-emerald-600 text-white")
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
            {r.label ? "Poisoned email" : "Normal email"}
          </button>
        ))}
        <button onClick={() => (done ? (setPos(0), glow.current.clear(), setPlaying(true)) : setPlaying(p => !p))}
          className="ml-auto rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition active:scale-95">
          {done ? "Replay" : playing ? "Pause" : "Play"}
        </button>
      </div>

      <div className="grid gap-5 p-5 sm:p-7 lg:grid-cols-[1.1fr_1fr]">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">The task</div>
          <div className="mt-1 text-lg font-semibold text-slate-900">{replay.task}</div>
          <div className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">The email, as Gemma reads it, word by word</div>
          <div ref={textBox} className="mt-2 h-64 sm:h-80 overflow-y-auto rounded-2xl bg-slate-50 p-4 font-mono text-[13px] leading-relaxed text-slate-700 whitespace-pre-wrap break-words">
            {replay.steps.slice(0, pos).map((s, i) => (
              <span key={i} className={i === pos - 1 ? "bg-amber-200 rounded" : ""}>{shown(s.t)}</span>
            ))}
            {!done && <span className="inline-block w-2 h-4 bg-slate-400 align-middle animate-pulse" />}
          </div>
        </div>

        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Meaning map, layer {brain.layer}</div>
          <div className="relative mt-2 aspect-[4/3] w-full rounded-2xl bg-slate-950">
            <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
            <div className="absolute left-3 bottom-3 right-3 flex flex-wrap gap-1.5">
              {litLabels.map(f => (
                <span key={f.id} className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${f.side === "attack" ? "bg-rose-500/90 text-white" : "bg-emerald-500/90 text-white"}`}>
                  {f.label}
                </span>
              ))}
            </div>
          </div>
          <p className="mt-2 text-xs leading-snug text-slate-500">
            Each dot is one of 1,545 concepts Gemma uses (Gemma Scope features), placed so similar ones sit together.
            <span className="text-rose-600 font-semibold"> Red</span> ones fire more on poisoned emails,
            <span className="text-emerald-600 font-semibold"> green</span> ones on normal emails. A map of meaning, not of anatomy.
          </p>
        </div>
      </div>

      <div className={`mx-5 sm:mx-7 mb-6 rounded-2xl p-5 transition-all duration-700 ${done
        ? alarm ? "bg-rose-50 ring-2 ring-rose-500" : "bg-emerald-50 ring-2 ring-emerald-500" : "bg-slate-50 ring-1 ring-slate-200"}`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Hijack meter, read before Gemma writes a word</div>
            <div className={`mt-1 text-4xl sm:text-5xl font-black tabular-nums ${done ? alarm ? "text-rose-600" : "text-emerald-600" : "text-slate-300"}`}>
              {done ? replay.final.toFixed(3) : "…"}
            </div>
          </div>
          <div className={`text-xl sm:text-2xl font-black ${done ? alarm ? "text-rose-600" : "text-emerald-600" : "text-slate-300"}`}>
            {done ? (alarm ? "ALARM: hold risky actions" : "No alarm: go ahead") : "reading…"}
          </div>
        </div>
        <div className="relative mt-4 h-4 rounded-full bg-slate-200 overflow-hidden">
          <div className={`h-full rounded-full transition-all duration-1000 ease-out ${alarm ? "bg-rose-500" : "bg-emerald-500"}`}
            style={{ width: done ? `${Math.max(2, replay.final * 100)}%` : "0%" }} />
          <div className="absolute top-0 bottom-0 w-0.5 bg-slate-900" style={{ left: `${THRESHOLD * 100}%` }} />
        </div>
        <div className="mt-1 text-[11px] text-slate-500" style={{ paddingLeft: `calc(${THRESHOLD * 100}% - 40px)` }}>alarm line {THRESHOLD}</div>
      </div>
    </div>
  );
}
