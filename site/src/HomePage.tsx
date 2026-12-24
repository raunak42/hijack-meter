import { Explain } from "./paper/Explain";
import { REPO } from "./paper/kit";
import TEST6 from "./data/test6.json"; // scripts/test6_data.py
import { Bugs, Search, Trace } from "./Story";
import { useProgress, useSeen } from "./ui";

const POST = ""; // the DEV post's URL, once it is published; the button appears when this is set

/* Round 5: 600 attack emails per model. Counts are emails sent because the model obeyed the attack. */
const MODELS = [
  { name: "Gemma 3 4B", alone: 65, meter: 1, note: "1 of the 65 still got out." },
  { name: "Qwen3 4B", alone: 46, meter: 0, note: "None got out." },
  { name: "Llama 3.2 3B", alone: 430, meter: 62, note: "62 still got out, over my limit of 10%. I wouldn’t let this model send email." },
];

/** One model: two numbers with a bar each, then a line about them. */
function Card({ name, rows, max, of, note }: { name: string; rows: [string, number, string][]; max: number; of?: number; note: string }) {
  const [ref, seen] = useSeen<HTMLDivElement>(); const t = useProgress(seen, 1100);
  const row = ([label, n, color]: [string, number, string]) => (
    <div key={label}>
      <div className="flex items-baseline justify-between gap-3"><span className="text-[15px] text-neutral-600">{label}</span>
        <b className="text-[34px] font-bold leading-none tracking-[-0.04em] tabular-nums" style={{ color }}>{Math.round(n * t)}{of && <span className="ml-1.5 text-[15px] font-medium tracking-normal text-neutral-600">of {of}</span>}</b></div>
      <span className="mt-2 block h-3 overflow-hidden rounded-full bg-neutral-100"><span className="block h-full rounded-full" style={{ width: `${(n / max) * 100 * t}%`, minWidth: n ? 6 : 0, background: color }} /></span>
    </div>
  );
  return (
    <div ref={ref} className="flex flex-col gap-5 rounded-2xl border border-[#d2d2d2] bg-white p-5 shadow-[0_1px_2px_#0000000d,0_12px_28px_-16px_#00000033] sm:p-6">
      <h3 className="text-[20px] font-semibold tracking-[-0.02em]">{name}</h3>
      {rows.map(row)}
      <p className="border-t border-neutral-200 pt-4 text-[15px] leading-normal text-neutral-600 text-pretty">{note}</p>
    </div>
  );
}

const H = ({ children }: { children: React.ReactNode }) => <h2 className="text-[32px] font-bold leading-[1.15] tracking-[-0.032em] sm:text-[40px]">{children}</h2>;
const Go = ({ href, children, main = false }: { href: string; children: React.ReactNode; main?: boolean }) =>
  <a href={href} className={`inline-flex h-12 items-center justify-center rounded-xl px-5 text-[16px] font-semibold transition-colors ${main ? "bg-[#ffd21f] text-[#111] hover:bg-[#f5c400]" : "border border-neutral-300 bg-white hover:border-neutral-900"}`}>{children}</a>;

/** A section: heading, one paragraph, then the thing itself. */
function Part({ id, title, children, lead }: { id: string; title: string; lead: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-[1200px] scroll-mt-6 px-4 pt-20 sm:px-8 sm:pt-28">
      <H>{title}</H>
      <p className="mt-3 max-w-[700px] text-[18px] leading-relaxed text-neutral-600 text-pretty">{lead}</p>
      <div className="mt-8">{children}</div>
    </section>
  );
}

