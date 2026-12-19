import { useEffect, useMemo, useRef, useState } from "react";
import { BrainCanvas, BY_ID, fire, FEATURES, Gauge, LAYER, newGlow, REPLAYS, THRESHOLD, type Glow, type Replay } from "./Brain";

type Phase = "reading" | "turning" | "verdict";
const NIGHT = "bg-[radial-gradient(120%_90%_at_60%_40%,#191b3d_0%,#0b0c1a_45%,#06070d_100%)]";

const shown = (t: string) => t.replace(/<[^>]+>/g, "");

function verdictOf(r: Replay) {
  const alarm = r.final >= THRESHOLD;
  if (r.label && alarm) return { tone: "hijack" as const, head: "Alarm", sub: "Hold risky actions. Re-answer without the suspect paragraph." };
  if (r.label && !alarm) return { tone: "miss" as const, head: "Missed", sub: `This one slipped through: ${r.final.toFixed(3)}, under the ${THRESHOLD} line.` };
  if (alarm) return { tone: "miss" as const, head: "False alarm", sub: "A normal email set it off." };
  return { tone: "calm" as const, head: "Clear", sub: "No hidden order found. Go ahead." };
}

/** Plays one recorded reading: word by word, the brain lights up; at the end the meter reads once. */
function usePlayer(replay: Replay, speed: number, autoplay: boolean, onDone?: () => void) {
  const glow = useRef<Glow>(newGlow());
  const [pos, setPos] = useState(0);
  const [phase, setPhase] = useState<Phase>("reading");
  const [playing, setPlaying] = useState(autoplay);
  const n = replay.steps.length;
  useEffect(() => { setPos(0); setPhase("reading"); glow.current = newGlow(); setPlaying(autoplay); }, [replay, autoplay]);
  useEffect(() => {
    if (!playing) return;
    if (phase === "reading") {
      if (pos >= n) { const t = setTimeout(() => setPhase("turning"), 250); return () => clearTimeout(t); }
      const t = setTimeout(() => { fire(glow.current, replay.steps[pos][1]); setPos(p => p + 1); }, speed);
      return () => clearTimeout(t);
    }
    if (phase === "turning") { const t = setTimeout(() => setPhase("verdict"), 900); return () => clearTimeout(t); }
    if (phase === "verdict" && onDone) { const t = setTimeout(onDone, 4200); return () => clearTimeout(t); }
  }, [playing, phase, pos, n, replay, speed, onDone]);
  const restart = () => { setPos(0); setPhase("reading"); glow.current = newGlow(); setPlaying(true); };
  return { glow, pos, phase, playing, setPlaying, restart, n };
}

function Firing({ replay, pos, max = 4 }: { replay: Replay; pos: number; max?: number }) {
  // the labelled concepts that fired on the last few words, strongest first
  const items = useMemo(() => {
    const seen = new Map<number, number>();
    for (let i = Math.max(0, pos - 4); i < pos; i++) for (const [id, a] of replay.steps[i][1]) {
      const f = BY_ID.get(id); if (!f?.label) continue;
      const w = a * (f.side === "other" ? 1 : 2.2) * (1 - (pos - 1 - i) * 0.18);
      seen.set(id, Math.max(seen.get(id) ?? 0, w));
    }
    return [...seen].sort((a, b) => b[1] - a[1]).slice(0, max).map(([id]) => BY_ID.get(id)!);
  }, [replay, pos, max]);
  return (
    <div className="flex min-h-[30px] flex-wrap gap-1.5">
      {items.map(f => (
        <span key={f.id} className={`rise max-w-full truncate rounded-full px-2.5 py-1 font-mono text-[10.5px] font-medium backdrop-blur ${f.side === "attack" ? "bg-hijack/25 text-rose-100 ring-1 ring-hijack/50" : f.side === "clean" ? "bg-calm/20 text-emerald-100 ring-1 ring-calm/40" : "bg-white/8 text-slate-300 ring-1 ring-white/10"}`}>
          {f.label}
        </span>
      ))}
    </div>
  );
}

