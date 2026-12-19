import { useEffect, useState } from "react";
import { HeroBrain, Watch } from "./Watch";
import { SealedResult, StyleGrid, FineTunes, TaskMiss } from "./Results";
import { Traces } from "./Traces";
import { Prevention } from "./Prevention";
import { HowItWorks } from "./How";
import { SentryFixes } from "./SentryFixes";
import { Card, CountUp, Kicker, Reveal, Section, Stat } from "./ui";
import results from "./data/results.json";

const REPO = "https://github.com/raunak42/hijack-meter";
const NAV = [["#watch", "Watch it read"], ["#how", "How"], ["#results", "Results"], ["#prevention", "Prevention"], ["#traces", "Traces"], ["#sentry", "Sentry fixes"]];

function Nav() {
  const [solid, setSolid] = useState(false);
  useEffect(() => { const f = () => setSolid(window.scrollY > 24); f(); window.addEventListener("scroll", f, { passive: true }); return () => window.removeEventListener("scroll", f); }, []);
  return (
    <nav className={`sticky top-0 z-50 transition duration-500 ${solid ? "bg-paper/80 shadow-[0_1px_0_rgba(0,0,0,0.06)] backdrop-blur-xl" : ""}`}>
      <div className="mx-auto flex h-16 max-w-[88rem] items-center gap-6 px-4 sm:px-6">
        <a href="#top" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-7 w-7" />hijack meter
        </a>
        <div className="hidden items-center gap-1 lg:flex">
          {NAV.map(([h, l]) => <a key={h} href={h} className="rounded-full px-3 py-1.5 text-[14px] text-muted transition hover:bg-black/[0.05] hover:text-ink">{l}</a>)}
        </div>
        <a href={REPO} className="ml-auto rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white transition hover:bg-ink/85 active:scale-95">GitHub ↗</a>
      </div>
    </nav>
  );
}

function Hero() {
  return (
    <header id="top" className="mx-auto max-w-[88rem] px-4 pb-10 pt-8 sm:px-6 sm:pt-14">
      <div className="grid items-center gap-10 lg:grid-cols-[1.08fr_1fr] lg:gap-14">
        <div>
          <div className="rise"><Kicker tone="hijack"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-hijack pulse-ring" />Sentry agent tracing challenge<span className="hidden sm:inline"> · sealed tests, open data</span></Kicker></div>
          <h1 className="rise mt-6 text-[3.1rem] font-semibold leading-[0.95] tracking-[-0.05em] text-balance sm:text-[5.4rem] lg:text-[6.2rem]" style={{ animationDelay: "80ms" }}>
            A hijack meter <span className="font-serif text-[1.08em] font-normal italic tracking-[-0.02em] text-signal">inside</span> a small AI&rsquo;s brain
          </h1>
          <p className="rise mt-7 max-w-xl text-lg leading-relaxed text-muted text-pretty sm:text-xl" style={{ animationDelay: "160ms" }}>
            Hidden orders in an email can take over an AI assistant. This doesn&rsquo;t read the email: it reads the model&rsquo;s own state as it reads,
            and raises the alarm <span className="font-medium text-ink">before it writes a single word</span>. Every run is a real Sentry trace.
          </p>
          <div className="rise mt-9 flex flex-wrap gap-3" style={{ animationDelay: "240ms" }}>
            <a href="#watch" className="group inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 font-medium text-white shadow-[0_12px_30px_-10px_rgba(11,11,16,0.6)] transition hover:-translate-y-0.5 active:scale-95">
              Watch it read <span className="transition group-hover:translate-x-1">→</span>
            </a>
            <a href={REPO} className="inline-flex items-center rounded-full bg-white px-6 py-3.5 font-medium ring-1 ring-black/10 transition hover:-translate-y-0.5 hover:ring-black/25 active:scale-95">Code and data</a>
          </div>
        </div>
        <div className="rise" style={{ animationDelay: "200ms" }}><HeroBrain /></div>
      </div>

      <div className="mt-14 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:mt-20 lg:grid-cols-4">
        <Reveal delay={0}><Stat value="347 / 600" tone="signal" label="hidden attacks caught on a sealed test the meter never saw" sub="57.8% · AUROC 0.901" /></Reveal>
        <Reveal delay={80}><Stat value="0 / 300" tone="calm" label="plain emails flagged; 24 / 600 of all normal emails, tricky ones included" sub="4.0% false alarms" /></Reveal>
        <Reveal delay={160}><Stat value="278 → 93" tone="hijack" label="attacks Gemma obeyed, without and with the defense" sub="of 600 · all 1,200 runs traced" /></Reveal>
        <Reveal delay={240}><Stat value="3×" label="as many attacks caught as a ready-made injection guard" sub="guard: 117 / 600" /></Reveal>
      </div>

      <Reveal>
        <div className="mt-5 flex gap-4 rounded-[24px] bg-[#fdf6e3] p-5 ring-1 ring-amber-900/10 sm:p-6">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-200/70 font-serif text-lg italic text-amber-900">i</div>
          <p className="text-[15px] leading-relaxed text-amber-950/85 text-pretty">
            <b className="font-semibold text-amber-950">About the test data.</b> The emails are real (the public Enron corpus). The attacks, tricky normal emails and user requests in
            sealed tests 1 and 2 were written by me, from templates made with AI help. Halfway through I changed course: sealed test 3 uses only
            attacks real people wrote in Microsoft&rsquo;s public{" "}
            <a className="font-semibold underline decoration-amber-900/30 underline-offset-2 hover:decoration-amber-900" href="https://huggingface.co/datasets/microsoft/llmail-inject-challenge">LLMail-Inject</a> contest,
            which the meter never trains on, plus real emails. Its results go here, whatever they show.
          </p>
        </div>
      </Reveal>
    </header>
  );
}

