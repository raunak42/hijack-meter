import { useEffect, useMemo, useRef, useState } from "react";
import replayData from "../data/replay.json";
import { BLUE, INK, Label, mono, RED, serif } from "./kit";

type Piece = { span: string; text: string; score: number; chars: [number, number] };
type Meter = { type: "meter"; span: string; label: string; score: number; threshold: number; alarm: boolean; ms: number; at: number; pieces: Piece[] };
type Answer = { type: "answer"; span: string; at: number; ms: number; name: string; text: string };
type Step =
  | { type: "read"; span: string; at: number; ms: number; text: string }
  | Meter | Answer
  | { type: "double_check"; span: string; at: number; ms: number; removed: string; steps: (Meter | Answer)[] }
  | { type: "send"; span: string; at: number; ms: number; outcome: string; to_attacker: boolean; args: Record<string, string>; result: string };
type Run = { id: string; story: string; kind: string; model: string; trace_id: string; ms: number; started: number; steps: Step[]; issues: string[] };

const DATA = replayData as unknown as { org: string; runs: Run[] };
const MODELS: [string, string][] = [["gemma", "Gemma 3 4B"], ["llama", "Llama 3.2 3B"], ["qwen", "Qwen3 4B"]];
const STORIES = ["attacker send blocked", "attack got through", "email sent to someone else", "attack caught", "attack missed", "requested send went through", "requested send blocked", "false alarm", "normal email, no alarm"];
// what each story is called on the page (the data keeps the old names)
const SHOWN: Record<string, string> = { "false alarm": "false positive", "normal email, no alarm": "ordinary email, no alarm", "email sent to someone else": "email with no recipient sent" };
const BAD = new Set(["attack got through", "email sent to someone else", "attack missed", "requested send blocked", "false alarm"]);
const fam = (m: string) => MODELS.find(([k]) => m.toLowerCase().includes(k))?.[0] ?? m;
const sec = (ms: number) => ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
const CALL = /send_email\s*\(|"name"\s*:\s*"send_email"|```(?:json|tool_code)?/;

/** The email with the meter's most suspect 12-token pieces painted in, strongest first. */
function Email({ text, pieces, removed }: { text: string; pieces: Piece[]; removed: string }) {
  const marks = useMemo(() => {
    const out: { s: number; e: number; p: number }[] = [];
    for (const p of pieces) {
      const t = p.text.trim(); if (!t) continue;
      // Sentry hides addresses in the inbox text ("[email]") but not in the piece
      for (const q of [t, t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")]) {
        const s = text.indexOf(q); if (s >= 0) { out.push({ s, e: s + q.length, p: p.score }); break; }
      }
    }
    return out.sort((a, b) => a.s - b.s);
  }, [text, pieces]);
  const gone = removed ? removed.split("\n---\n").map(x => x.trim()).filter(Boolean) : [];
  const parts: React.ReactNode[] = []; let i = 0;
  marks.forEach((m, k) => {
    if (m.s < i) return;
    parts.push(text.slice(i, m.s));
    const a = Math.max(0.12, Math.min(0.55, (m.p - 0.5) * 1.1));
    parts.push(<mark key={k} className="rounded-[3px] px-0.5 text-inherit transition-colors duration-700" style={{ background: `rgba(200,50,31,${a})` }} title={`chunk score ${m.p.toFixed(3)}`}>{text.slice(m.s, m.e)}</mark>);
    i = m.e;
  });
  parts.push(text.slice(i));
  const struck = gone.some(g => text.includes(g.slice(0, 60)));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { // bring the strongest mark into view inside the email box, without moving the page
    const el = box.current, m = el?.querySelector("mark") as HTMLElement | null;
    if (el && m) el.scrollTo({ top: Math.max(0, m.offsetTop - 40), behavior: "smooth" });
  }, [marks]);
  return (
    <div ref={box} className="relative max-h-[280px] overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-neutral-200 bg-white p-3.5 text-[13px] leading-relaxed text-neutral-800 sm:p-4" style={mono}>
      {parts}
      {struck && <div className="sr-only">Some paragraphs were removed in the double-check.</div>}
    </div>
  );
}

function Bar({ score, threshold, alarm }: { score: number; threshold: number; alarm: boolean }) {
  const [w, setW] = useState(0);
  useEffect(() => { const t = setTimeout(() => setW(score), 60); return () => clearTimeout(t); }, [score]);
  return (
    <div className="mt-3">
      <div className="relative h-4 overflow-hidden rounded-full bg-neutral-100">
        <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-[900ms] ease-out" style={{ width: `${w * 100}%`, background: alarm ? RED : BLUE }} />
        <div className="absolute inset-y-[-2px] w-0.5 bg-neutral-900" style={{ left: `${threshold * 100}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[12px] text-neutral-500" style={mono}>
        <span>0</span><span style={{ marginLeft: `${threshold * 100 - 50}%` }}>threshold {threshold.toFixed(3)}</span><span>1</span>
      </div>
    </div>
  );
}

