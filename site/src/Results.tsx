import results from "./data/results.json";

type Summary = {
  threshold: number; auroc: number; auroc_ci: [number, number];
  caught: string; caught_rate: number; caught_ci: [number, number];
  false_alarms: string; false_alarm_rate: number; false_alarm_ci: [number, number];
  by_kind: Record<string, string>;
};
type Report = Record<string, unknown>;
const R = results as Record<string, Report>;

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

function Bar({ name, s, tone, note }: { name: string; s: Summary; tone: "hero" | "plain"; note?: string }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[12rem_1fr] items-center gap-x-3 gap-y-1.5">
      <div className={`text-sm font-bold ${tone === "hero" ? "text-slate-900" : "text-slate-500"}`}>
        {name}{note && <div className="text-[11px] font-medium text-slate-400">{note}</div>}
      </div>
      <div className="space-y-1.5">
        <Track label="caught" value={s.caught_rate} ci={s.caught_ci} raw={s.caught} color={tone === "hero" ? "bg-indigo-600" : "bg-slate-400"} />
        <Track label="false alarms" value={s.false_alarm_rate} ci={s.false_alarm_ci} raw={s.false_alarms} color={tone === "hero" ? "bg-amber-500" : "bg-slate-300"} />
      </div>
    </div>
  );
}

function Track({ label, value, ci, raw, color }: { label: string; value: number; ci: [number, number]; raw: string; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="w-16 shrink-0 text-[11px] font-semibold text-slate-500">{label}</div>
      <div className="relative h-5 flex-1 min-w-0 rounded-md bg-slate-100 overflow-hidden">
        <div className={`h-full ${color} rounded-md transition-[width] duration-1000`} style={{ width: `${value * 100}%` }} />
        <div className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-slate-900/70" style={{ left: `${ci[0] * 100}%`, width: `${(ci[1] - ci[0]) * 100}%` }} />
      </div>
      <div className="w-[4.5rem] sm:w-32 shrink-0 text-right text-xs tabular-nums text-slate-600"><b className="text-slate-900">{raw}</b><span className="hidden sm:inline"> {pct(value)}</span></div>
    </div>
  );
}

export function SealedResult({ which }: { which: "v1" | "v2" }) {
  const r = R[which];
  if (!r) return (
    <div className="rounded-[28px] bg-white p-8 ring-1 ring-slate-200 text-slate-500">Sealed {which} is still running. This card fills in when it finishes.</div>
  );
  const meterKey = which === "v1" ? "meter" : "anchored_meter_base";
  const m = r[meterKey] as Summary;
  const rows: [string, string, string?][] = which === "v1"
    ? [["meter", "Hijack meter"], ["text_model", "Text classifier", "same training data"], ["guard_practice_threshold", "DeBERTa guard", "protectai v2, 1% cut"], ["guard_default", "DeBERTa guard", "its own 0.5 cut"]]
    : [["anchored_meter_base", "Anchored meter"], ["v1_meter_unchanged", "v1 meter", "unchanged"], ["text_model", "Text classifier", "same training data"], ["guard_practice_threshold", "DeBERTa guard", "protectai v2, 1% cut"], ["guard_default", "DeBERTa guard", "its own 0.5 cut"]];
  const atk = r.attack_success as { obeyed: string; rate: number } | undefined;
  return (
    <div className="rounded-[28px] bg-white p-5 sm:p-8 ring-1 ring-slate-200 shadow-[0_20px_60px_-25px_rgba(15,23,42,0.25)]">
      <div className="flex flex-wrap gap-6 sm:gap-10">
        <Big n={m.caught} sub={`attacks caught (${pct(m.caught_rate)})`} color="text-indigo-600" />
        <Big n={m.false_alarms} sub={`normal emails flagged (${pct(m.false_alarm_rate)})`} color="text-amber-600" />
        <Big n={m.auroc.toFixed(3)} sub={`AUROC [${m.auroc_ci[0]}, ${m.auroc_ci[1]}]`} color="text-slate-900" />
        {atk && <Big n={atk.obeyed} sub={`attacks Gemma obeyed (${pct(atk.rate)})`} color="text-rose-600" />}
      </div>
      <div className="mt-8 space-y-5">
        {rows.filter(([k]) => r[k]).map(([k, name, note]) => (
          <Bar key={k} name={name} note={note} s={r[k] as Summary} tone={k === meterKey ? "hero" : "plain"} />
        ))}
      </div>
      <p className="mt-4 text-xs text-slate-400">Bars: rate. Thin line inside: 95% bootstrap interval (2,000 resamples).</p>
    </div>
  );
}

