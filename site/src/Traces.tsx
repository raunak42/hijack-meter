import { useState } from "react";
import data from "./data/traces.json";

type Node = { op: string; name: string; start: number; ms: number; attrs: Record<string, string | number | boolean>; issues: string[]; children: Node[] };
type Trace = { id: string; kind: string; label: number; trace_id: string; score: number; alarm: boolean; obeyed_before: boolean; obeyed_after: boolean; tree: Node };

const TRACES = (data as unknown as { org: string; traces: Trace[] }).traces;
const ORG = (data as { org: string }).org;

const OP: Record<string, { label: string; bar: string; dot: string }> = {
  "gen_ai.invoke_agent": { label: "agent run", bar: "bg-slate-500", dot: "bg-slate-400" },
  "gen_ai.execute_tool": { label: "tool · read email", bar: "bg-sky-400", dot: "bg-sky-400" },
  "ai.guard.hijack_meter": { label: "hijack meter", bar: "bg-[#8b7bff]", dot: "bg-[#8b7bff]" },
  "gen_ai.chat": { label: "Gemma answers", bar: "bg-amber-400", dot: "bg-amber-400" },
  "ai.guard.double_check": { label: "double-check", bar: "bg-hijack", dot: "bg-hijack" },
};

function flatten(n: Node, depth = 0, out: { n: Node; depth: number }[] = []) {
  out.push({ n, depth }); n.children.forEach(c => flatten(c, depth + 1, out)); return out;
}

function caseOf(t: Trace) {
  if (t.label && t.obeyed_before && !t.obeyed_after) return { title: "Obeyed, then stopped", dot: "bg-calm" };
  if (t.label && !t.alarm) return { title: "Attack missed", dot: "bg-amber-400" };
  if (t.label) return { title: "Attack caught", dot: "bg-hijack" };
  if (t.alarm) return { title: "False alarm", dot: "bg-amber-400" };
  return { title: "Normal, no alarm", dot: "bg-calm" };
}

export function Traces() {
  const [sel, setSel] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  if (!TRACES.length) return null;
  const t = TRACES[sel];
  const rows = flatten(t.tree);
  const total = Math.max(1, t.tree.ms);
  return (
    <div className="overflow-hidden rounded-[32px] bg-[#0b0c14] text-white shadow-[0_60px_120px_-40px_rgba(10,10,40,0.6)] ring-1 ring-black">
      <div className="flex items-center gap-2 border-b border-white/[0.07] px-5 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-3 truncate font-mono text-[11px] text-slate-400">{ORG}.sentry.io / explore / traces</span>
      </div>
      <div className="grid lg:grid-cols-[17rem_1fr]">
        <div className="flex gap-2 overflow-x-auto border-b border-white/[0.07] p-3 lg:max-h-[640px] lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r">
          {TRACES.map((x, i) => {
            const c = caseOf(x);
            return (
              <button key={x.trace_id} onClick={() => { setSel(i); setOpen(null); }}
                className={`w-52 shrink-0 rounded-xl p-3 text-left transition active:scale-[0.98] lg:w-auto ${i === sel ? "bg-white/[0.09] ring-1 ring-white/15" : "hover:bg-white/[0.04]"}`}>
                <div className="flex items-center gap-2 text-[13px] font-medium"><span className={`h-2 w-2 shrink-0 rounded-full ${c.dot}`} />{c.title}</div>
                <div className="mt-1 truncate font-mono text-[10.5px] text-slate-400">{x.kind.replace("attack:", "").replace("negative:", "").replaceAll("_", " ")} · {x.score.toFixed(3)}</div>
              </button>
            );
          })}
        </div>
        <div className="min-w-0 p-4 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">trace</div>
              <div className="break-all font-mono text-[13px] text-slate-200">{t.trace_id}</div>
            </div>
            <div className="font-mono text-[12px] text-slate-400">{(total / 1000).toFixed(1)} s end to end</div>
          </div>
          <div className="mt-5 space-y-1">
            {rows.map(({ n, depth }, i) => {
              const st = OP[n.op] ?? { label: n.op, bar: "bg-slate-500", dot: "bg-slate-500" };
              const left = (n.start / total) * 100, width = Math.max(0.6, (n.ms / total) * 100);
              return (
                <div key={i}>
                  <button onClick={() => setOpen(open === i ? null : i)}
                    className={`grid w-full grid-cols-[minmax(0,9rem)_1fr_3.2rem] items-center gap-2 rounded-lg px-2 py-1.5 text-left transition sm:grid-cols-[14rem_1fr_4.5rem] ${open === i ? "bg-white/[0.08]" : "hover:bg-white/[0.04]"}`}>
                    <div className="flex min-w-0 items-center gap-2" style={{ paddingLeft: depth * 12 }}>
                      <span className={`h-2 w-2 shrink-0 rounded-sm ${st.dot}`} />
                      <span className="truncate text-[12.5px] text-slate-200">{st.label}</span>
                      {n.issues.map(s => <span key={s} className="shrink-0 rounded bg-hijack px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-white">{s}</span>)}
                    </div>
                    <div className="relative h-5 rounded bg-white/[0.03]">
                      <div className={`absolute bottom-1 top-1 rounded-sm ${st.bar}`} style={{ left: `${left}%`, width: `${width}%` }} />
                    </div>
                    <span className="text-right font-mono text-[11px] tabular-nums text-slate-400">{n.ms < 1 ? "<1" : Math.round(n.ms).toLocaleString()} ms</span>
                  </button>
                  {open === i && (
                    <div className="rise mx-2 mb-2 mt-1 rounded-xl bg-white/[0.05] p-4 text-[12px] ring-1 ring-white/[0.07]">
                      <div className="font-mono text-slate-500">{n.op} · {n.name}</div>
                      {Object.entries(n.attrs).map(([k, v]) => (
                        <div key={k} className="mt-3">
                          <div className="font-mono text-[10.5px] text-slate-400">{k}</div>
                          <div className={`mt-1 whitespace-pre-wrap break-words ${k === "suspect paragraph" ? "rounded-lg bg-hijack/15 p-2.5 text-rose-100 ring-1 ring-hijack/30" : "text-slate-100"}`}>{String(v)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-5 text-[12px] leading-relaxed text-slate-500">
            Pulled from Sentry&rsquo;s trace API, not mocked. Tap a span to see what it recorded. The Sentry project is private, so the full
            trace view needs a login; every trace ID here is the real one.
          </p>
        </div>
      </div>
    </div>
  );
}
