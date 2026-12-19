import "@fontsource-variable/inter-tight";
import "@fontsource-variable/inter-tight/wght-italic.css";
import { useState } from "react";
import { Cloud, DISCLAIMER, FIXES, N, strip, useCycle } from "./shared";

const f = { fontFamily: "'Inter Tight Variable', sans-serif" };
const RED = "#ff2a1a";

function Hero() {
  const { replay, glow, pos, phase, alarm } = useCycle([0, 4, 1, 3], 42);
  const word = strip(replay.steps[Math.max(0, pos - 1)]?.[0] ?? "").trim() || "…";
  const inAttack = replay.attack && pos - 1 >= replay.attack[0] && pos - 1 < replay.attack[1];
  return (
    <section className="grid min-h-[100svh] grid-rows-[auto_1fr_auto] border-b-[3px] border-black">
      <div className="grid grid-cols-2 border-b-[3px] border-black text-[12px] font-semibold uppercase sm:grid-cols-4">
        <span className="border-r-[3px] border-black p-3">Hijack meter</span>
        <span className="p-3 sm:border-r-[3px] sm:border-black">Gemma 3 4B</span>
        <span className="hidden border-r-[3px] border-black p-3 sm:block">Sealed tests</span>
        <span className="hidden p-3 sm:block">Dec 2026</span>
      </div>
      <div className="relative grid lg:grid-cols-2">
        <div className="relative z-10 flex flex-col justify-between p-4 sm:p-6">
          <h1 className="text-[17vw] font-[850] uppercase leading-[0.8] tracking-[-0.06em] lg:text-[9.5vw]">Is it<br />being<br /><span style={{ color: RED }}>hijacked?</span></h1>
          <div className="mt-8 max-w-md text-[19px] font-medium leading-tight">We read the answer off the inside of a small AI, before it writes a single word.</div>
        </div>
        <div className="relative min-h-[60vh] border-t-[3px] border-black lg:border-l-[3px] lg:border-t-0">
          <Cloud glow={glow} mode="halftone" spin={0.09} />
          <div className="absolute bottom-0 left-0 right-0 flex items-end justify-between gap-4 p-4 sm:p-6">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase">{phase === "reading" ? "Reading" : phase === "turning" ? "Turning to answer" : "Verdict"}</div>
              <div className="truncate text-[40px] font-[800] leading-none tracking-tight sm:text-[64px]" style={{ color: phase === "verdict" ? (alarm ? RED : "#000") : inAttack ? RED : "#000" }}>
                {phase === "verdict" ? (alarm ? "Hijack." : replay.label ? "Missed." : "Clean.") : word}
              </div>
            </div>
            <div className="shrink-0 text-right text-[11px] font-semibold uppercase leading-tight">{replay.title}<br />{phase === "verdict" ? replay.final.toFixed(3) : "—"}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Big({ n, k, d, red }: { n: string; k: string; d: string; red?: boolean }) {
  return (
    <div className="group border-b-[3px] border-black p-4 transition-colors hover:bg-black hover:text-white sm:p-6">
      <div className="text-[12px] font-semibold uppercase">{k}</div>
      <div className="mt-3 text-[22vw] font-[850] leading-[0.82] tracking-[-0.07em] sm:text-[13vw] lg:text-[9vw]" style={{ color: red ? RED : undefined }}>{n}</div>
      <div className="mt-3 max-w-sm text-[16px] font-medium">{d}</div>
    </div>
  );
}

export default function S3Poster() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="min-h-screen bg-white text-black antialiased" style={f}>
      <Hero />
      <section className="grid lg:grid-cols-2">
        <div className="lg:border-r-[3px] lg:border-black">
          <Big k="Caught · sealed test 2" n={N.caughtPct} d={`${N.caught} hidden attacks the meter had never seen.`} red />
          <Big k="Plain emails flagged" n="0" d={`Of 300. Counting tricky ones too: ${N.fa}.`} />
        </div>
        <div>
          <Big k="Obeyed attacks" n={`${N.obeyedBefore}→${N.obeyedAfter}`} d="Without, then with the meter and a double-check. Every caught hijack was undone." red />
          <Big k="Cost" n="517ms" d={`The meter itself: ${N.meterMs} median, from its own Sentry span.`} />
        </div>
      </section>
      <section className="border-b-[3px] border-black">
        {[["01", "Read the task", "Note Gemma's internal state at the end of the user's request (layers 9, 13, 17)."], ["02", "Read the email", "A hidden order bends that state the same way, whatever the words."], ["03", "Score the bend", "A small linear probe. Over the line: hold actions, drop the guilty paragraph, answer again."]].map(([n, h, b], i) => (
          <button key={n} onClick={() => setOpen(open === i ? null : i)} className="grid w-full grid-cols-[60px_1fr] items-baseline border-t-[3px] border-black p-4 text-left first:border-t-0 hover:bg-[#f4f4f4] sm:grid-cols-[120px_1fr_1fr] sm:p-6">
            <span className="text-[13px] font-semibold">{n}</span>
            <span className="text-[34px] font-[800] uppercase leading-none tracking-tight sm:text-[56px]">{h}</span>
            <span className={`col-span-2 pt-3 text-[17px] font-medium sm:col-span-1 sm:pt-0 ${open === i ? "block" : "hidden sm:block"}`}>{b}</span>
          </button>
        ))}
      </section>
      <section className="grid lg:grid-cols-[1fr_2fr]">
        <div className="border-b-[3px] border-black p-4 lg:border-b-0 lg:border-r-[3px] sm:p-6">
          <div className="text-[12px] font-semibold uppercase">The honest part</div>
          <div className="mt-3 text-[34px] font-[800] uppercase leading-[0.9] tracking-tight">Test 1 failed.</div>
          <p className="mt-3 text-[16px] font-medium">It flagged {N.v1Fa} normal emails ({N.v1FaPct}). We fixed one thing, sealed a new test, and passed it.</p>
        </div>
        <div className="p-4 sm:p-6">
          <div className="text-[12px] font-semibold uppercase">Fixed in Sentry along the way</div>
          {FIXES.map(x => (
            <a key={x.ref} href={x.href || undefined} className="mt-4 block border-t-[3px] border-black pt-3 first:mt-3">
              <span className="text-[12px] font-semibold uppercase" style={{ color: RED }}>{x.kind} · {x.ref}</span>
              <div className="text-[22px] font-[700] leading-tight tracking-tight sm:text-[28px]">{x.line}</div>
            </a>
          ))}
        </div>
      </section>
      <footer className="border-t-[3px] border-black p-4 text-[13px] font-medium sm:p-6">{DISCLAIMER}</footer>
    </div>
  );
}