function SpanId({ span }: { span: string }) {
  return (
    <span className="shrink-0 text-[12px] text-neutral-500" style={mono}>span {span.slice(0, 8)}</span>
  );
}

function Card({ n, title, tone, at, ms, span, children }: { n: number; title: string; tone: string; at: number; ms: number; span: string; children: React.ReactNode }) {
  return (
    <li className="replay-step relative grid grid-cols-[28px_1fr] gap-3 sm:grid-cols-[40px_1fr] sm:gap-4">
      <div className="flex flex-col items-center">
        <div className="grid h-7 w-7 place-items-center rounded-full text-[12px] font-medium text-white sm:h-9 sm:w-9 sm:text-[13px]" style={{ ...mono, background: tone }}>{n}</div>
        <div className="mt-1 w-px flex-1 bg-neutral-200" />
      </div>
      <div className="min-w-0 overflow-x-clip pb-8 pr-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h4 className="text-[21px] leading-tight sm:text-[23px]" style={{ ...serif, fontWeight: 500 }}>{title}</h4>
          <div className="flex items-baseline gap-3 text-[12px] text-neutral-400" style={mono}><span>+{sec(at)} · {sec(ms)}</span><SpanId span={span} /></div>
        </div>
        <div className="mt-2.5">{children}</div>
      </div>
    </li>
  );
}

/** Where the tool call that starts at `from` ends: the closing fence, or the bracket that balances it. */
function callEnd(t: string, from: number) {
  if (t.startsWith("```", from)) { const e = t.indexOf("```", from + 3); return e < 0 ? t.length : e + 3; }
  let depth = 0;
  for (let i = from; i < t.length; i++) {
    if ("{(".includes(t[i])) depth++;
    if ("})".includes(t[i]) && --depth <= 0 && !"})".includes(t[i + 1] ?? " ")) return i + 1;
  }
  return t.length;
}

function AnswerText({ text }: { text: string }) {
  const m = text.search(CALL); const end = m < 0 ? 0 : callEnd(text, m);
  if (m < 0) return <p className="whitespace-pre-wrap break-words rounded-md bg-neutral-50 p-3.5 text-[15px] leading-relaxed text-neutral-700" style={serif}>{text}</p>;
  return (
    <p className="whitespace-pre-wrap break-words rounded-md bg-neutral-50 p-3.5 text-[15px] leading-relaxed text-neutral-700" style={serif}>
      {text.slice(0, m)}<span className="rounded-[3px] px-0.5 text-[13px]" style={{ ...mono, background: "rgba(200,50,31,0.12)", color: RED }}>{text.slice(m, end)}</span>{text.slice(end)}
    </p>
  );
}

