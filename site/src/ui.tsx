import { useEffect, useRef, useState, type ReactNode } from "react";

/** Fades and lifts its children in the first time they scroll into view. */
export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add("in"); io.disconnect(); } }, { rootMargin: "0px 0px -8% 0px" });
    io.observe(el); return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

/** True once the element has been on screen. */
export function useSeen<T extends Element>() {
  const ref = useRef<T>(null); const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** 0 -> 1 with an ease-out, starting when `go` turns true (drives bars, in step with the counters). */
export function useProgress(go: boolean, ms = 1300, delay = 0) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!go) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setT(1); return; }
    let raf = 0; const t0 = performance.now() + delay;
    const tick = (now: number) => { const k = Math.max(0, Math.min(1, (now - t0) / ms)); setT(1 - Math.pow(1 - k, 4)); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [go, ms, delay]);
  return t;
}

/** Counts every number inside a string up from zero when it scrolls into view ("347 / 600" -> both parts count). */
export function CountUp({ value, ms = 1100 }: { value: string; ms?: number }) {
  const [ref, seen] = useSeen<HTMLSpanElement>();
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!seen) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setT(1); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (now: number) => { const k = Math.min(1, (now - t0) / ms); setT(1 - Math.pow(1 - k, 4)); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [seen, ms]);
  const parts = value.split(/(\d[\d,]*\.?\d*)/);
  return (
    <span ref={ref} className="tabular-nums">
      {parts.map((p, i) => {
        if (!/^\d/.test(p)) return <span key={i}>{p}</span>;
        const n = Number(p.replace(/,/g, "")); const dec = (p.split(".")[1] ?? "").length;
        const v = n * t; const s = dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-US");
        return <span key={i}>{p.includes(",") || n < 1000 ? s : s.replace(/,/g, "")}</span>;
      })}
    </span>
  );
}

export function Kicker({ children, tone = "signal" }: { children: ReactNode; tone?: "signal" | "hijack" | "calm" }) {
  const c = tone === "hijack" ? "text-hijack-deep bg-hijack/10" : tone === "calm" ? "text-calm-deep bg-calm/10" : "text-signal bg-signal/10";
  return <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] ${c}`}>{children}</span>;
}

export function Section({ id, kicker, tone, title, lede, children, wide }: {
  id?: string; kicker: string; tone?: "signal" | "hijack" | "calm"; title: ReactNode; lede?: ReactNode; children: ReactNode; wide?: boolean;
}) {
  return (
    <section id={id} className={`mx-auto ${wide ? "max-w-[88rem]" : "max-w-6xl"} scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28`}>
      <Reveal>
        <Kicker tone={tone}>{kicker}</Kicker>
        <h2 className="mt-5 max-w-4xl text-[2.1rem] font-semibold leading-[1.04] tracking-[-0.035em] text-balance sm:text-6xl">{title}</h2>
        {lede && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted text-pretty">{lede}</p>}
      </Reveal>
      <div className="mt-10 sm:mt-14">{children}</div>
    </section>
  );
}

/** A big white surface with a soft, layered shadow. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-[28px] bg-white ring-1 ring-black/[0.06] shadow-[0_1px_0_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(17,17,40,0.14),0_40px_80px_-40px_rgba(17,17,40,0.18)] ${className}`}>
      {children}
    </div>
  );
}

export function Stat({ value, label, tone = "ink", sub }: { value: string; label: ReactNode; tone?: "ink" | "hijack" | "calm" | "signal"; sub?: ReactNode }) {
  const c = { ink: "text-ink", hijack: "text-hijack", calm: "text-calm-deep", signal: "text-signal" }[tone];
  return (
    <Card className="group p-6 transition duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-1.5 hover:shadow-[0_30px_60px_-24px_rgba(17,17,40,0.3)] sm:p-7">
      <div className={`text-[2.6rem] font-semibold leading-none tracking-[-0.04em] sm:text-[3.2rem] ${c}`}><CountUp value={value} /></div>
      <div className="mt-3 text-[15px] leading-snug text-ink/80 text-pretty">{label}</div>
      {sub && <div className="mt-2 font-mono text-[11px] text-muted">{sub}</div>}
    </Card>
  );
}