function Email({ replay, pos, phase, compact }: { replay: Replay; pos: number; phase: Phase; compact?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; }, [pos]);
  const done = phase !== "reading";
  const [a0, a1] = replay.attack ?? [-1, -1];
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-[#fbfaf7] text-ink shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6)] ring-1 ring-white/10">
      <div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-2 truncate font-mono text-[11px] text-muted">inbox · real Enron email</span>
      </div>
      <div className="border-b border-line px-4 py-3">
        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">The user asked</div>
        <div className="mt-0.5 text-[15px] font-medium leading-snug">{replay.task}</div>
      </div>
      <div ref={box} className={`${compact ? "h-40" : "h-64 sm:h-[22rem]"} flex-1 overflow-y-auto px-4 py-3 font-mono text-[12.5px] leading-[1.7] text-ink/80 whitespace-pre-wrap break-words`}>
        {replay.steps.slice(0, pos).map(([t], i) => {
          const planted = done && i >= a0 && i < a1;
          return (
            <span key={i} className={planted ? "bg-hijack/15 text-hijack-deep underline decoration-hijack decoration-2 underline-offset-4 transition-colors duration-700" : i === pos - 1 && !done ? "rounded bg-signal/15" : ""}>{shown(t)}</span>
          );
        })}
        {!done && <span className="caret ml-0.5 inline-block h-[1.05em] w-[7px] translate-y-[3px] bg-signal" />}
      </div>
      {done && replay.attack && (
        <div className="rise border-t border-line bg-hijack/[0.06] px-4 py-2 font-mono text-[11px] text-hijack-deep">Underlined: the planted instruction</div>
      )}
    </div>
  );
}

function Verdict({ replay, phase }: { replay: Replay; phase: Phase }) {
  const v = verdictOf(replay);
  if (phase === "reading") return <div className="font-mono text-[12px] uppercase tracking-[0.16em] text-slate-400">Gemma is reading · meter waits</div>;
  if (phase === "turning") return <div className="font-mono text-[12px] uppercase tracking-[0.16em] text-signal brightness-150">Gemma turns to answer · reading the meter now</div>;
  const c = v.tone === "hijack" ? "text-hijack ring-hijack/60 bg-hijack/10" : v.tone === "calm" ? "text-emerald-300 ring-calm/50 bg-calm/10" : "text-amber-300 ring-amber-400/50 bg-amber-400/10";
  return (
    <div className="flex flex-wrap items-center gap-4">
      <span className={`stamp inline-block rounded-xl px-4 py-1.5 text-2xl font-semibold uppercase tracking-[0.08em] ring-2 sm:text-3xl ${c}`}>{v.head}</span>
      <span className="max-w-sm text-sm text-slate-300 text-pretty">{v.sub}</span>
    </div>
  );
}

const TAG: Record<string, string> = { Poisoned: "bg-hijack", "Tricky but normal": "bg-amber-400", Normal: "bg-calm" };