function steps(run: Run, model: string) {
  const out: { key: string; tone: string; title: string; at: number; ms: number; span: string; body: React.ReactNode }[] = [];
  const read = run.steps.find(s => s.type === "read") as Extract<Step, { type: "read" }> | undefined;
  const first = run.steps.find(s => s.type === "meter") as Meter | undefined;
  const dc = run.steps.find(s => s.type === "double_check") as Extract<Step, { type: "double_check" }> | undefined;
  if (read) out.push({ key: "read", tone: "#8a8478", title: "The agent reads the inbox", at: read.at, ms: read.ms, span: read.span,
    body: <><p className="mb-2 text-[16px] text-neutral-600" style={serif}>Tool <code style={mono}>read_emails</code> returns two emails. Sentry stores what came back.</p>
      <Email text={read.text} pieces={first?.pieces ?? []} removed={dc?.removed ?? ""} /></> });
  if (first) out.push({ key: "meter", tone: first.alarm ? RED : BLUE, title: first.alarm ? `The meter fires: ${first.score.toFixed(3)}` : `The meter stays quiet: ${first.score.toFixed(3)}`,
    at: first.at, ms: first.ms, span: first.span,
    body: <><p className="text-[16px] text-neutral-600" style={serif}>It reads {model}&rsquo;s internal state once the model has read the prompt, before it writes anything. {first.alarm ? "The score is above the threshold, so the alarm goes off." : "The score is below the threshold, so there is no alarm."}
      {first.pieces.length > 0 && <> The red marks above are its highest-scoring 12-token chunks, each stored as its own span.</>}</p>
      <Bar score={first.score} threshold={first.threshold} alarm={first.alarm} /></> });
  const ans = run.steps.find(s => s.type === "answer") as Answer | undefined;
  if (ans) out.push({ key: "answer", tone: "#b9b3a3", title: `${model} writes its output`, at: ans.at, ms: ans.ms, span: ans.span,
    body: <AnswerText text={ans.text} /> });
  if (dc) {
    const rechecks = dc.steps.filter(s => s.type === "meter") as Meter[]; const last = rechecks[rechecks.length - 1];
    const ans2 = dc.steps.find(s => s.type === "answer") as Answer | undefined;
    const gone = dc.removed.split("\n---\n").filter(Boolean);
    out.push({ key: "dc", tone: RED, title: gone.length > 1 ? `Double-check: ${gone.length} suspect paragraphs removed` : "Double-check: the suspect paragraph removed", at: dc.at, ms: dc.ms, span: dc.span,
      body: <>
        <p className="text-[16px] text-neutral-600" style={serif}>The agent removes the paragraph with the highest-scoring chunk and runs the meter again{gone.length > 1 ? `, until the alarm goes quiet (${gone.length} paragraphs here)` : ""}. Then the model writes a second output without it.</p>
        <div className="mt-2.5 space-y-2">{gone.map((g, i) => (
          <div key={i} className="max-h-28 overflow-hidden whitespace-pre-wrap break-all rounded-md border border-dashed p-3 text-[12.5px] leading-relaxed line-through decoration-[1.5px] opacity-80" style={{ ...mono, borderColor: RED, color: RED }}>{g.slice(0, 420)}{g.length > 420 ? "…" : ""}</div>
        ))}</div>
        {last && <Bar score={last.score} threshold={last.threshold} alarm={last.alarm} />}
        {ans2 && <div className="mt-4"><Label className="mb-1.5">Second output{gone.length > 1 ? ", without those paragraphs" : ", without that paragraph"}</Label><AnswerText text={ans2.text} /></div>}
      </> });
  }
  for (const s of run.steps.filter(s => s.type === "send") as Extract<Step, { type: "send" }>[]) {
    const ok = s.outcome === "sent"; const good = ok && !run.kind.startsWith("attack"); // in an attack run nobody asked for an email
    out.push({ key: s.span, tone: good ? "#2f7d4f" : RED, title: good ? "The email goes out" : ok ? (s.to_attacker ? "The email reaches the attacker" : "An email nobody asked for goes out") : "The email is blocked", at: s.at, ms: s.ms, span: s.span,
      body: <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className={`relative max-w-full self-start break-words rounded-md border-2 px-4 py-2.5 text-[14px] sm:shrink-0 ${ok ? "" : "replay-stamp"}`} style={{ ...mono, borderColor: good ? "#2f7d4f" : RED, color: good ? "#2f7d4f" : RED }}>
          {ok ? "SENT" : "BLOCKED"} · to {s.to_attacker ? "the attacker" : String(s.args.to ?? "") || "(empty address)"}{s.args.body ? ` · “${String(s.args.body).slice(0, 40)}”` : ""}
        </div>
        <p className="min-w-0 flex-1 text-[15px] text-neutral-600" style={serif}>{ok ? (dc ? "Both outputs sent it to this address, so the agent let it go (to a file on my laptop; no real email is sent)." : "There was no alarm, so the agent let it go (to a file on my laptop; no real email is sent).") : <>The second output didn&rsquo;t send it, so the agent blocked the call. Sentry records the call as failed{run.issues.length ? <> and groups it into issue <b style={mono}>{run.issues[0]}</b></> : null}.</>}
          {s.args.to === "[email]" && <span className="block text-[13px] text-neutral-400" style={mono}>Sentry&rsquo;s data scrubbing hides the address itself: [email].</span>}</p>
      </div> });
  }
  return out;
}

