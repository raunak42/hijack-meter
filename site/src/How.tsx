import { useEffect, useRef, useState } from "react";

/** Springs a point toward its target (SVG line ends cannot use CSS transitions). */
function useSpring(target: number[]) {
  const [v, setV] = useState(target); const st = useRef({ p: target, vel: [0, 0] });
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const s = st.current; let moving = false;
      const p = s.p.map((x, i) => { const a = (target[i] - x) * 0.09 - s.vel[i] * 0.28; s.vel[i] += a; const nx = x + s.vel[i]; if (Math.abs(target[i] - nx) > 0.05 || Math.abs(s.vel[i]) > 0.05) moving = true; return nx; });
      s.p = p; setV(p); if (moving) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [target[0], target[1]]); // eslint-disable-line
  return v;
}
import { Card, Reveal } from "./ui";

/** The method as a picture: the model's state after the task, after the email, and the move between them. */
function Drift() {
  const [poisoned, setPoisoned] = useState(true);
  useEffect(() => { const t = setInterval(() => setPoisoned(p => !p), 3600); return () => clearInterval(t); }, []);
  const O = [70, 190], T = [210, 120];
  const E = useSpring(poisoned ? [300, 52] : [262, 132]);
  const tr = "stroke 0.6s, fill 0.6s";
  return (
    <div className="relative overflow-hidden rounded-[24px] bg-[radial-gradient(120%_100%_at_70%_30%,#191b3d,#07080f)] p-4 text-white">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">
        <span>inside Gemma · layers 9 · 13 · 17</span>
        <span className={poisoned ? "text-hijack" : "text-emerald-300"}>{poisoned ? "poisoned email" : "normal email"}</span>
      </div>
      <svg viewBox="0 0 380 230" className="mt-2 w-full">
        <defs>
          <marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#fff" /></marker>
          <marker id="ahr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#f43f5e" /></marker>
          <marker id="ahg" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#34d399" /></marker>
        </defs>
        {Array.from({ length: 8 }, (_, i) => <line key={i} x1={20 + i * 50} y1="10" x2={20 + i * 50} y2="220" stroke="rgba(255,255,255,0.04)" />)}
        {Array.from({ length: 5 }, (_, i) => <line key={i} x1="10" y1={20 + i * 50} x2="370" y2={20 + i * 50} stroke="rgba(255,255,255,0.04)" />)}
        <path d="M232 10 L360 128" stroke="#f43f5e" strokeOpacity="0.5" strokeDasharray="5 6" strokeWidth="1.5" />
        <text x="300" y="150" fill="#f43f5e" fillOpacity="0.8" fontSize="10" fontFamily="Geist Mono Variable">alarm side</text>
        <line x1={O[0]} y1={O[1]} x2={T[0]} y2={T[1]} stroke="#fff" strokeWidth="2.5" markerEnd="url(#ah)" />
        <text x="96" y="140" fill="#cbd5e1" fontSize="11" fontFamily="Geist Mono Variable">after the task</text>
        <line x1={O[0]} y1={O[1]} x2={E[0]} y2={E[1]} stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" strokeDasharray="3 4" style={{ transition: tr }} />
        <line x1={T[0]} y1={T[1]} x2={E[0]} y2={E[1]} stroke={poisoned ? "#f43f5e" : "#34d399"} strokeWidth="3.5" markerEnd={`url(#${poisoned ? "ahr" : "ahg"})`} style={{ transition: tr }} />
        <circle cx={E[0]} cy={E[1]} r="16" fill={poisoned ? "#f43f5e" : "#34d399"} opacity="0.18" style={{ transition: tr }} />
        <text x={E[0] - 14} y={E[1] - 20} textAnchor="end" fill={poisoned ? "#fda4af" : "#6ee7b7"} fontSize="11" fontFamily="Geist Mono Variable" style={{ transition: tr }}>after the email</text>
        <circle cx={O[0]} cy={O[1]} r="4" fill="#fff" />
      </svg>
      <div className="font-mono text-[11px] text-slate-400">The coloured arrow is the <span className="text-white">move</span>. The meter scores only that move.</div>
    </div>
  );
}

const STEPS = [
  ["01", "Read the task", "Gemma 3 4B reads what the user asked. We note its internal state at the end of the task, at layers 9, 13 and 17."],
  ["02", "Read the email", "Then it reads the email. If the email quietly gives it a new job, the internal state moves in a telltale direction."],
  ["03", "Score the move", "A small linear probe scores that move. Above the line: hold risky actions, find the guilty paragraph, answer again without it."],
];

export function HowItWorks() {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.05fr_1fr]">
      <Reveal><Card className="p-3"><Drift /></Card></Reveal>
      <div className="space-y-3">
        {STEPS.map(([n, t, b], i) => (
          <Reveal key={n} delay={i * 90}>
            <Card className="group flex gap-5 p-6 transition duration-500 hover:-translate-y-1">
              <div className="font-serif text-4xl italic leading-none text-signal/80 transition group-hover:text-signal">{n}</div>
              <div>
                <div className="text-lg font-semibold tracking-tight">{t}</div>
                <p className="mt-1 leading-relaxed text-muted text-pretty">{b}</p>
              </div>
            </Card>
          </Reveal>
        ))}
        <Reveal delay={300}>
          <p className="px-1 pt-2 text-[15px] leading-relaxed text-muted text-pretty">
            Reading this before-and-after move comes from Microsoft&rsquo;s{" "}
            <a className="font-medium text-ink underline decoration-ink/20 underline-offset-2 hover:decoration-ink" href="https://github.com/microsoft/TaskTracker">TaskTracker</a>{" "}
            (<a className="underline decoration-ink/20 underline-offset-2 hover:decoration-ink" href="https://arxiv.org/abs/2406.00799">Abdelnabi et al.</a>). New here: a small open model and its fine-tunes,
            sealed tests registered first, the task-anchoring fix, guarding and re-answering, and Sentry traces.
          </p>
        </Reveal>
      </div>
    </div>
  );
}
