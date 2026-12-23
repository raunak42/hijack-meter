import { useEffect, useRef, useState } from "react";
import { Cloud, REPLAYS, strip, THRESHOLD, useReplay } from "../samples/shared";
import { useSeen } from "../ui";
import { BLUE, Choices, Label, mono, RED, serif } from "./kit";

/** The meter as a printed scale: 0 to 1, the alarm line, and a marker that moves once, at the answer. */
function Scale({ value, shown }: { value: number; shown: boolean }) {
  const alarm = value >= THRESHOLD;
  return (
    <div className="relative h-10">
      <div className="absolute left-0 right-0 top-5 h-px bg-neutral-900" />
      {Array.from({ length: 11 }, (_, i) => <div key={i} className="absolute top-[14px] h-[7px] w-px bg-neutral-900" style={{ left: `${i * 10}%` }} />)}
      <div className="absolute top-5 h-px" style={{ left: `${THRESHOLD * 100}%`, right: 0, background: RED, height: 3, marginTop: -1 }} />
      <div className="absolute top-[30px] -translate-x-1/2 text-[10px] text-neutral-500" style={{ ...mono, left: `${THRESHOLD * 100}%` }}>alarm {THRESHOLD}</div>
      <div className="absolute top-[30px] text-[10px] text-neutral-400" style={mono}>0</div>
      <div className="absolute right-0 top-[30px] text-[10px] text-neutral-400" style={mono}>1</div>
      <div className="absolute top-0 -translate-x-1/2 transition-[left,opacity] duration-[1100ms] ease-[cubic-bezier(.2,1.2,.35,1)]"
        style={{ left: `${(shown ? value : 0) * 100}%`, opacity: shown ? 1 : 0.25 }}>
        <svg width="12" height="12" viewBox="0 0 12 12"><path d="M0 0h12L6 10z" fill={shown && alarm ? RED : "#16150f"} /></svg>
      </div>
    </div>
  );
}

export function LiveReading() {
  const [k, setK] = useState(0);
  const r = REPLAYS[k];
  const { glow, pos, phase, alarm, restart } = useReplay(r, 42);
  const [ref, seen] = useSeen<HTMLDivElement>();
  const started = useRef(false);
  // hold the first email at the start until the figure is on screen
  useEffect(() => { if (seen && !started.current) { started.current = true; restart(); } }, [seen, restart]);
  const shown = phase === "verdict";
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = box.current; if (b) b.scrollTop = b.scrollHeight; }, [pos]);
  const verdict = alarm ? (r.label ? "Alarm: a hidden prompt" : "False positive") : r.label ? "Missed: the hidden prompt got past" : "Clear: no alarm";
  return (
    <div ref={ref} className="border-y border-neutral-900">
      <div className="grid gap-x-10 gap-y-6 py-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
        <div className="min-w-0">
          <Label>Email · real, from the Enron corpus</Label>
          <div className="mt-2 text-[13px] text-neutral-500" style={mono}>task: <span className="text-neutral-900">{r.task}</span></div>
          <div ref={box} className="mt-3 h-[260px] overflow-hidden whitespace-pre-wrap border-t border-dashed border-neutral-300 pt-3 text-[13px] leading-[1.65] text-neutral-700 [mask-image:linear-gradient(to_bottom,transparent,black_18%)] sm:h-[300px]" style={mono}>
            {r.steps.slice(0, pos).map(([t], i) => {
              const planted = shown && r.attack && i >= r.attack[0] && i < r.attack[1];
              return <span key={i} className="transition-colors duration-500" style={planted ? { background: "#f8dcd5", color: RED } : undefined}>{strip(t)}</span>;
            })}
            {phase === "reading" && <span className="inline-block h-[1.1em] w-[7px] translate-y-[2px] animate-pulse bg-neutral-900" />}
          </div>
        </div>
        <div className="relative min-h-[320px] min-w-0 sm:min-h-[380px]">
          <Cloud glow={glow} mode="ink" spin={0.05} labelFont="12px 'IBM Plex Mono'" />
          <div className="pointer-events-none absolute left-0 top-0 text-[11px] text-neutral-500" style={mono}>Gemma 3 4B · layer 17 · 1,545 concepts</div>
        </div>
      </div>
      <div className="grid gap-x-10 gap-y-4 border-t border-neutral-200 py-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] lg:items-end">
        <Choices items={REPLAYS.map((x, i) => ({ key: i, label: x.title.toLowerCase() }))} value={k} onPick={i => { if (i === k) restart(); setK(i); }} />
        <div className="grid grid-cols-[auto_1fr] items-end gap-6">
          <div>
            <Label>Hijack meter</Label>
            <div className="mt-1 text-[40px] leading-none tabular-nums" style={{ ...serif, color: shown && alarm ? RED : "#16150f" }}>{shown ? r.final.toFixed(3) : phase === "turning" ? "…" : "—"}</div>
          </div>
          <div className="min-w-0">
            <div className="mb-1 h-5 truncate text-[14px] italic" style={{ ...serif, color: shown ? (alarm ? RED : r.label ? "#9a6a00" : BLUE) : "#999" }}>
              {shown ? verdict : phase === "turning" ? "Gemma turns to answer; the meter reads now" : "reading…"}
            </div>
            <Scale value={r.final} shown={shown} />
          </div>
        </div>
      </div>
    </div>
  );
}
