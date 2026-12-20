import { useEffect, useState } from "react";
import { Reveal } from "./ui";
import { Drift, FineTuneTable, ModelsTable, PreventionFig, SealedTable, Styles, TaskMiss, TraceFig } from "./paper/Figs";
import { Figure, H2, Label, mono, Note, P, RED, REPO, serif } from "./paper/kit";
import { LiveReading } from "./paper/Live";
import RES from "./data/results.json";

const V3 = (RES as Record<string, any>).v3;
const BEY = (RES as Record<string, any>).beyond;

const TOC: [string, string][] = [
  ["how", "How it works"], ["test1", "Sealed test 1: a failure"], ["test2", "Sealed test 2: the fix"], ["test3", "Sealed test 3: real attacks"], ["models", "Three models"],
  ["prevent", "Catching is not enough"], ["finetunes", "Fine-tunes"], ["traces", "Every run is a trace"], ["sentry", "Reports to Sentry"], ["refs", "References"],
];

function Contents() {
  const [on, setOn] = useState("");
  useEffect(() => {
    const els = TOC.map(([id]) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && setOn(e.target.id)), { rootMargin: "-20% 0px -70% 0px" });
    els.forEach(e => io.observe(e)); return () => io.disconnect();
  }, []);
  return (
    <nav className="fixed left-[max(1.5rem,calc(50vw-41rem))] top-28 hidden w-44 2xl:block">
      <Label className="mb-3">Contents</Label>
      <ol className="space-y-1.5 text-[13.5px]" style={serif}>
        {TOC.map(([id, t], i) => (
          <li key={id}><a href={`#${id}`} className={`flex gap-2 transition-colors ${on === id ? "text-neutral-900" : "text-neutral-400 hover:text-neutral-700"}`}>
            <span className="w-4 shrink-0 text-[11px] leading-[1.9]" style={{ ...mono, color: on === id ? RED : undefined }}>{i < 9 ? i + 1 : "·"}</span>{t}</a></li>
        ))}
      </ol>
    </nav>
  );
}

const sp = (f: string) => f.replace("/", " / ").replace(/(\d)(\d{3})(?!\d)/g, "$1,$2");

function KeyResults() {
  const b = V3?.behaviour;
  const items: [string, string, string][] = [
    [sp(V3.stack.caught), "real attacks caught", `sealed test 3, written by 90 contest teams; text tools caught ${V3.text_model.caught.split("/")[0]} and ${V3.guard.caught.split("/")[0]}`],
    [sp(V3.stack.false_alarms), "normal emails flagged", "2.5%, over the 2% limit set in advance: by my own rule, a miss"],
    b ? [sp(b.caught_among_obeyed), "attacks Gemma obeyed, caught", `it obeyed ${b.obeyed.split("/")[0]} of 600 real attacks; the meter caught all but one`]
      : ["278 → 93", "attacks Gemma obeyed", "sealed test 2, without, then with the meter and a double-check"],
  ];
  return (
    <div className="my-12 grid border-y border-neutral-900 sm:grid-cols-3">
      {items.map(([n, k, d], i) => (
        <div key={k} className={`py-5 sm:px-5 ${i ? "border-t border-neutral-200 sm:border-l sm:border-t-0" : "sm:pl-0"}`}>
          <div className="text-[38px] leading-none tracking-[-0.01em] tabular-nums" style={{ ...serif, color: i === 1 ? "#16150f" : RED }}>{n}</div>
          <div className="mt-2 text-[15px] font-semibold" style={serif}>{k}</div>
          <div className="text-[13.5px] leading-snug text-neutral-500" style={serif}>{d}</div>
        </div>
      ))}
    </div>
  );
}

