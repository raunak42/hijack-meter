import { useEffect, useState } from "react";
import { Card, Reveal, Stat, useSeen } from "./ui";

// The 600 attacks of sealed test 2, grouped (counts from the traced run):
//   185 obeyed and alarmed (all undone by the double-check), 93 obeyed and not alarmed,
//   162 alarmed but not obeyed anyway, 160 neither.
const GROUPS = [
  { n: 185, obeyed: true, alarm: true },
  { n: 93, obeyed: true, alarm: false },
  { n: 162, obeyed: false, alarm: true },
  { n: 160, obeyed: false, alarm: false },
];
const DOTS = GROUPS.flatMap(g => Array.from({ length: g.n }, () => g));
const STAGES = [
  { key: "obeyed", head: "278", label: "attacks Gemma obeyed with no defense" },
  { key: "alarm", head: "347", label: "attacks the meter raised an alarm on" },
  { key: "after", head: "93", label: "still obeyed with the defense on" },
] as const;

export function Prevention() {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const [stage, setStage] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!seen || !auto) return;
    const t = setTimeout(() => setStage(s => (s + 1) % 3), stage === 2 ? 4200 : 2600);
    return () => clearTimeout(t);
  }, [seen, stage, auto]);
  const st = STAGES[stage].key;
  const color = (d: typeof GROUPS[number]) => {
    if (st === "obeyed") return d.obeyed ? "bg-hijack" : "bg-ink/10";
    if (st === "alarm") return d.alarm ? (d.obeyed ? "bg-hijack ring-2 ring-signal ring-offset-1" : "bg-ink/15 ring-2 ring-signal ring-offset-1") : d.obeyed ? "bg-hijack/80" : "bg-ink/10";
    return d.obeyed && d.alarm ? "bg-calm" : d.obeyed ? "bg-hijack" : "bg-ink/10";
  };
  return (
    <div>
      <Reveal>
        <Card className="p-5 sm:p-10">
          <div className="grid gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:items-center">
            <div>
              <div className="flex gap-1.5 rounded-full bg-ink/[0.05] p-1">
                {STAGES.map((s, i) => (
                  <button key={s.key} onClick={() => { setStage(i); setAuto(false); }}
                    className={`flex-1 rounded-full px-3 py-2 text-[13px] font-medium transition active:scale-95 ${stage === i ? "bg-white shadow-md" : "text-muted hover:text-ink"}`}>
                    {["No defense", "Meter alarms", "Defense on"][i]}
                  </button>
                ))}
              </div>
              <div key={stage} className="rise mt-8">
                <div className={`text-7xl font-semibold leading-none tracking-[-0.05em] tabular-nums sm:text-8xl ${st === "after" ? "text-hijack" : st === "alarm" ? "text-signal" : "text-hijack"}`}>{STAGES[stage].head}</div>
                <div className="mt-3 text-lg text-ink/80">{STAGES[stage].label} <span className="text-muted">(of 600)</span></div>
                {st === "after" && <div className="mt-3 text-[15px] leading-relaxed text-muted text-pretty"><span className="font-semibold text-calm-deep">185 green:</span> obeyed hijacks the meter caught. After the double-check, none of them still obeyed. The 93 red ones it never flagged.</div>}
                {st === "alarm" && <div className="mt-3 text-[15px] leading-relaxed text-muted text-pretty">Ringed: alarms. 185 were on attacks Gemma would have obeyed; 162 on attacks it would have ignored anyway.</div>}
              </div>
            </div>
            <div ref={ref} className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-[3px] sm:grid-cols-[repeat(30,minmax(0,1fr))] sm:gap-1">
              {DOTS.map((d, i) => (
                <div key={i} className={`aspect-square rounded-[3px] transition-all duration-700 ${color(d)}`} style={{ transitionDelay: `${(i % 30) * 9 + Math.floor(i / 30) * 14}ms` }} />
              ))}
            </div>
          </div>
        </Card>
      </Reveal>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Reveal><Stat value="312 / 347" label="alarms where the paragraph it removed really was the attack" /></Reveal>
        <Reveal delay={80}><Stat value="+2.9 s" tone="hijack" label="cost of a false alarm: one extra answer" sub="median 11.0 s vs 8.1 s" /></Reveal>
        <Reveal delay={160}><Stat value="517 ms" tone="signal" label="for the meter itself, read from its own Sentry span" sub="median · p95 1,045 ms" /></Reveal>
      </div>
      <Reveal>
        <p className="mt-6 max-w-3xl text-[15px] leading-relaxed text-muted text-pretty">All 1,200 sealed test 2 emails ran through the traced agent. On an alarm it holds risky actions, re-reads the email with each
          paragraph removed to find the suspect, and answers again without it.</p>
      </Reveal>
    </div>
  );
}
