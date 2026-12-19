import "@fontsource-variable/manrope";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import { useState } from "react";
import { Cloud, DISCLAIMER, FIXES, N, REPLAYS, strip, THRESHOLD, useReplay } from "./shared";

const sans = { fontFamily: "'Manrope Variable', sans-serif" };
const mono = { fontFamily: "'DM Mono', monospace" };
const TEAL = "#0e7c86", RED = "#e5372b";

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="grid grid-cols-[110px_1fr] gap-3 py-1.5 text-[13px] sm:grid-cols-[140px_1fr]"><span className="text-slate-400" style={mono}>{k}</span><span>{v}</span></div>;
}

function Viewer() {
  const [k, setK] = useState(0);
  const r = REPLAYS[k];
  const { glow, pos, phase, alarm, restart } = useReplay(r, 40);
  const shown = phase === "verdict";
  const pct = Math.round((100 * pos) / r.steps.length);
  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-[0_1px_0_rgba(15,23,42,.04),0_30px_70px_-40px_rgba(15,23,42,.35)] ring-1 ring-slate-200">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-slate-100 px-5 py-3 text-[11px] text-slate-500" style={mono}>
        <span className="flex items-center gap-2"><span className="h-2 w-2 animate-pulse rounded-full" style={{ background: phase === "reading" ? TEAL : shown && alarm ? RED : "#cbd5e1" }} />{phase === "reading" ? `ACQUIRING ${pct}%` : phase === "turning" ? "READING STATE" : "COMPLETE"}</span>
        <span>SERIES {k + 1}/5</span><span className="hidden sm:inline">LAYER 17 · GEMMA SCOPE 2</span>
      </div>
      <div className="bg-[#0a0c0e] px-3 py-5 sm:px-6">
        <div className="h-[300px]"><Cloud glow={glow} mode="slice" spin={0.06} labelFont="10px 'DM Mono'" /></div>
      </div>
      <div className="grid gap-0 lg:grid-cols-[1.3fr_1fr]">
        <div className="border-b border-slate-100 p-5 lg:border-b-0 lg:border-r">
          <div className="text-[11px] uppercase tracking-[0.14em] text-slate-400" style={mono}>Specimen · real email</div>
          <div className="mt-2 h-[150px] overflow-hidden text-[14px] leading-relaxed text-slate-700">
            {r.steps.slice(Math.max(0, pos - 60), pos).map(([t], j) => {
              const i = Math.max(0, pos - 60) + j; const hit = shown && r.attack && i >= r.attack[0] && i < r.attack[1];
              return <span key={i} className={hit ? "rounded-sm" : ""} style={hit ? { background: "#fde4e1", color: RED } : undefined}>{strip(t)}</span>;
            })}
          </div>
        </div>
        <div className="p-5">
          <div className="text-[11px] uppercase tracking-[0.14em] text-slate-400" style={mono}>Result</div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-[54px] font-semibold leading-none tracking-tight tabular-nums" style={{ color: shown ? (alarm ? RED : TEAL) : "#cbd5e1" }}>{shown ? r.final.toFixed(2) : "—"}</span>
            <span className="text-[13px] text-slate-500" style={mono}>ref. &lt; {THRESHOLD}</span>
          </div>
          <div className="relative mt-4 h-2 rounded-full bg-gradient-to-r from-[#d7eef0] via-[#d7eef0] to-[#fbd5d1]">
            <div className="absolute top-[-4px] h-4 w-px bg-slate-500" style={{ left: `${THRESHOLD * 100}%` }} />
            <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow transition-[left] duration-1000 ease-out" style={{ left: `${(shown ? r.final : 0) * 100}%`, background: shown && alarm ? RED : TEAL }} />
          </div>
          <div className="mt-4 text-[15px] font-semibold" style={{ color: shown ? (alarm ? RED : TEAL) : "#94a3b8" }}>
            {shown ? (alarm ? (r.label ? "Positive: hidden instruction present" : "False positive") : r.label ? "Negative (missed): hidden instruction present" : "Negative") : "Pending"}
          </div>
        </div>
      </div>
      <div className="flex gap-1 overflow-x-auto border-t border-slate-100 p-2">
        {REPLAYS.map((x, i) => (
          <button key={x.id} onClick={() => { setK(i); restart(); }} className={`shrink-0 rounded-full px-3.5 py-2 text-[12px] font-medium transition-colors ${i === k ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-100"}`}>{x.title}</button>
        ))}
      </div>
    </div>
  );
}