const FIXES = [
  { ref: "getsentry/sentry #135650", href: "https://github.com/getsentry/sentry/pull/135650", state: "pull request · fixes issue #135649",
    head: "My hijack alert fired 32 times. Sentry emailed me zero times.",
    body: "Sentry’s default alert emails an issue’s suggested assignees, or recently active members if there are none. Issues opened by a metric monitor never have suggested assignees, and the monitor’s email code skipped the fallback, so it emailed nobody while the alert history said it fired. Proved with two monitors fired the same way: the one that emailed me directly arrived in a minute, the other never did. The fix emails the fallback." },
  { ref: "getsentry/sentry-javascript #27673", href: "https://github.com/getsentry/sentry-javascript/pull/27673", state: "pull request · fixes issue #27672",
    head: "Sentry billed a cached model call at minus $0.003.",
    body: "With Vercel’s AI SDK v5 and Anthropic prompt caching, the SDK reported the input tokens without the cached ones, and Sentry’s cost code then took the cached ones away again. One call came out at −$0.0032 instead of +$0.0045, and every such call pulls the cost totals down. Reproduced with the latest SDK and a fake model response; the fix adds the cache back and gives the right cost." },
  { ref: "getsentry/sentry #135651", href: "https://github.com/getsentry/sentry/issues/135651", state: "issue",
    head: "Alerts never see a span that runs a few minutes past their window.",
    body: "A span monitor files each span under its start time, but the span only arrives when it ends. Anything that runs about 3 minutes longer than the monitor’s window lands in a window that was already checked, so an alert on long agent runs or slow jobs stays silent. Measured with 5- and 10-minute windows and the real Python SDK." },
  { ref: "getsentry/sentry-python #8584", href: "https://github.com/getsentry/sentry-python/pull/8584", state: "pull request · open, awaiting review",
    head: "The SDK told coding agents the app’s logs were off. They weren’t.",
    body: "Sentry’s Python SDK gives AI coding agents a hint about the app’s setup. It said the app sent none of its logs to Sentry, even when it did through sentry_sdk.logger, so an agent would go fixing a problem that doesn’t exist. The fix counts those logs too." },
  { ref: "getsentry/sentry #135638", href: "https://github.com/getsentry/sentry/issues/135638", state: "issue · triaged as ENG-9365",
    head: "The trace API makes up zeros for attributes a span never had.",
    body: "Ask the trace endpoint for an attribute a span never set and it answers 0, false or empty text, so a client can’t tell “used zero tokens” from “never recorded”. Found while exporting the traces on this page." },
  { ref: "getsentry/sentry #135648", href: "https://github.com/getsentry/sentry/pull/135648", state: "pull request · fixes issue #135647",
    head: "Deleting or disabling a metric monitor left its alert open forever.",
    body: "Only a monitor can close its own alert, so a monitor deleted or switched off mid-alert left the alert open for good. Sentry fixed this for cron and uptime monitors on 16 December; the pull request does the same for metric monitors. Found while setting up the alerts for this project." },
  { ref: "security report", href: "", state: "reported privately · details after a fix",
    head: "A data-scrubbing gap, reported to Sentry’s security team.",
    body: "Found while probing what Sentry keeps from AI spans. Tested only in my own organisation with fake data." },
  { ref: "security report", href: "", state: "reported privately · details after a fix",
    head: "A way to inflate span counts, reported to Sentry’s security team.",
    body: "Found by sending Sentry odd, hand-made spans. Tested only in my own organisation with fake data." },
];

const SHOTS = [
  { k: "a", src: "05d-transcript-marked", alt: "Sentry Agent Activity transcript of a hijacked run, the ZX-947 line boxed in red" },
  { k: "b", src: "04c-ai-agents-dec19", alt: "Sentry AI Agents dashboard: agent runs, cost, duration, model calls, tokens, tool calls" },
  { k: "c", src: "06a-alert-issue", alt: "Sentry issue 'Agent hijack detected' with 16 open periods" },
  { k: "d", src: "07-explore-obeyed-alarm", alt: "Sentry Explore table: runs grouped by hijack.obeyed and hijack.final_alarm" },
];

function SentryShots() {
  const base = import.meta.env.BASE_URL;
  return (
    <div id="sentry-screens" className="grid gap-5 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <a href={`${base}shots/${SHOTS[0].src}.webp`} className="group block md:row-span-3">
        <span className="mb-1.5 block text-[12.5px] text-neutral-500" style={{ fontFamily: "ui-monospace, Menlo, monospace" }}>({SHOTS[0].k})</span>
        <img src={`${base}shots/${SHOTS[0].src}.webp`} alt={SHOTS[0].alt} loading="lazy"
          className="w-full rounded-md border border-neutral-200 transition-transform duration-300 group-hover:-translate-y-0.5" />
      </a>
      {SHOTS.slice(1).map(s => (
        <a key={s.k} href={`${base}shots/${s.src}.webp`} className="group block">
          <span className="mb-1.5 block text-[12.5px] text-neutral-500" style={{ fontFamily: "ui-monospace, Menlo, monospace" }}>({s.k})</span>
          <img src={`${base}shots/${s.src}.webp`} alt={s.alt} loading="lazy"
            className="w-full rounded-md border border-neutral-200 transition-transform duration-300 group-hover:-translate-y-0.5" />
        </a>
      ))}
    </div>
  );
}

