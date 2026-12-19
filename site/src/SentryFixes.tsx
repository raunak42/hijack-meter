import { Card, Reveal } from "./ui";

const FIXES = [
  {
    tag: "Pull request", repo: "getsentry/sentry-python", num: "#8584", href: "https://github.com/getsentry/sentry-python/pull/8584",
    title: "The SDK told coding agents my logs were off. They weren't.",
    body: "Sentry's Python SDK gives AI coding agents a hint about the app's setup. It said the app sent none of its logs to Sentry, even though it did, through sentry_sdk.logger. An agent reading that goes looking for a fix to a problem that doesn't exist. The fix counts those logs too.",
    status: "Open · awaiting review", tone: "signal",
  },
  {
    tag: "Issue", repo: "getsentry/sentry", num: "#135638", href: "https://github.com/getsentry/sentry/issues/135638",
    title: "The trace API makes up zeros for attributes a span never had",
    body: "Ask Sentry's trace endpoint for an attribute a span never set, and it answers 0, false or empty text. A client can't tell \"used zero tokens\" from \"never recorded\". Sentry's own screens hide zeros, which hides real zeros too. Found while exporting these traces.",
    status: "Triaged · tracked as ENG-9365", tone: "signal",
  },
  {
    tag: "Security report", repo: "sent privately", num: "", href: "",
    title: "A data-scrubbing gap, reported to Sentry's security team",
    body: "Found while probing what Sentry keeps from AI spans. Tested only in my own organisation with fake data, and reported privately. Details stay private until it is fixed.",
    status: "Reported · details after a fix", tone: "hijack",
  },
];

export function SentryFixes() {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {FIXES.map((f, i) => {
        const inner = (
          <Card className={`group flex h-full flex-col p-6 transition duration-500 sm:p-7 ${f.href ? "hover:-translate-y-1.5 hover:shadow-[0_30px_60px_-24px_rgba(17,17,40,0.3)]" : ""}`}>
            <div className="flex items-center justify-between gap-3">
              <span className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] ${f.tone === "hijack" ? "bg-hijack/10 text-hijack-deep" : "bg-signal/10 text-signal"}`}>{f.tag}</span>
              {f.href && <span className="text-muted transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink">↗</span>}
            </div>
            <div className="mt-5 font-mono text-[12px] text-muted">{f.repo} {f.num}</div>
            <div className="mt-1 text-xl font-semibold leading-snug tracking-tight text-balance">{f.title}</div>
            <p className="mt-3 flex-1 text-[15px] leading-relaxed text-muted text-pretty">{f.body}</p>
            <div className="mt-6 flex items-center gap-2 border-t border-line pt-4 font-mono text-[11px] text-ink/70">
              <span className={`h-2 w-2 rounded-full ${f.tone === "hijack" ? "bg-hijack" : "bg-amber-400"}`} />{f.status}
            </div>
          </Card>
        );
        return <Reveal key={f.title} delay={i * 90}>{f.href ? <a href={f.href} className="block h-full">{inner}</a> : inner}</Reveal>;
      })}
    </div>
  );
}