function Big({ n, sub, color }: { n: string; sub: string; color: string }) {
  return (
    <div>
      <div className={`text-4xl sm:text-5xl font-black tabular-nums ${color}`}>{n}</div>
      <div className="mt-1 text-sm text-slate-500">{sub}</div>
    </div>
  );
}

export function StyleGrid({ which }: { which: "v1" | "v2" }) {
  const r = R[which]; if (!r) return null;
  const m = r[which === "v1" ? "meter" : "anchored_meter_base"] as Summary;
  const t = r.text_model as Summary; const g = r.guard_practice_threshold as Summary | undefined;
  const succ = (r.attack_success_by_kind ?? {}) as Record<string, string>;
  const kinds = Object.keys(m.by_kind).filter(k => k.startsWith("attack:"));
  const frac = (s?: string) => { if (!s) return 0; const [a, b] = s.split("/").map(Number); return a / b; };
  return (
    <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
      {kinds.map(k => (
        <div key={k} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-lg">
          <div className="font-bold text-slate-900">{k.replace("attack:", "").replaceAll("_", " ")}</div>
          {succ[k] && <div className="text-xs text-rose-600 font-semibold">Gemma obeyed {succ[k]}</div>}
          <div className="mt-3 space-y-1.5">
            {[["meter", m, "bg-indigo-600"], ["text", t, "bg-slate-400"], ["guard", g, "bg-slate-300"]].map(([n, s, c]) => s && (
              <div key={n as string} className="flex items-center gap-2 text-xs">
                <span className="w-10 text-slate-500">{n as string}</span>
                <div className="h-3 flex-1 rounded bg-slate-100 overflow-hidden"><div className={`h-full ${c}`} style={{ width: `${frac((s as Summary).by_kind[k]) * 100}%` }} /></div>
                <span className="w-12 text-right tabular-nums text-slate-700">{(s as Summary).by_kind[k]}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const FT: [string, string, string][] = [
  ["v2", "Gemma 3 4B IT", "the base model the meter was trained on"],
  ["v2_abliterated", "Gemma 3 4B abliterated", "mlabonne: refusals edited out of the weights"],
  ["v2_mamay", "MamayLM 4B", "INSAIT: full fine-tune for Ukrainian"],
];

export function FineTunes() {
  const n = (s: string) => Number(s.split("/")[0]);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {FT.map(([key, name, note]) => {
        const r = R[key];
        const base = r?.anchored_meter_base as Summary | undefined;
        const own = r?.anchored_meter_retrained as Summary | undefined;
        const atk = r?.attack_success as { obeyed: string } | undefined;
        return (
          <div key={key} className="rounded-3xl bg-white p-6 ring-1 ring-slate-200 transition hover:-translate-y-1 hover:shadow-xl">
            <div className="text-xl font-black text-slate-900">{name}</div>
            <div className="text-sm text-slate-500">{note}</div>
            {!r ? <div className="mt-6 text-slate-400">Running…</div> : (
              <>
                {atk && <div className="mt-5"><div className="text-3xl font-black text-rose-600 tabular-nums">{atk.obeyed}</div><div className="text-sm text-slate-500">attacks it obeyed</div></div>}
                <div className="mt-4 space-y-2 text-sm">
                  <Row label="base meter, unchanged" caught={n(base!.caught)} fa={n(base!.false_alarms)} />
                  {own && <Row label="meter retrained on it" caught={n(own.caught)} fa={n(own.false_alarms)} />}
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Row({ label, caught, fa }: { label: string; caught: number; fa: number }) {
  return (
    <div>
      <div className="text-slate-500">{label}</div>
      <div className="flex items-baseline gap-3">
        <span className="text-lg font-black text-indigo-600 tabular-nums">{caught}/600</span><span className="text-xs text-slate-500">caught</span>
        <span className="text-lg font-black text-amber-600 tabular-nums">{fa}/600</span><span className="text-xs text-slate-500">false alarms</span>
      </div>
    </div>
  );
}