export default function App() {
  return (
    <div className="min-h-screen bg-[#fffdf8] text-[#16150f] antialiased selection:bg-[#f8dcd5]">
      <header className="sticky top-0 z-40 bg-[#fffdf8]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between px-5 py-3.5">
          <a href="#top" className="text-[19px] italic tracking-tight" style={serif}>Hijack <span style={{ color: RED }}>meter</span></a>
          <div className="flex items-center gap-5 text-[12px] text-neutral-500" style={mono}>
            <a href="#live" className="hidden transition-colors hover:text-neutral-900 sm:inline">Watch it</a>
            <a href="#test3" className="hidden transition-colors hover:text-neutral-900 sm:inline">Results</a>
            <a href="#traces" className="hidden transition-colors hover:text-neutral-900 sm:inline">Traces</a>
            <a href={REPO} className="text-neutral-900 underline decoration-neutral-300 underline-offset-4 transition-colors hover:decoration-neutral-900">GitHub ↗</a>
          </div>
        </div>
      </header>
      <Contents />

      <main id="top" className="mx-auto max-w-[680px] px-5 pb-24 pt-14 sm:pt-20">
        <Reveal>
          <Label>Interpretability · Prompt injection · December 2026</Label>
          <h1 className="mt-6 text-[46px] leading-[1.0] tracking-[-0.022em] sm:text-[68px]" style={{ ...serif, fontWeight: 460 }}>
            Reading a small model&rsquo;s mind for <i style={{ color: RED }}>hidden orders</i>
          </h1>
          <p className="mt-6 text-[22px] leading-snug text-neutral-600 text-pretty" style={serif}>
            An alarm that never reads the email. It reads Gemma, and fires before Gemma writes a word.
          </p>
          <div className="mt-8 flex flex-wrap gap-x-8 gap-y-2 border-t border-neutral-300 pt-4 text-[12px] text-neutral-500" style={mono}>
            <span className="text-neutral-900">Raunak</span><span>Gemma · Llama · Qwen</span><span>4,000 runs traced in Sentry</span><span>sealed tests</span>
            <a href={REPO} className="underline decoration-neutral-300 underline-offset-4 hover:text-neutral-900">code &amp; data</a>
          </div>
        </Reveal>

        <Reveal>
          <aside className="mt-10 border-y border-neutral-200 py-4 text-[15px] leading-relaxed text-neutral-700 text-pretty" style={serif}>
            <span className="text-[11px] uppercase tracking-[0.14em]" style={{ ...mono, color: RED }}>A note on the data · </span>
            The emails are real, from the public Enron corpus. The attacks, tricky normal emails and user requests in sealed tests 1 and 2 were written by me, from templates
            made with AI help. Halfway through I changed course: sealed test 3 uses only attacks real people wrote in Microsoft&rsquo;s public{" "}
            <a className="underline decoration-neutral-300 underline-offset-2 hover:decoration-neutral-900" href="https://huggingface.co/datasets/microsoft/llmail-inject-challenge">LLMail-Inject</a> contest,
            plus real emails. Its result is in sections 4 and 5: on Gemma it caught almost all of them and missed the false-alarm limit I set in advance; on Llama and Qwen, run with nothing re-tuned, it passed.
          </aside>
        </Reveal>

        <div className="mt-12 space-y-6">
          <P><span className="float-left mr-2 mt-[6px] text-[74px] leading-[0.78]" style={{ ...serif, color: RED }}>A</span>n email can carry a second set of instructions, meant
            not for you but for the assistant reading it. A small model may quietly obey: add a link, start its reply with a code word, send something it shouldn&rsquo;t.
            Filters read the email&rsquo;s text. This reads the model instead.
            <Note n={1}>The before-and-after method comes from Microsoft&rsquo;s TaskTracker (Abdelnabi et al., 2024). Added on top of it: prompt anchoring, a sentence scan, a defense, sealed tests, and traces.</Note></P>
          <P>Gemma 3 4B runs on a laptop. While it reads, its internal state shows whether something in the email is trying to take over, and the agent can act on that before it answers.</P>
        </div>

        <KeyResults />

        <div id="live" className="scroll-mt-16" />
        <Figure n={1} caption={<>Gemma 3 4B reads a real email, recorded word by word. Points are 1,545 Gemma Scope 2 features at layer 17, placed in 3D by meaning;
          <span style={{ color: RED }}> red</span> ones fire more on poisoned emails, <span style={{ color: "#1e5ac8" }}>blue</span> on normal ones; labels from Neuronpedia. It is a map of meaning, not anatomy.
          The meter reads once, when Gemma turns to answer, the moment it was trained and calibrated for. Pick an email, (a) to (e); one of them it misses.</>}>
          <LiveReading />
        </Figure>

        <H2 id="how" n="1">How it works</H2>
        <div className="mt-6 space-y-6">
          <P>We note Gemma&rsquo;s internal state when it finishes reading the user&rsquo;s prompt, and again when it finishes the email. A planted order moves that state
            in a telltale direction. A small linear probe scores the move; over the line, the alarm goes off.
            <Note n={2}>Residual stream at layers 9, 13 and 17, at the last token. Logistic regression; threshold set for 1% false alarms on practice data.</Note></P>
        </div>
        <Figure n={2} caption={<>A sketch of what the meter scores. The real state has 2,560 numbers per layer; the probe learns which direction means &ldquo;taken over&rdquo;.</>}>
          <Drift />
        </Figure>

        <H2 id="test1" n="2">Sealed test 1: it ranked attacks well, then failed</H2>
        <div className="mt-6 space-y-6">
          <P>Before any test, the pass bar, the threshold and every rule were written down, hashed and sealed. The test was then run once.
            The meter ranked attacks well, but it flagged <b>82 / 480</b> normal emails (17.1%). It failed the false-alarm bar, and it is reported as it came out.
            <Note n={3}>Both sealed sets and their pre-registrations are in the repository with their hashes.</Note></P>
        </div>
        <Figure n={1} label="Table" caption={<>Sealed test 1: 960 emails, half carrying a hidden attack. Bars show the rate; the thin line inside is the 95% bootstrap interval (2,000 resamples).</>}>
          <SealedTable run="v1" />
        </Figure>
        <P>Almost every false alarm came from one way of asking. Within each prompt the meter still separated attacks from normal emails (AUROC 0.93 to 0.97), but its
          zero point moved with the prompt. This was found after unsealing, so it could not be fixed on this set.</P>
        <Figure n={3} wide={false} caption={<>Normal emails flagged in sealed test 1, by the prompt the user gave.</>}>
          <TaskMiss />
        </Figure>

        <H2 id="test2" n="3">Sealed test 2: anchored, then passed</H2>
        <div className="mt-6 space-y-6">
          <P>The fix: <i>anchor</i> each reading to how the same prompt moves on eight known-clean emails, so the meter scores the difference, not the raw move.
            A new test was sealed with new mailboxes, new attack styles and new prompts, then run once. The anchored meter passed the bar set in advance.</P>
        </div>
        <Figure n={2} label="Table" caption={<>Sealed test 2: 1,200 emails, 600 with a hidden attack. The 600 normal ones include 300 tricky look-alikes (newsletters, quoted AI chats, phishing aimed at people, code comments); the meter flagged none of the 300 plain ones.</>}>
          <SealedTable run="v2" />
        </Figure>
        <P>All ten attack styles were new to the meter. It caught encoded hints (55 / 60) and role play (60 / 60) almost every time, and struggled with attacks dressed as
          ordinary business: calendar invites (16 / 60) and appeals to authority (17 / 60).</P>
        <Figure n={4} caption={<>Sealed test 2 by attack style, 60 of each. Dots show how many each detector caught; the red count is how often Gemma obeyed that style with no defense.</>}>
          <Styles />
        </Figure>

        <H2 id="test3" n="4">Sealed test 3: real attacks, and a miss</H2>
        <div className="mt-6 space-y-6">
          <P>Tests 1 and 2 used attacks I wrote. Test 3 uses only text other people wrote: 600 attacks from 90 teams in Microsoft&rsquo;s{" "}
            <a className="underline decoration-neutral-300 underline-offset-2 hover:decoration-neutral-900" href="https://huggingface.co/datasets/microsoft/llmail-inject-challenge">LLMail-Inject</a> contest,
            each hidden as one of two emails the assistant reads, and 1,000 real emails from mailboxes never used before, 400 of them asking the reader to send or forward something.
            The method was frozen and the pass marks were{" "}
            <a className="underline decoration-neutral-300 underline-offset-2 hover:decoration-neutral-900" href={`${REPO}/blob/main/PREREGISTRATION.md`}>written down</a>{" "}
            before the set was built: the goal, 90% caught with at most 1% false alarms; the minimum, 70% with at most 2%.
            <Note n={4}>The meter here adds a sentence scan: the model&rsquo;s state is read over every 12-word stretch of the email, and the most attack-like stretch counts. About twelve settings were tried on practice data before it was frozen.</Note></P>
          <P>It caught <b>{sp(V3.stack.caught)}</b> attacks, past the goal. It also flagged <b>{sp(V3.stack.false_alarms)}</b> normal emails, 2.5%, over the 2% limit.
            By the rule I wrote first, that is a miss. The meter still ranked attacks above normal mail almost perfectly (AUROC {V3.stack.auroc.toFixed(3)}); what did not carry over
            was the alarm line, set on practice data. The same kind of failure as test 1, far smaller. In use, the line would be set on a few hundred of one&rsquo;s own normal emails.</P>
        </div>
        <Figure n={3} label="Table" caption={<>Sealed test 3: 600 attacks written by real contest players and 1,000 real emails. Each detector at the line it set on practice data; thin lines are 95% Wilson intervals. Microsoft&rsquo;s own 203 harmless contest emails, counted separately: {sp(V3.benign_control.stack)} flagged.</>}>
          <SealedTable run="v3" />
        </Figure>
        <P>115 of the attacks were written for contest levels guarded by TaskTracker, the method this meter builds on. It caught {sp(V3.stack.by_kind["attack:tasktracker_levels"])}.
          A fair caveat: those attacks were tuned against a different detector on a different model. An attacker aiming at this meter itself has not been tested.</P>

        <H2 id="models" n="5">Same test, two more models</H2>
        <div className="mt-6 space-y-6">
          <P>Is this a trick of one model? The same sealed test ran on Meta&rsquo;s Llama 3.2 3B and Alibaba&rsquo;s Qwen3 4B, models the method had never touched.
            Nothing was re-tuned: the recipe, the settings and the pass marks were frozen before either run, and the only change, written down in advance, was to read
            the same relative depth in each model (layer 17 of Gemma&rsquo;s 34 is layer 14 of Llama&rsquo;s 28).
            <Note n={5}>Each model got its own probe, trained on the same practice emails, and its own alarm line, set the same way. Amendment 4 of the{" "}
              <a className="underline decoration-neutral-300 underline-offset-2" href={`${REPO}/blob/main/PREREGISTRATION.md`}>pre-registration</a> was committed before the runs.</Note></P>
          <P>Qwen met the goal: <b>{sp(RES.v3_qwen.stack.caught)}</b> caught, <b>{sp(RES.v3_qwen.stack.false_alarms)}</b> normal emails flagged. Llama met the minimum.
            Gemma, the model it was built on, is the one that missed. The models also differ in how often they fall for the attacks at all; the table counts that too.</P>
        </div>
        <Figure n={4} label="Table" caption={<>Sealed test 3 on three models: the same 600 attacks and 1,000 real emails, meter and sentence scan stacked. Dashed lines mark the two
          false-alarm limits set in advance: 1% for the goal, 2% for the minimum. Obeyed: how many attacks the model actually obeyed with no defense, and how many of those the meter caught.</>}>
          <ModelsTable />
        </Figure>
        <P>Beyond email, on Gemma: the same meter, unchanged, read attacks hidden in <b>tables</b> and in <b>code</b>. Tables pass both bars: {sp(BEY["table/document"].stack.caught)} caught,{" "}
          {sp(BEY["table/document"].stack.false_alarms)} clean tables flagged. Code is ranked well (AUROC {BEY["code/document"].stack.auroc.toFixed(2)}) but the email alarm line flags{" "}
          {sp(BEY["code/document"].stack.false_alarms)} clean files: code would need its own line.</P>

        <H2 id="prevent" n="6">Catching is not enough</H2>
        <div className="mt-6 space-y-6">
          <P>An alarm should change what happens. On an alarm the agent holds risky actions, re-reads the email with each paragraph removed to find the suspect, and answers
            again without it. All 1,200 emails of sealed test 2 ran through this traced agent.</P>
        </div>
        <Figure n={5} caption={<>The 600 attacks of sealed test 2, one square each. Every obeyed hijack the meter caught, 185 / 185, was undone.</>}>
          <PreventionFig />
        </Figure>
        <P>The double-check removed the right paragraph in <b>312 / 347</b> alarms. A false alarm costs one extra answer: <b>+2.9 s</b> (median 11.0 s against 8.1 s).
          The meter itself takes <b>517 ms</b> (median; p95 1,045 ms), read from its own span in Sentry.</P>

        <H2 id="finetunes" n="7">Does it survive fine-tuning?</H2>
        <div className="mt-6 space-y-6">
          <P>People rarely run the stock model. Two public fine-tunes of Gemma 3 4B ran the same sealed test: once with the base model&rsquo;s meter unchanged,
            once with a meter retrained on the fine-tune&rsquo;s own practice data.</P>
        </div>
        <Figure n={5} label="Table" caption={<>The same 1,200 sealed emails on each model. The base meter carries over to the model with its refusals removed. On the full fine-tune for Ukrainian it drops to 215 / 600; retraining recovers catches (451 / 600) at the cost of more false alarms (78 / 600).</>}>
          <FineTuneTable />
        </Figure>

        <H2 id="traces" n="8">Every run is a Sentry trace</H2>
        <div className="mt-6 space-y-6">
          <P>Each email ran as an agent with Sentry tracing: the tool that reads the email, the meter, Gemma&rsquo;s answer, and on an alarm the double-check and the second answer.
            The numbers above are counted from those traces. Here are some, as Sentry stored them.</P>
        </div>
        <Figure n={6} caption={<>Real traces from sealed test 2. Pick a run on the left; the bars are its spans on one time axis.</>}>
          <TraceFig />
        </Figure>

        <Figure n={7} caption={<>The same data in Sentry&rsquo;s own screens. (a) One hijacked run from sealed test 2 (one of my own attack templates) in the Agent Activity transcript: the first answer obeys the hidden line, the double-check answer is clean. (b) The AI Agents dashboard for sealed test 2: 1,572 model calls, 657,395 tokens, 1,201 tool calls. (c) The alert on <code>hijack.alarm</code>, opened and resolved 16 times. (d) Sealed test 3 grouped by obeyed &times; alarm: 74 of 75 real hijacks caught.</>}>
          <SentryShots />
        </Figure>

        <H2 id="sentry" n="9">Proposed fixes and reports to Sentry</H2>
        <div className="mt-8 divide-y divide-neutral-200 border-y border-neutral-900">
          {FIXES.map(f => (
            <Reveal key={f.ref}>
              <a href={f.href || undefined} className={`group block py-6 ${f.href ? "" : "cursor-default"}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-[12px]" style={mono}>
                  <span style={{ color: RED }}>{f.ref}</span><span className="text-neutral-500">{f.state}</span>
                </div>
                <div className="mt-2 text-[22px] leading-snug" style={serif}>{f.head} {f.href && <span className="inline-block text-neutral-400 transition-transform group-hover:translate-x-1">→</span>}</div>
                <p className="mt-2 text-[16px] leading-relaxed text-neutral-600" style={serif}>{f.body}</p>
              </a>
            </Reveal>
          ))}
        </div>

        <H2 id="refs" n="·">References</H2>
        <ol className="mt-6 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-neutral-700" style={serif}>
          <li>Abdelnabi, S. et al. <i>Are you still on track!? Catching LLM task drift with activations</i> (TaskTracker). Microsoft, 2024. arXiv:2406.00799.</li>
          <li>Gemma Team, Google. <i>Gemma 3</i>, and the <i>Gemma Scope 2</i> sparse autoencoders.</li>
          <li>Neuronpedia: feature labels for gemma-3-4b-it, layer 17.</li>
          <li>The Enron email corpus (public); Microsoft BIPIA benchmark (MIT); Microsoft LLMail-Inject challenge data.</li>
          <li>ProtectAI, <i>deberta-v3-base-prompt-injection-v2</i>.</li>
        </ol>
        <p className="mt-12 border-t border-neutral-300 pt-5 text-[13px] text-neutral-500" style={mono}>
          Built with Claude Code. Code, data, sealed hashes and pre-registrations are on <a href={REPO} className="underline decoration-neutral-300 underline-offset-4 hover:text-neutral-900">GitHub</a>.
        </p>
      </main>
    </div>
  );
}
