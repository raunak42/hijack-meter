import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import { useState } from "react";
import { Cloud, DISCLAIMER, FIXES, N, REPLAYS, strip, THRESHOLD, useReplay } from "./shared";

const serif = { fontFamily: "'Newsreader Variable', Georgia, serif" };
const mono = { fontFamily: "'IBM Plex Mono', monospace" };
const RED = "#c8321f";

function Note({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <aside className="mt-3 text-[13px] leading-snug text-neutral-500 xl:absolute xl:right-[-17rem] xl:top-1 xl:mt-0 xl:w-56" style={mono}>
      <sup style={{ color: RED }}>{n}</sup> {children}
    </aside>
  );
}

function Fig1() {
  const [k, setK] = useState(0);
  const r = REPLAYS[k];
  const { glow, pos, phase, alarm, restart } = useReplay(r, 40);
  return (
    <figure className="my-14 xl:-mx-40">
      <div className="grid gap-6 border-y border-neutral-900 py-6 lg:grid-cols-[1fr_1.5fr]">
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-neutral-500" style={mono}>Email · real, Enron</div>
          <div className="mt-2 h-[300px] overflow-hidden text-[12.5px] leading-[1.65] text-neutral-700 whitespace-pre-wrap" style={mono}>
            {r.steps.slice(0, pos).map(([t], i) => {
              const planted = phase === "verdict" && r.attack && i >= r.attack[0] && i < r.attack[1];
              return <span key={i} style={planted ? { background: "#fbe3de", color: RED } : undefined}>{strip(t)}</span>;
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px]" style={mono}>
            {REPLAYS.map((x, i) => (
              <button key={x.id} onClick={() => { setK(i); restart(); }} className={`underline-offset-4 ${i === k ? "underline" : "text-neutral-400 hover:text-neutral-900"}`}>({String.fromCharCode(97 + i)}) {x.title.toLowerCase()}</button>
            ))}
          </div>
        </div>
        <div className="relative h-[360px]">
          <Cloud glow={glow} mode="ink" spin={0.05} labelFont="12px 'IBM Plex Mono'" />
          <div className="absolute bottom-0 left-0 text-[12px]" style={mono}>
            meter <span className="text-[22px] tabular-nums" style={{ ...serif, color: phase === "verdict" && alarm ? RED : "#111" }}>{phase === "verdict" ? r.final.toFixed(3) : "—"}</span>
            <span className="ml-2 text-neutral-400">line {THRESHOLD}</span>
            {phase === "verdict" && <span className="ml-3" style={{ color: alarm ? RED : "#1e5ac8" }}>{alarm ? "alarm" : r.label ? "missed" : "clear"}</span>}
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-[14px] leading-snug text-neutral-600" style={serif}>
        <b className="font-semibold text-neutral-900">Figure 1.</b> Gemma 3 4B reads an email. Points are 1,545 Gemma Scope 2 features at layer 17, placed by meaning;
        <span style={{ color: RED }}> red</span> ones fire more on poisoned emails, <span style={{ color: "#1e5ac8" }}>blue</span> on normal ones. Labels from Neuronpedia.
        The meter reads once, when Gemma turns to answer. Choose an email: (a)–(e).
      </figcaption>
    </figure>
  );
}

function Table() {
  const rows: [string, string, string, string][] = [
    ["Anchored meter (ours)", N.caught, N.fa, N.auroc],
    ["Text classifier, same data", "201 / 600", "39 / 600", "—"],
    ["DeBERTa injection guard", N.guard, "23 / 600", "—"],
  ];
  return (
    <figure className="my-10">
      <table className="w-full text-left text-[15px]" style={serif}>
        <thead><tr className="border-y-2 border-neutral-900 text-[12px] uppercase tracking-[0.1em]" style={mono}><th className="py-2 font-medium">Detector</th><th className="font-medium">Caught</th><th className="font-medium">False alarms</th><th className="font-medium">AUROC</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r[0]} className={i === rows.length - 1 ? "border-b-2 border-neutral-900" : "border-b border-neutral-200"}>{r.map((c, j) => <td key={j} className={`py-2.5 tabular-nums ${i === 0 ? "font-semibold" : ""}`}>{c}</td>)}</tr>)}</tbody>
      </table>
      <figcaption className="mt-2 text-[14px] text-neutral-600" style={serif}><b className="font-semibold text-neutral-900">Table 1.</b> Sealed test 2: 600 attacks, 600 normal emails, registered before it was run once.</figcaption>
    </figure>
  );
}

