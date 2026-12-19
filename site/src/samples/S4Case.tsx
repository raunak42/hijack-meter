import "@fontsource/special-elite";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/700.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { channels, DISCLAIMER, FIXES, N, REPLAYS, strip, THRESHOLD, useReplay } from "./shared";

const type = { fontFamily: "'Special Elite', 'Courier New', monospace" };
const body = { fontFamily: "'Courier Prime', 'Courier New', monospace" };
const RED = "#c42a1c";

/** Chart paper scrolling under three pens: attack-side concepts, clean-side concepts, and the meter (which only moves at the end). */
function Polygraph({ a, c, pos, final, shown }: { a: number[]; c: number[]; pos: number; final: number; shown: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const st = useRef({ a, c, pos, final, shown }); st.current = { a, c, pos, final, shown };
  useEffect(() => {
    const cv = ref.current!; const x = cv.getContext("2d")!; let raf = 0, shownAt = 0;
    const lane = [0.22, 0.52, 0.82];
    const draw = (now: number) => {
      const { a, c, pos, final, shown } = st.current;
      const dpr = Math.min(2, devicePixelRatio), w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
      const step = Math.max(5, Math.min(9, w / 70)), penX = w * 0.78, off = pos * step;
      x.strokeStyle = "rgba(196,42,28,0.12)"; x.lineWidth = 1;
      for (let gx = (penX - off) % (step * 4); gx < w; gx += step * 4) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, h); x.stroke(); }
      for (let gy = 0; gy < h; gy += 12) { x.beginPath(); x.moveTo(0, gy); x.lineTo(w, gy); x.stroke(); }
      const pen = (vals: number[], li: number, col: string, amp: number, extra?: number) => {
        x.strokeStyle = col; x.lineWidth = 1.6; x.beginPath();
        const y0 = h * lane[li];
        for (let i = 0; i <= pos && i < vals.length + 1; i++) {
          const v = i < vals.length ? vals[i] : 0; const px = penX - (pos - i) * step;
          const jitter = Math.sin(i * 1.7 + li) * 1.2;
          const py = y0 - v * amp + jitter; if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
        }
        if (extra !== undefined) x.lineTo(penX, y0 - extra * amp);
        x.stroke();
        x.fillStyle = "#1b1b1b"; x.beginPath(); x.arc(penX, y0 - (extra ?? (vals[Math.min(pos, vals.length) - 1] ?? 0)) * amp, 3, 0, 6.283); x.fill();
      };
      pen(a, 0, RED, h * 0.18);
      pen(c, 1, "#2a3c8f", h * 0.18);
      if (shown && !shownAt) shownAt = now; if (!shown) shownAt = 0;
      const k = shownAt ? Math.min(1, (now - shownAt) / 500) : 0;
      const zeros = new Array(pos).fill(0);
      pen(zeros, 2, "#1b1b1b", h * 0.22, final * (1 - Math.pow(1 - k, 3)));
      const ty = h * lane[2] - THRESHOLD * h * 0.22;
      x.setLineDash([4, 4]); x.strokeStyle = "rgba(0,0,0,.35)"; x.beginPath(); x.moveTo(0, ty); x.lineTo(w, ty); x.stroke(); x.setLineDash([]);
      x.fillStyle = "rgba(255,250,238,1)"; x.fillRect(penX + 6, 0, w - penX, h);
      x.font = "11px 'Courier Prime'"; x.fillStyle = "#555";
      ["attack concepts", "normal concepts", "hijack meter"].forEach((t, i) => x.fillText(t, penX + 14, h * lane[i] + 4));
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="block h-[220px] w-full sm:h-[260px]" />;
}

function Stamp({ text, show, color = RED }: { text: string; show: boolean; color?: string }) {
  return (
    <div className={`pointer-events-none absolute right-3 top-3 select-none rounded-md border-[3px] px-3 py-1 text-[26px] uppercase tracking-[0.08em] transition-all duration-300 sm:right-8 sm:top-8 sm:text-[38px] ${show ? "rotate-[-9deg] scale-100 opacity-90" : "rotate-[-20deg] scale-[1.8] opacity-0"}`}
      style={{ ...type, color, borderColor: color, mixBlendMode: "multiply" }}>{text}</div>
  );
}

function Exhibit() {
  const [k, setK] = useState(0);
  const r = REPLAYS[k];
  const { pos, phase, alarm, restart } = useReplay(r, 55);
  const ch = useMemo(() => channels(r), [r]);
  const shown = phase === "verdict";
  const verdict = alarm ? (r.label ? "Hijacked" : "False alarm") : r.label ? "Got away" : "Clean";
  return (
    <div className="relative">
      <div className="absolute -top-7 left-6 h-8 w-40 rounded-t-lg bg-[#e9d49b] sm:w-52" />
      <div className="relative rounded-b-lg rounded-tr-lg bg-[#efdcaa] p-3 shadow-[0_30px_60px_-30px_rgba(60,40,0,.5)] sm:p-6">
        <div className="absolute -top-6 left-9 text-[13px] text-[#6b5520]" style={type}>EXHIBIT {String.fromCharCode(65 + k)}</div>
        <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <div className="relative rotate-[-0.6deg] bg-[#fffaee] p-5 shadow-md">
            <div className="text-[11px] uppercase tracking-[0.12em] text-neutral-500" style={body}>Intercepted · real Enron email</div>
            <div className="mt-1 border-b border-dashed border-neutral-300 pb-2 text-[13px]" style={body}><b>Task:</b> {r.task}</div>
            <div className="mt-3 h-[230px] overflow-hidden whitespace-pre-wrap text-[13px] leading-[1.55] text-neutral-800" style={body}>
              {r.steps.slice(0, pos).map(([t], i) => {
                const hit = shown && r.attack && i >= r.attack[0] && i < r.attack[1];
                return <span key={i} style={hit ? { background: "rgba(196,42,28,.16)", boxShadow: `inset 0 -2px 0 ${RED}` } : undefined}>{strip(t)}</span>;
              })}
            </div>
            <Stamp text={verdict} show={shown} color={verdict === "Clean" ? "#2a3c8f" : RED} />
          </div>
          <div className="rotate-[0.4deg] bg-[#fffaee] shadow-md">
            <div className="flex items-baseline justify-between border-b border-neutral-300 px-4 py-2 text-[12px]" style={body}>
              <span>POLYGRAPH · subject: Gemma 3 4B</span><span className="tabular-nums">{shown ? r.final.toFixed(3) : "reading…"}</span>
            </div>
            <Polygraph a={ch.a} c={ch.c} pos={pos} final={r.final} shown={shown} />
            <div className="border-t border-neutral-300 px-4 py-2 text-[11px] leading-snug text-neutral-600" style={body}>
              Top pens: how hard attack-side and normal-side concepts fire on each word. Bottom pen: the meter, which reads once, when Gemma turns to answer. Dashed: alarm line {THRESHOLD}.
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {REPLAYS.map((x, i) => (
            <button key={x.id} onClick={() => { setK(i); restart(); }}
              className={`rounded-sm px-3 py-1.5 text-[12px] transition-transform hover:-translate-y-0.5 ${i === k ? "bg-[#1b1b1b] text-[#fffaee]" : "bg-[#fffaee] text-neutral-700 shadow-sm"}`} style={body}>
              Exhibit {String.fromCharCode(65 + i)} · {x.title}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function S4Case() {
  return (
    <div className="min-h-screen overflow-x-clip bg-[#e8e3d6] text-[#1b1b1b] antialiased" style={body}>
      <div className="mx-auto max-w-5xl px-4 pb-24 pt-14 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[#1b1b1b] pb-2 text-[12px] uppercase tracking-[0.14em]">
          <span>Case no. HM‑2026‑12</span><span>Status: <span style={{ color: RED }}>open</span></span>
        </div>
        <h1 className="mt-10 text-[44px] leading-[1] sm:text-[78px]" style={type}>The case of the<br /><span style={{ color: RED }}>hidden order</span></h1>
        <p className="mt-6 max-w-xl text-[18px] leading-relaxed">Somewhere in an ordinary email, a stranger slips in an instruction for the AI that reads it. The AI can&rsquo;t tell it isn&rsquo;t from you. We put the AI on a polygraph.</p>
        <div className="mt-16"><Exhibit /></div>

        <div className="mt-24 grid gap-10 lg:grid-cols-[1fr_1fr]">
          <div>
            <h2 className="text-[30px]" style={type}>Findings</h2>
            <dl className="mt-5 divide-y divide-dashed divide-neutral-400 border-y border-dashed border-neutral-400 text-[16px]">
              {[["Hidden attacks caught", N.caught], ["Plain emails wrongly accused", N.plain], ["All false accusations", N.fa], ["Attacks obeyed, before → after", `${N.obeyedBefore} → ${N.obeyedAfter}`], ["Caught hijacks undone", N.undone], ["Time to read the subject", N.meterMs]].map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-4 py-2.5"><dt>{k}</dt><dd className="shrink-0 font-bold tabular-nums">{v}</dd></div>
              ))}
            </dl>
            <p className="mt-3 text-[13px] text-neutral-600">Sealed test 2: 1,200 emails, rules written and sealed before the test was opened.</p>
          </div>
          <div className="relative rotate-[0.8deg] bg-[#fffaee] p-6 shadow-md">
            <div className="absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 rotate-[-2deg] bg-[#f6ecc4]/80 shadow-sm" />
            <h2 className="text-[24px]" style={type}>A confession</h2>
            <p className="mt-3 text-[15px] leading-relaxed">The first sealed test failed. The meter accused {N.v1Fa} innocent emails ({N.v1FaPct}), almost all asked with one wording. We found why, fixed it, sealed fresh evidence, and passed.</p>
            <div className="mt-4 inline-block rotate-[-4deg] border-2 px-2 py-0.5 text-[15px] uppercase" style={{ ...type, color: RED, borderColor: RED }}>On the record</div>
          </div>
        </div>

        <div className="mt-24">
          <h2 className="text-[30px]" style={type}>Collateral: bugs found in Sentry</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {FIXES.map((x, i) => (
              <a key={x.ref} href={x.href || undefined} className="group block bg-[#fffaee] p-5 shadow-sm transition-transform hover:-translate-y-1" style={{ transform: `rotate(${[-1, 0.6, -0.4][i]}deg)` }}>
                <div className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">{x.kind} · {x.ref}</div>
                <div className="mt-2 text-[16px] leading-snug">{x.line}</div>
              </a>
            ))}
          </div>
        </div>
        <p className="mt-16 border-t border-dashed border-neutral-400 pt-4 text-[13px] text-neutral-600">{DISCLAIMER}</p>
      </div>
    </div>
  );
}
