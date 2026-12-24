import { Reveal } from "../ui";

// one typeface for the whole site, the demo's; `serif` keeps its old name because every figure uses it
export const serif = { fontFamily: "'Geist Variable', Geist, ui-sans-serif, system-ui, sans-serif" };
export const mono = { fontFamily: "'Geist Mono Variable', 'Geist Mono', ui-monospace, monospace" };
export const RED = "#d8271a";
export const GREEN = "#0b7a41";
export const BLUE = "#1e5ac8"; // results page only
export const INK = "#111111";
export const REPO = "https://github.com/raunak42/hijack-meter";

/** A margin note: in the right margin on wide screens, inline under its paragraph on small ones. */
export function Note({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <span role="note" className="mt-3 block border-l border-neutral-300 pl-3 text-[13px] leading-snug text-neutral-500 xl:absolute xl:right-[-18rem] xl:top-1.5 xl:mt-0 xl:w-60 xl:border-0 xl:pl-0" style={mono}>
      <sup className="mr-0.5" style={{ color: RED }}>{n}</sup>{children}
    </span>
  );
}

export function P({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`relative text-[17px] leading-[1.7] text-pretty ${className}`} style={serif}>{children}</p>;
}

export function Ref({ n }: { n: number }) {
  return <sup className="ml-px text-[12px]" style={{ ...mono, color: RED }}>{n}</sup>;
}

export function H2({ id, n, children }: { id: string; n: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="group scroll-mt-20 pt-20 text-[32px] leading-[1.15] tracking-[-0.03em] sm:text-[38px]" style={{ ...serif, fontWeight: 650 }}>
      <a href={`#${id}`} className="mr-3 align-[0.35em] text-[13px] tracking-normal text-neutral-400 transition-colors group-hover:text-[#c8321f]" style={mono}>{n}</a>
      {children}
    </h2>
  );
}

/** A figure that breaks out of the text column on wide screens. */
export function Figure({ n, caption, children, wide = true, label = "Figure" }: { n: number; caption: React.ReactNode; children: React.ReactNode; wide?: boolean; label?: string }) {
  return (
    <Reveal>
      <figure className={`my-12 ${wide ? "lg:-mx-24 xl:-mx-44" : ""}`}>
        {children}
        <figcaption className={`mt-4 text-[14.5px] leading-snug text-neutral-600 text-pretty ${wide ? "lg:mx-24 xl:mx-44" : ""}`} style={serif}>
          <b className="font-semibold text-neutral-900">{label} {n}.</b> {caption}
        </figcaption>
      </figure>
    </Reveal>
  );
}

/** Choices inside a figure, written like the (a), (b), (c) of a printed figure. */
export function Choices<T extends string | number>({ items, value, onPick }: { items: { key: T; label: string }[]; value: T; onPick: (k: T) => void }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px]" style={mono}>
      {items.map((it, i) => (
        <button key={String(it.key)} onClick={() => onPick(it.key)}
          className={`relative transition-colors ${it.key === value ? "text-neutral-900" : "text-neutral-400 hover:text-neutral-800"}`}>
          ({String.fromCharCode(97 + i)}) {it.label}
          <span className="absolute -bottom-0.5 left-0 h-px bg-neutral-900 transition-all duration-300" style={{ width: it.key === value ? "100%" : "0%" }} />
        </button>
      ))}
    </div>
  );
}

export const Label = ({ children, className = "" }: { children: React.ReactNode; className?: string }) =>
  <div className={`text-[11px] uppercase tracking-[0.14em] text-neutral-500 ${className}`} style={mono}>{children}</div>;