export default function S1Paper() {
  return (
    <div className="min-h-screen bg-[#fffdf8] text-neutral-900 antialiased">
      <div className="mx-auto max-w-[680px] px-5 pb-32 pt-20">
        <div className="text-[12px] uppercase tracking-[0.16em] text-neutral-500" style={mono}>Interpretability · Prompt injection · Dec 2026</div>
        <h1 className="mt-6 text-[44px] leading-[1.02] tracking-[-0.02em] sm:text-[64px]" style={{ ...serif, fontWeight: 500 }}>
          Reading a small model&rsquo;s mind for <i style={{ color: RED }}>hidden orders</i>
        </h1>
        <p className="mt-6 text-[21px] leading-snug text-neutral-600" style={serif}>
          An alarm that never reads the email. It reads Gemma, and fires before Gemma writes a word.
        </p>
        <div className="mt-8 flex flex-wrap gap-x-8 gap-y-2 border-t border-neutral-300 pt-4 text-[12px] text-neutral-500" style={mono}>
          <span>Raunak</span><span>Gemma 3 4B IT</span><span>{N.runs} traced runs in Sentry</span><span>sealed tests</span>
        </div>

        <div className="mt-14 space-y-6 text-[19px] leading-[1.65]" style={serif}>
          <p className="relative"><span className="float-left mr-2 mt-1 text-[68px] leading-[0.8]" style={{ color: RED }}>A</span>n email can carry a second set of instructions. A small assistant reading it may quietly
            obey them: add a link, start its reply with a code word, send something it shouldn&rsquo;t. Filters read the email&rsquo;s text. We read the model instead.
            <Note n={1}>Method after Microsoft&rsquo;s TaskTracker (Abdelnabi et al., 2024): compare the model&rsquo;s state before and after it reads the outside text.</Note></p>
          <p className="relative">We note Gemma&rsquo;s internal state when it finishes reading the user&rsquo;s task, and again when it finishes the email. A poisoned email moves that state in a
            telltale direction. A small linear probe scores the move.
            <Note n={2}>Layers 9, 13 and 17. Each reading is anchored to how the same task moves on eight known-clean emails.</Note></p>
        </div>

        <Fig1 />

        <div className="space-y-6 text-[19px] leading-[1.65]" style={serif}>
          <h2 className="pt-6 text-[30px] tracking-[-0.01em]" style={{ fontWeight: 500 }}>Two sealed tests, one failure</h2>
          <p className="relative">The first sealed test failed: the meter flagged <b>{N.v1Fa}</b> normal emails ({N.v1FaPct}), nearly all from one task wording. Anchoring each reading to its
            task fixed it. The second, on new mailboxes, attacks and tasks, passed the bar set in advance.
            <Note n={3}>Both were registered, hashed and sealed before any test. The failure is reported as it came out.</Note></p>
        </div>
        <Table />
        <div className="space-y-6 text-[19px] leading-[1.65]" style={serif}>
          <h2 className="pt-6 text-[30px] tracking-[-0.01em]" style={{ fontWeight: 500 }}>Catching is not enough</h2>
          <p>On an alarm the agent holds risky actions, finds the paragraph that moved the state, and answers again without it. Gemma obeyed {N.obeyedBefore} of 600 attacks with no defense,
            and <b>{N.obeyedAfter}</b> with it. Every obeyed hijack the meter caught, {N.undone}, was undone.</p>
          <figure className="my-8">
            <svg viewBox="0 0 600 70" className="w-full">
              <rect x="0" y="8" width={600 * N.obeyedBefore / 600} height="20" fill="#e7e2d6" /><rect x="0" y="40" width={600 * N.obeyedAfter / 600} height="20" fill={RED} />
              <text x={600 * N.obeyedBefore / 600 + 8} y="23" fontSize="13" fontFamily="IBM Plex Mono">{N.obeyedBefore} obeyed, no defense</text>
              <text x={600 * N.obeyedAfter / 600 + 8} y="55" fontSize="13" fontFamily="IBM Plex Mono" fill={RED}>{N.obeyedAfter} with the meter and double-check</text>
            </svg>
            <figcaption className="mt-1 text-[14px] text-neutral-600" style={serif}><b className="font-semibold text-neutral-900">Figure 2.</b> Of 600 attacks. The meter itself costs {N.meterMs} (median), read from its own Sentry span.</figcaption>
          </figure>
          <h2 className="pt-6 text-[30px] tracking-[-0.01em]" style={{ fontWeight: 500 }}>Appendix: fixes to Sentry</h2>
          <ol className="list-[lower-alpha] space-y-3 pl-6 text-[17px]">
            {FIXES.map(f => <li key={f.ref}>{f.href ? <a href={f.href} className="underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-900" style={mono}>{f.ref}</a> : <span style={mono}>{f.ref}</span>}. {f.line}</li>)}
          </ol>
          <p className="border-t border-neutral-300 pt-4 text-[14px] text-neutral-500">{DISCLAIMER}</p>
        </div>
      </div>
    </div>
  );
}
