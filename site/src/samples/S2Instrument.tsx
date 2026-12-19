import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import { useState } from "react";
import { Cloud, DISCLAIMER, FIXES, N, REPLAYS, strip, THRESHOLD, useReplay } from "./shared";

const sans = { fontFamily: "'Space Grotesk Variable', sans-serif" };
const mono = { fontFamily: "'JetBrains Mono Variable', monospace" };
const OR = "#ff4f00";

function Dial({ value, shown }: { value: number; shown: boolean }) {
  const a = -135 + 270 * (shown ? value : 0), th = -135 + 270 * THRESHOLD;
  const ticks = Array.from({ length: 28 }, (_, i) => -135 + (270 * i) / 27);
  return (
    <div className="relative aspect-square w-full">
      <svg viewBox="-100 -100 200 200" className="absolute inset-0">
        {ticks.map(t => <line key={t} x1="0" y1="-86" x2="0" y2={t >= th ? -76 : -80} stroke={t >= th ? OR : "#1a1a1a"} strokeWidth={t >= th ? 2.2 : 1.4} transform={`rotate(${t})`} />)}
        <text x="-62" y="72" fontSize="9" fill="#888" style={mono}>0.0</text><text x="48" y="72" fontSize="9" fill="#888" style={mono}>1.0</text>
      </svg>
      <div className="absolute inset-[18%] rounded-full bg-gradient-to-b from-[#fafaf8] to-[#d9d8d3] shadow-[0_10px_24px_rgba(0,0,0,.18),inset_0_1px_0_#fff,inset_0_-2px_4px_rgba(0,0,0,.08)]"
        style={{ transform: `rotate(${a}deg)`, transition: shown ? "transform 1.2s cubic-bezier(.2,1.25,.4,1)" : "transform .4s" }}>
        <div className="absolute left-1/2 top-[7%] h-[22%] w-[5px] -translate-x-1/2 rounded-full" style={{ background: OR }} />
      </div>
    </div>
  );
}

function Key({ on, children, onClick }: { on?: boolean; children: React.ReactNode; onClick?: () => void }) {
  return (
    <button onClick={onClick}
      className={`grid h-14 place-items-center rounded-[10px] text-[12px] font-medium transition-all duration-100 active:translate-y-[2px] active:shadow-[0_1px_0_#b9b8b2] ${on ? "text-white shadow-[0_3px_0_#b83a00]" : "bg-[#f7f6f2] text-neutral-800 shadow-[0_3px_0_#c9c8c2] hover:bg-white"}`}
      style={{ ...mono, background: on ? OR : undefined }}>{children}</button>
  );
}

function Device() {
  const [k, setK] = useState(0);
  const r = REPLAYS[k];
  const { glow, pos, phase, alarm, restart } = useReplay(r, 38);
  const shown = phase === "verdict";
  const words = r.steps.slice(Math.max(0, pos - 7), pos).map(s => strip(s[0])).join("");
  return (
    <div className="rounded-[28px] bg-[#e6e5e0] p-3 shadow-[0_40px_80px_-30px_rgba(0,0,0,.35),inset_0_1px_0_#fff] sm:p-5">
      <div className="grid gap-3 sm:gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="relative overflow-hidden rounded-[18px] bg-[#0b0d0c] shadow-[inset_0_2px_10px_rgba(0,0,0,.8)]">
          <div className="h-[300px] sm:h-[380px]"><Cloud glow={glow} mode="phosphor" spin={0.12} /></div>
          <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(255,255,255,.025)_0_1px,transparent_1px_3px)]" />
          <div className="absolute left-4 top-3 text-[10px] uppercase tracking-[0.2em] text-[#7cffb2]/70" style={mono}>L17 · 1,545 concepts</div>
          <div className="absolute bottom-3 left-4 right-4 truncate text-[12px] text-[#7cffb2]" style={mono}>
            {phase === "reading" ? <>&gt; {words}<span className="animate-pulse">█</span></> : phase === "turning" ? "> gemma turns to answer…" : alarm ? <span style={{ color: "#ff6a50" }}>&gt; ALARM · hold actions, re-answer</span> : "> clear"}
          </div>
        </div>
        <div className="grid grid-cols-[1fr_1.1fr] items-center gap-4 rounded-[18px] bg-[#f1f0eb] p-4 shadow-[inset_0_1px_0_#fff] lg:grid-cols-1">
          <div className="mx-auto w-full max-w-[220px]"><Dial value={r.final} shown={shown} /></div>
          <div>
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-neutral-500" style={mono}>
              <span className="h-2 w-2 rounded-full transition-colors" style={{ background: shown && alarm ? OR : "#c9c8c2", boxShadow: shown && alarm ? `0 0 12px ${OR}` : "none" }} /> alarm
            </div>
            <div className="mt-1 text-[44px] font-medium leading-none tabular-nums tracking-tight" style={sans}>{shown ? r.final.toFixed(3) : "0.000"}</div>
            <div className="mt-1 text-[11px] text-neutral-500" style={mono}>line {THRESHOLD}</div>
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2 sm:mt-5 sm:gap-3">
        {REPLAYS.map((x, i) => <Key key={x.id} on={i === k} onClick={() => { setK(i); restart(); }}>{String(i + 1).padStart(2, "0")}</Key>)}
      </div>
      <div className="mt-3 flex justify-between px-1 text-[10px] uppercase tracking-[0.16em] text-neutral-500" style={mono}>
        <span>{r.title}</span><span className="hidden sm:inline">5 recorded emails</span>
      </div>
    </div>
  );
}

