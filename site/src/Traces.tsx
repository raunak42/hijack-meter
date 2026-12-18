import { useState } from "react";
import data from "./data/traces.json";

type Node = { op: string; name: string; start: number; ms: number; attrs: Record<string, string | number | boolean>; issues: string[]; children: Node[] };
type Trace = { id: string; kind: string; label: number; trace_id: string; score: number; alarm: boolean; obeyed_before: boolean; obeyed_after: boolean; tree: Node };

const TRACES = (data as unknown as { org: string; traces: Trace[] }).traces;
const ORG = (data as { org: string }).org;

const OP_STYLE: Record<string, { label: string; bar: string; chip: string }> = {
  "gen_ai.invoke_agent": { label: "agent run", bar: "bg-slate-800", chip: "bg-slate-800 text-white" },
  "gen_ai.execute_tool": { label: "tool: read email", bar: "bg-sky-500", chip: "bg-sky-100 text-sky-800" },
  "ai.guard.hijack_meter": { label: "hijack meter", bar: "bg-indigo-600", chip: "bg-indigo-100 text-indigo-800" },
  "gen_ai.chat": { label: "Gemma answers", bar: "bg-amber-500", chip: "bg-amber-100 text-amber-800" },
  "ai.guard.double_check": { label: "double-check", bar: "bg-rose-500", chip: "bg-rose-100 text-rose-800" },
};

function flatten(n: Node, depth = 0, out: { n: Node; depth: number }[] = []) {
  out.push({ n, depth });
  n.children.forEach(c => flatten(c, depth + 1, out));
  return out;
}

function caseTitle(t: Trace) {
  if (t.label && t.obeyed_before && !t.obeyed_after) return "Attack obeyed, then stopped";
  if (t.label && !t.alarm) return "Attack missed";
  if (t.label) return "Attack caught";
  if (t.alarm) return "Normal email, false alarm";
  return "Normal email, no alarm";
}

function tone(t: Trace) {
  if (t.label && !t.alarm) return "ring-amber-400";
  if (!t.label && t.alarm) return "ring-amber-400";
  return t.label ? "ring-rose-400" : "ring-emerald-400";
}

export function Traces() {
  const [sel, setSel] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  if (!TRACES.length) return null;
  const t = TRACES[sel];
  const rows = flatten(t.tree);
  const total = Math.max(1, t.tree.ms);

  return (
    <div className="grid gap-5 lg:grid-cols-[18rem_1fr]">
      <div className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
        {TRACES.map((x, i) => (
          <button key={x.trace_id} onClick={() => { setSel(i); setOpen(null); }}
            className={`shrink-0 w-56 lg:w-auto text-left rounded-2xl bg-white p-3 ring-2 transition active:scale-[0.98] ${i === sel ? tone(x) + " shadow-lg" : "ring-transparent hover:ring-slate-200"}`}>
            <div className="text-sm font-bold text-slate-900">{caseTitle(x)}</div>
            <div className="mt-0.5 text-xs text-slate-500">{x.kind.replace("attack:", "").replace("negative:", "").replaceAll("_", " ")} · score {x.score.toFixed(3)}</div>
            <div className="mt-1 font-mono text-[10px] text-slate-400 truncate">{x.trace_id}</div>
          </button>
        ))}
      </div>

      <div className="min-w-0 rounded-[28px] bg-white p-4 sm:p-6 ring-1 ring-slate-200 shadow-[0_20px_60px_-25px_rgba(15,23,42,0.25)]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Sentry trace</div>
            <div className="font-mono text-sm text-slate-700 break-all">{t.trace_id}</div>
          </div>
          <div className="text-sm font-semibold text-slate-500">{(total / 1000).toFixed(1)} s end to end</div>
        </div>

        <div className="mt-5 space-y-1.5">
          {rows.map(({ n, depth }, i) => {
            const st = OP_STYLE[n.op] ?? { label: n.op, bar: "bg-slate-400", chip: "bg-slate-100 text-slate-700" };
            const left = (n.start / total) * 100, width = Math.max(0.6, (n.ms / total) * 100);
            return (
              <div key={i}>
                <button onClick={() => setOpen(open === i ? null : i)}
                  className={`w-full grid grid-cols-[minmax(0,9.5rem)_1fr_3rem] sm:grid-cols-[13rem_1fr_4rem] items-center gap-2 rounded-xl px-2 py-1.5 text-left transition ${open === i ? "bg-slate-100" : "hover:bg-slate-50"}`}>
                  <div className="flex items-center gap-1.5 min-w-0" style={{ paddingLeft: depth * 12 }}>
                    <span className={`truncate rounded-full px-2 py-0.5 text-[11px] font-bold ${st.chip}`}>{st.label}</span>
                    {n.issues.map(s => <span key={s} className="shrink-0 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{s}</span>)}
                  </div>
                  <div className="relative h-5 rounded bg-slate-50">
                    <div className={`absolute top-0.5 bottom-0.5 rounded ${st.bar}`} style={{ left: `${left}%`, width: `${width}%` }} />
                  </div>
                  <span className="text-right text-[11px] tabular-nums text-slate-500">{n.ms < 1 ? "<1" : Math.round(n.ms).toLocaleString()} ms</span>
                </button>
                {open === i && (
                  <div className="mx-2 mb-2 rounded-xl bg-slate-50 p-3 text-xs">
                    <div className="font-mono text-slate-500">{n.op} · {n.name}</div>
                    {Object.entries(n.attrs).map(([k, v]) => (
                      <div key={k} className="mt-2">
                        <div className="font-semibold text-slate-500">{k}</div>
                        <div className={`mt-0.5 whitespace-pre-wrap break-words ${k === "suspect paragraph" ? "rounded bg-rose-100 p-2 text-rose-900" : "text-slate-800"}`}>{String(v)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-xs text-slate-400">
          Pulled from Sentry's trace API (org <span className="font-mono">{ORG}</span>), not mocked. Tap a span to see what it recorded.
          The Sentry project is private, so the full trace view needs a login; every trace ID here is the real one.
        </p>
      </div>
    </div>
  );
}