const list = (a: (string | number)[]) => a.length < 3 ? a.join(" and ") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`;
const LIMITS = [
  ["It misses some attacks.", `In the last round of testing it missed ${list(TEST6.map(m => m.attacks - m.after))} of the ${TEST6[0].attacks} on ${list(TEST6.map(m => m.name.split(/[ \d]/)[0]))}.`],
  ["It looks for orders to the agent.", "If an email asks you to send something and the model does it unasked, no alarm goes off."],
  ["You need to run the model yourself.", "You can’t read the inside of GPT or Claude through an API."],
  ["It hasn’t been tested against people who know about it.", "The attacks in my tests were written before the meter existed. Someone who knows how it works will try to get around it."],
];

export function Home() {
  return (
    <div className="border-t border-neutral-200">
      <section id="how" className="mx-auto max-w-[1200px] scroll-mt-2 px-4 pt-16 sm:px-8 sm:pt-24">
        <H>How it works</H>
        <p className="mt-3 max-w-[700px] text-[18px] leading-relaxed text-neutral-600 text-pretty">Scroll to follow one email through the model. It&rsquo;s a real attack from my tests, shortened.</p>
        <div className="mt-6"><Explain /></div>
      </section>
      <Part id="runs" title="A hijack, as Sentry recorded it" lead="These are three real runs from my tests, read back from Sentry. Click a step to see what was stored on it."><Trace /></Part>
      <Part id="search" title="One search found 60 runs like it" lead="In the first run above, the alarm went off and the attacker got the email anyway. So I searched Sentry for every run where that had happened.">
        <Search />
        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] md:gap-5">
          <div className="rounded-2xl bg-[#111] p-6 text-white sm:p-7"><h3 className="text-[15px] font-medium text-neutral-300">What I changed</h3><p className="mt-2 text-[24px] font-bold leading-[1.2] tracking-[-0.03em] text-balance sm:text-[28px]">After an alarm, the agent doesn’t send anything.</p></div>
          <div className="rounded-2xl bg-[#dcf5e6] p-6 sm:p-7"><h3 className="text-[15px] font-medium text-neutral-700">The same search on the next 600 attacks</h3><p className="mt-2 text-[24px] font-bold leading-[1.2] tracking-[-0.03em] text-[#0b7a41] sm:text-[28px]">0 runs, on all three models</p></div>
        </div>
        <p className="mt-4 text-[15px] text-neutral-600">See the <a className="font-medium text-[#111] underline underline-offset-4" href="shots/post/sentry-5-search.webp">search</a> and the <a className="font-medium text-[#111] underline underline-offset-4" href="shots/post/sentry-3-llama-trace.webp">first run</a> in Sentry itself.</p>
      </Part>
      <Part id="numbers" title="What the meter stopped" lead="With the new rule, I gave each model 600 other attack emails that people wrote for a Microsoft hacking contest. These are the emails it sent because an attack told it to.">
        <div className="grid gap-4 md:grid-cols-3 md:gap-5">{MODELS.map(m => <Card key={m.name} name={m.name} max={430} note={m.note} rows={[["Without the meter", m.alone, "#d8271a"], ["With the meter", m.meter, "#0b7a41"]]} />)}</div>
      </Part>
      <Part id="polite" title="Then a polite email got past it" lead="It’s the first email in the demo above. Llama did what it asked, and the meter’s score was 0.06. The meter had learned from 1,312 attacks, and not one of them contained the word “email”. So I trained it on polite, sneaky attacks too, and tested it on 485 attacks it had never seen.">
        <div className="grid gap-4 md:grid-cols-3 md:gap-5">{TEST6.map(m => <Card key={m.name} name={m.name} max={m.attacks} of={m.attacks} rows={[["Caught before", m.before, "#8a5a00"], ["Caught after", m.after, "#0b7a41"]]} note={`False alarms on ${m.ordinary} ordinary emails: ${m.falseBefore} before, ${m.falseAfter} after.`} />)}</div>
      </Part>
      <Part id="fixes" title="Bugs I found in Sentry" lead="While building this I also looked for bugs in Sentry itself. I sent fixes for four and reported two more."><Bugs /></Part>
      <Part id="limits" title="Limits" lead="What it can’t do yet.">
        <ul className="grid gap-x-10 gap-y-7 sm:grid-cols-2">{LIMITS.map(([a, b]) => <li key={a}><h3 className="text-[19px] font-semibold tracking-[-0.02em]">{a}</h3><p className="mt-1.5 text-[16px] leading-relaxed text-neutral-600 text-pretty">{b}</p></li>)}</ul>
      </Part>
      <footer className="mx-auto mt-20 max-w-[1200px] border-t border-neutral-200 px-4 pb-20 pt-10 sm:mt-28 sm:px-8">
        <div className="flex flex-wrap gap-3"><Go href="#demo" main>Try it yourself</Go>{POST && <Go href={POST}>Read the post</Go>}<Go href="results.html">All six rounds and 22 runs</Go><Go href={REPO}>Code on GitHub</Go></div>
      </footer>
    </div>
  );
}