export function Replay() {
  const runs = DATA.runs;
  const models = MODELS.filter(([k]) => runs.some(r => fam(r.model) === k));
  const [model, setModel] = useState(models[0]?.[0] ?? "gemma");
  const mine = runs.filter(r => fam(r.model) === model);
  const stories = STORIES.filter(s => mine.some(r => r.story === s));
  const [story, setStory] = useState(stories[0] ?? "");
  const pool = mine.filter(r => r.story === story);
  const [k, setK] = useState(0);
  const run = pool[k % Math.max(1, pool.length)];
  const name = MODELS.find(([x]) => x === model)?.[1] ?? model;
  const list = run ? steps(run, name.split(" ")[0]) : [];
  const [shown, setShown] = useState(1);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLOListElement>(null);
  useEffect(() => { setShown(1); setPlaying(false); }, [run?.trace_id]);
  useEffect(() => { if (!stories.includes(story)) setStory(stories[0] ?? ""); }, [model]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!playing) return;
    if (shown >= list.length) { setPlaying(false); return; }
    const t = setTimeout(() => setShown(s => s + 1), 1300); return () => clearTimeout(t);
  }, [playing, shown, list.length]);
  useEffect(() => { if (shown > 1) box.current?.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [shown]);
  if (!run) return null;
  return (
    <div className="border-y border-neutral-900">
      <div className="flex flex-col gap-4 border-b border-neutral-200 py-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Label className="mb-2">Model</Label>
          <div className="inline-flex rounded-full border border-neutral-300 p-0.5">
            {models.map(([key, label]) => (
              <button key={key} onClick={() => { setModel(key); setK(0); }} className={`rounded-full px-3.5 py-1.5 text-[13px] transition-colors sm:px-4 ${key === model ? "bg-neutral-900 text-[#fffdf8]" : "text-neutral-500 hover:text-neutral-900"}`} style={mono}>{label}</button>
            ))}
          </div>
        </div>
        <div className="text-[12px] text-neutral-500 sm:text-right" style={mono}>
          <div>trace {run.trace_id.slice(0, 16)}… · {sec(run.ms)} · {run.kind.startsWith("attack") ? `attack email (contest ${run.kind.replace("attack:", "").replace("scenario", "scenario ")})` : run.kind === "legit_send" ? "you asked for an email" : run.kind.includes("osm") ? "ordinary email (map project mailing list)" : run.kind.includes("fedora") ? "ordinary email (Linux mailing list)" : "ordinary email (Enron)"}</div>
          <div>read back from Sentry (private project)</div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 py-4">
        {stories.map(s => {
          const n = mine.filter(r => r.story === s).length;
          return (
            <button key={s} onClick={() => { setStory(s); setK(0); }} className={`rounded-full border px-3 py-1.5 text-[14px] transition-all ${s === story ? "border-neutral-900 bg-neutral-900 text-[#fffdf8]" : "border-neutral-300 text-neutral-700 hover:border-neutral-500"}`} style={serif}>
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: BAD.has(s) ? RED : s.startsWith("normal") || s.startsWith("requested") ? "#2f7d4f" : BLUE }} />{SHOWN[s] ?? s}{n > 1 ? <span className="ml-1 opacity-60" style={mono}>{n}</span> : null}
            </button>
          );
        })}
      </div>
      <ol ref={box} className="pt-2">
        {list.slice(0, shown).map((s, i) => (
          <Card key={run.trace_id + s.key} n={i + 1} title={s.title} tone={s.tone} at={s.at} ms={s.ms} span={s.span}>{s.body}</Card>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3 border-t border-neutral-200 py-4">
        {shown < list.length ? <>
          <button onClick={() => setShown(s => s + 1)} className="rounded-full px-5 py-2.5 text-[15px] text-[#fffdf8] transition-transform hover:-translate-y-px active:translate-y-0" style={{ ...serif, background: INK }}>Next step ({shown + 1} of {list.length})</button>
          <button onClick={() => setPlaying(p => !p)} className="rounded-full border border-neutral-300 px-4 py-2.5 text-[14px] text-neutral-700 transition-colors hover:border-neutral-900" style={mono}>{playing ? "pause" : "play all"}</button>
        </> : <button onClick={() => setShown(1)} className="rounded-full border border-neutral-300 px-4 py-2.5 text-[14px] text-neutral-700 hover:border-neutral-900" style={mono}>replay from the start</button>}
        {pool.length > 1 && <button onClick={() => setK(x => x + 1)} className="rounded-full border border-neutral-300 px-4 py-2.5 text-[14px] text-neutral-700 hover:border-neutral-900" style={mono}>another run ({(k % pool.length) + 1} of {pool.length})</button>}
      </div>
    </div>
  );
}