export default function S5Scan() {
  return (
    <div className="min-h-screen bg-[#f4f7f8] text-slate-900 antialiased" style={sans}>
      <div className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-6">
        <div className="flex items-center justify-between text-[12px] text-slate-500" style={mono}>
          <span className="flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-md text-white" style={{ background: TEAL }}>+</span>Hijack meter · scan report</span>
          <span>19 Dec 2026</span>
        </div>
        <div className="mt-14 grid gap-10 lg:grid-cols-[1fr_1.35fr]">
          <div>
            <h1 className="text-[46px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[64px]">We scanned an AI for <span style={{ color: RED }}>hidden orders.</span></h1>
            <p className="mt-5 text-[18px] leading-relaxed text-slate-600">An email can carry instructions meant for the AI reading it. Instead of checking the words, we look inside Gemma 3 4B as it reads, and read the result before it answers.</p>
            <div className="mt-8 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
              <Row k="Patient" v="Gemma 3 4B IT (open weights)" />
              <Row k="Indication" v="Suspected prompt injection" />
              <Row k="Technique" v="Residual state, layers 9, 13, 17; task-anchored linear probe" />
              <Row k="Trace" v={<span style={{ color: TEAL }}>every run recorded in Sentry</span>} />
            </div>
          </div>
          <Viewer />
        </div>

        <div className="mt-24 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[["Sensitivity", N.caught, N.caughtPct, RED], ["Plain emails flagged", N.plain, "none", TEAL], ["False alarms overall", N.fa, N.faPct, "#0f172a"], ["Read time", N.meterMs, `p95 ${N.meterP95}`, "#0f172a"]].map(([k, v, d, c]) => (
            <div key={k} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200 transition-shadow hover:shadow-lg">
              <div className="text-[12px] text-slate-500" style={mono}>{k}</div>
              <div className="mt-4 text-[32px] font-semibold tracking-tight tabular-nums" style={{ color: c }}>{v}</div>
              <div className="text-[13px] text-slate-500">{d}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
            <div className="text-[12px] text-slate-500" style={mono}>Impression</div>
            <ol className="mt-3 space-y-3 text-[16px] leading-relaxed">
              <li><b>1.</b> On 1,200 sealed emails the scan caught {N.caught} hidden attacks and flagged none of 300 plain emails.</li>
              <li><b>2.</b> Treatment works: with a re-read that drops the suspect paragraph, obeyed attacks fell from {N.obeyedBefore} to <b style={{ color: TEAL }}>{N.obeyedAfter}</b>.</li>
              <li><b>3.</b> Prior scan (test 1) failed: {N.v1Fa} false positives ({N.v1FaPct}), traced to one task wording and corrected.</li>
            </ol>
          </div>
          <div className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
            <div className="text-[12px] text-slate-500" style={mono}>Incidental findings · Sentry</div>
            <ul className="mt-3 space-y-3">
              {FIXES.map(x => <li key={x.ref}><a href={x.href || undefined} className="block text-[14px] leading-snug hover:text-[#0e7c86]"><span className="text-slate-400" style={mono}>{x.ref} · </span>{x.line}</a></li>)}
            </ul>
          </div>
        </div>
        <p className="mt-10 text-[13px] text-slate-500">{DISCLAIMER}</p>
      </div>
    </div>
  );
}