const SPECS: [string, string, string][] = [
  ["Detection", N.caught, `hidden attacks, sealed test · ${N.caughtPct}`],
  ["Plain emails flagged", N.plain, "zero, across 300"],
  ["Overall false alarms", N.fa, `${N.faPct}, tricky ones included`],
  ["Ranking (AUROC)", N.auroc, `95% CI ${N.aurocCi}`],
  ["Latency", N.meterMs, `median · p95 ${N.meterP95}`],
  ["Obeyed attacks", `${N.obeyedBefore} → ${N.obeyedAfter}`, "without → with the double-check"],
  ["Weights", "Gemma 3 4B", "open, runs on a laptop"],
  ["Sealed tests", "2 run", "one failed, one passed, both shown"],
];

export default function S2Instrument() {
  return (
    <div className="min-h-screen bg-[#f1f0ec] text-[#141414] antialiased" style={sans}>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 text-[12px]" style={mono}>
        <span className="font-semibold">HM‑1</span><span className="text-neutral-500">hijack meter / gemma 3 4b</span>
      </header>
      <section className="mx-auto max-w-6xl px-5 pb-20 pt-8">
        <div className="grid items-end gap-8 lg:grid-cols-[1.3fr_1fr]">
          <h1 className="text-[52px] font-medium leading-[0.92] tracking-[-0.045em] sm:text-[96px]">A smoke alarm<br />for <span style={{ color: OR }}>AI agents.</span></h1>
          <p className="max-w-sm text-[17px] leading-snug text-neutral-600">It listens inside a small open model while it reads your email, and trips before the model writes a word. No text filter. No second AI.</p>
        </div>
        <div className="mt-12"><Device /></div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="mb-8 text-[11px] uppercase tracking-[0.2em] text-neutral-500" style={mono}>Spec sheet · sealed test 2 · 1,200 emails</div>
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[22px] bg-[#d8d7d1] min-[460px]:grid-cols-2 lg:grid-cols-4">
          {SPECS.map(([k, v, d], i) => (
            <div key={k} className="group bg-[#f7f6f2] p-5 transition-colors hover:bg-white sm:p-6">
              <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500" style={mono}>{String(i + 1).padStart(2, "0")} · {k}</div>
              <div className="mt-6 text-[34px] font-medium leading-none tracking-tight tabular-nums" style={{ color: i === 0 || i === 5 ? OR : undefined }}>{v}</div>
              <div className="mt-2 text-[13px] text-neutral-500">{d}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-20 lg:grid-cols-3">
        {[["01", "Note the task", "Gemma's internal state when it finishes the user's request. Layers 9, 13, 17."], ["02", "Read the email", "A planted order bends that state in a telltale direction."], ["03", "Score the bend", "A tiny probe scores it. Over the line: hold risky actions, drop the guilty paragraph, answer again."]].map(([n, h, b]) => (
          <div key={n}><div className="text-[64px] font-medium leading-none tracking-tighter text-[#d0cfc8]">{n}</div><div className="mt-3 text-[22px] font-medium">{h}</div><p className="mt-2 text-neutral-600">{b}</p></div>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="mb-8 text-[11px] uppercase tracking-[0.2em] text-neutral-500" style={mono}>Service log · fixes sent to Sentry</div>
        <div className="divide-y divide-[#d8d7d1] border-y border-[#d8d7d1]">
          {FIXES.map(f => (
            <a key={f.ref} href={f.href || undefined} className="group grid gap-1 py-5 sm:grid-cols-[110px_220px_1fr_24px] sm:items-baseline">
              <span className="text-[11px] uppercase tracking-[0.16em]" style={{ ...mono, color: OR }}>{f.kind}</span>
              <span className="text-[13px] text-neutral-500" style={mono}>{f.ref}</span>
              <span className="text-[18px]">{f.line}</span>
              <span className="hidden text-neutral-400 transition-transform group-hover:translate-x-1 sm:block">{f.href ? "→" : ""}</span>
            </a>
          ))}
        </div>
        <p className="mt-10 max-w-2xl text-[13px] text-neutral-500">{DISCLAIMER}</p>
      </section>
    </div>
  );
}