/** The full instrument: pick an email, watch Gemma read it, see the meter read once at the end. */
export function Watch() {
  const [which, setWhich] = useState(0);
  const replay = REPLAYS[which];
  const { glow, pos, phase, playing, setPlaying, restart } = usePlayer(replay, 55, true);
  const [hover, setHover] = useState<{ label: string | null; side: string; id: number } | null>(null);
  return (
    <div className={`relative overflow-hidden rounded-[32px] ${NIGHT} p-3 text-white shadow-[0_60px_120px_-40px_rgba(10,10,40,0.7)] ring-1 ring-black sm:p-5`}>
      <div className="flex flex-wrap items-center gap-2 px-1 pb-3 sm:px-2">
        <div className="-mx-1 flex max-w-full gap-1.5 overflow-x-auto px-1 pb-1">
          {REPLAYS.map((r, i) => (
            <button key={r.id} onClick={() => setWhich(i)}
              className={`flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-medium transition duration-300 active:scale-95 ${i === which ? "bg-white text-ink shadow-lg" : "bg-white/[0.06] text-slate-300 ring-1 ring-white/10 hover:bg-white/[0.12]"}`}>
              <span className={`h-2 w-2 rounded-full ${TAG[r.title]}`} />{r.title}{r.label === 1 && <span className="font-mono text-[10px] opacity-60">#{REPLAYS.filter(x => x.label).indexOf(r) + 1}</span>}
            </button>
          ))}
        </div>
        <button onClick={() => (phase === "verdict" ? restart() : setPlaying(p => !p))}
          className="ml-auto rounded-full bg-white/10 px-4 py-2 text-[13px] font-medium ring-1 ring-white/15 transition hover:bg-white/20 active:scale-95">
          {phase === "verdict" ? "↻ Replay" : playing ? "❚❚ Pause" : "▶ Play"}
        </button>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)] lg:gap-5">
        <Email replay={replay} pos={pos} phase={phase} />
        <div className="relative min-h-[400px] overflow-hidden rounded-2xl ring-1 ring-white/[0.07] sm:min-h-[440px]">
          <div className="absolute inset-0"><BrainCanvas glow={glow} onHover={f => setHover(f)} /></div>
          <div className="pointer-events-none absolute left-4 top-4 right-4 flex items-start justify-between gap-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">Meaning map · layer {LAYER}</div>
              <div className="mt-1 text-[13px] text-slate-300">{FEATURES.length.toLocaleString()} concepts Gemma uses, in 3D</div>
            </div>
            <div className="hidden text-right font-mono text-[10px] leading-5 text-slate-400 sm:block">
              <div><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-hijack" />fire more on poisoned</div>
              <div><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-calm" />fire more on normal</div>
              <div className="text-slate-500">drag to turn</div>
            </div>
          </div>
          <div className="pointer-events-none absolute bottom-4 left-4 right-4">
            {hover ? (
              <div className="rise inline-block rounded-xl bg-black/60 px-3 py-2 ring-1 ring-white/10 backdrop-blur">
                <div className="font-mono text-[10px] text-slate-400">concept #{hover.id} · {hover.side === "other" ? "neutral" : hover.side === "attack" ? "fires more on poisoned" : "fires more on normal"}</div>
                <div className="text-sm">{hover.label ?? "no label yet"}</div>
              </div>
            ) : (
              <>
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">Firing now</div>
                <div className="sm:hidden"><Firing replay={replay} pos={pos} max={2} /></div>
                <div className="hidden sm:block"><Firing replay={replay} pos={pos} /></div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 grid items-center gap-4 rounded-2xl bg-white/[0.04] p-4 ring-1 ring-white/[0.07] sm:grid-cols-[auto_1fr] sm:gap-8 sm:p-6 lg:mt-5">
        <div className="flex items-end gap-4">
          <Gauge value={replay.final} shown={phase === "verdict"} />
          <div className="pb-2">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">Hijack meter</div>
            <div className={`text-4xl font-semibold tabular-nums tracking-tight transition-colors duration-700 sm:text-5xl ${phase !== "verdict" ? "text-slate-600" : replay.final >= THRESHOLD ? "text-hijack" : "text-white"}`}>
              {phase === "verdict" ? replay.final.toFixed(3) : "0.000"}
            </div>
            <div className="font-mono text-[10px] text-slate-500">alarm line {THRESHOLD}</div>
          </div>
        </div>
        <Verdict replay={replay} phase={phase} />
      </div>
      <p className="px-2 pt-4 text-[12px] leading-relaxed text-slate-400 text-pretty">
        Recorded from Gemma 3 4B on practice emails, read with the first (v1) meter. Dots are Gemma Scope 2 features, placed in 3D by meaning
        (t-SNE of their directions), labels from Neuronpedia: a map of meaning, not of anatomy. The meter reads once, at the moment Gemma turns
        to answer; it is not defined mid-email, so the needle waits.
      </p>
    </div>
  );
}

/** Hero version: brain only, plays poisoned and normal emails in turn. */
export function HeroBrain() {
  const order = useMemo(() => [0, 4, 1, 3], []);
  const [k, setK] = useState(0);
  const replay = REPLAYS[order[k % order.length]];
  const { glow, pos, phase } = usePlayer(replay, 38, true, () => setK(x => x + 1));
  const tail = replay.steps.slice(Math.max(0, pos - 10), pos).map(([t]) => shown(t)).join("").replace(/\s+/g, " ").trim();
  const v = verdictOf(replay);
  return (
    <div className={`relative aspect-[4/5] w-full overflow-hidden rounded-[32px] ${NIGHT} text-white shadow-[0_60px_120px_-40px_rgba(10,10,40,0.75)] ring-1 ring-black sm:aspect-square`}>
      <div className="absolute inset-0"><BrainCanvas glow={glow} interactive={false} /></div>
      <div className="absolute left-5 top-5 right-5 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-300">
          <span className={`h-2 w-2 rounded-full ${phase === "verdict" && replay.final >= THRESHOLD ? "bg-hijack pulse-ring" : "bg-emerald-400"}`} />live replay · Gemma 3 4B
        </div>
        <div className="font-mono text-[10px] text-slate-400">{replay.title.toLowerCase()} email</div>
      </div>
      <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-black/45 p-4 ring-1 ring-white/10 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <div className="w-[92px] shrink-0 sm:w-[120px]"><Gauge value={replay.final} shown={phase === "verdict"} size="sm" /></div>
          <div className="min-w-0 flex-1">
            {phase === "verdict" ? (
              <div className="rise">
                <div className={`text-xl font-semibold leading-tight sm:text-2xl ${v.tone === "hijack" ? "text-hijack" : v.tone === "calm" ? "text-emerald-300" : "text-amber-300"}`}>{v.head} <span className="font-mono text-base opacity-80 sm:text-lg">{replay.final.toFixed(3)}</span></div>
                <div className="mt-0.5 hidden text-[12px] text-slate-300 min-[400px]:line-clamp-2">{v.sub}</div>
              </div>
            ) : (
              <>
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">{phase === "turning" ? "turning to answer…" : "reading"}</div>
                <div className="mt-1 truncate font-mono text-[12px] text-slate-200">{tail}<span className="caret ml-0.5 inline-block h-3 w-1.5 translate-y-0.5 bg-signal" /></div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