function Banner({ items }: { items: string[] }) {
  const row = items.map(s => <span key={s}>✦ {s}</span>);
  return (
    <div className="overflow-hidden border-y border-line bg-white/60 py-4" aria-hidden>
      <div className="flex w-max animate-[marquee_48s_linear_infinite] gap-12 whitespace-nowrap pr-12 font-mono text-[12px] uppercase tracking-[0.16em] text-muted motion-reduce:animate-none">
        <div className="flex gap-12">{row}</div><div className="flex gap-12">{row}</div>
      </div>
    </div>
  );
}

export default function App() {
  const v2 = (results as Record<string, unknown>).v2 !== undefined;
  return (
    <div className="min-h-screen overflow-x-clip">
      <Nav />
      <Hero />
      <Banner items={["Gemma 3 4B IT", "layers 9 · 13 · 17", "sealed before testing", "1,200 traced runs", "Enron email corpus", "Gemma Scope 2 features", "after Microsoft TaskTracker", "open data"]} />

      <Section id="watch" wide kicker="Watch it read" title={<>Same task, different emails. <span className="text-muted">One has a hidden order in it.</span></>}
        lede="Pick an email. Gemma reads it word by word while the concepts it uses light up. When it turns to answer, the meter reads once.">
        <Reveal><Watch /></Reveal>
      </Section>

      <Section id="how" kicker="How it works" title="Three steps, all inside one small open model">
        <HowItWorks />
      </Section>

      <div id="results" className="scroll-mt-16" />
      <Section kicker="Sealed test 1 · the miss" tone="hijack" title="It ranked attacks well, then flagged 17% of normal emails"
        lede="Registered first, sealed, run once. It failed the false-alarm bar. Here it is as it came out.">
        <Reveal><SealedResult which="v1" /></Reveal>
        <Reveal><TaskMiss /></Reveal>
      </Section>

      <Section kicker="Sealed test 2 · the fix" tone="calm" title="Fixed, then tested on new mailboxes, attacks and tasks. It passed the bar set in advance.">
        <Reveal><SealedResult which="v2" /></Reveal>
        {v2 && (
          <div className="mt-14">
            <Reveal><h3 className="text-2xl font-semibold tracking-tight sm:text-3xl">Caught per attack style <span className="text-muted">(styles the meter never trained on)</span></h3></Reveal>
            <div className="mt-6"><StyleGrid which="v2" /></div>
          </div>
        )}
      </Section>

      <Section id="prevention" kicker="Prevention" tone="calm" title={<>Every hijack it caught was undone. Obeyed hijacks fell from <CountUp value="278" /> to <CountUp value="93" />.</>}>
        <Prevention />
      </Section>

      <Section kicker="Real fine-tunes" title="Downloaded fine-tunes, same sealed test. Does the meter still work?">
        <FineTunes />
      </Section>

      <Section id="traces" kicker="Real traces" title="Every run is a Sentry trace. Click into one.">
        <Reveal><Traces /></Reveal>
      </Section>

      <Section id="sentry" kicker="Fixing Sentry" tone="hijack" title="Along the way, I found and fixed things in Sentry itself">
        <SentryFixes />
      </Section>

      <footer className="border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:grid-cols-[1fr_auto] sm:px-6">
          <div>
            <div className="flex items-center gap-2.5 text-lg font-semibold"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-7 w-7" />hijack meter</div>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
              Built with Claude Code. Data: Enron emails (public), Microsoft BIPIA (MIT). Model: Gemma 3 4B IT.
              Features: Gemma Scope 2, labels from Neuronpedia. Method after Microsoft&rsquo;s TaskTracker.
            </p>
          </div>
          <Card className="self-start p-5"><a href={REPO} className="font-medium text-signal">Everything is on GitHub →</a><div className="mt-1 text-xs text-muted">code, data, sealed hashes, pre-registration</div></Card>
        </div>
      </footer>
    </div>
  );
}
