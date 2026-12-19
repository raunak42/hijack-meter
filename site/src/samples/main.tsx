import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import S1Paper from "./S1Paper";
import S2Instrument from "./S2Instrument";
import S3Poster from "./S3Poster";
import S4Case from "./S4Case";
import S5Scan from "./S5Scan";

const ALL = [
  ["Paper", S1Paper], ["Instrument", S2Instrument], ["Poster", S3Poster], ["Case file", S4Case], ["Scan", S5Scan],
] as const;

function Gallery() {
  const read = () => Math.min(4, Math.max(0, (parseInt(location.hash.slice(1)) || 1) - 1));
  const [i, setI] = useState(read);
  useEffect(() => {
    const h = () => setI(read()); addEventListener("hashchange", h);
    const k = (e: KeyboardEvent) => { const n = parseInt(e.key); if (n >= 1 && n <= 5 && !(e.target instanceof HTMLInputElement)) location.hash = String(n); };
    addEventListener("keydown", k);
    return () => { removeEventListener("hashchange", h); removeEventListener("keydown", k); };
  }, []);
  useEffect(() => { scrollTo(0, 0); }, [i]);
  const Page = ALL[i][1];
  return (
    <>
      <Page key={i} />
      <nav data-switcher className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 gap-1 rounded-full bg-neutral-950/90 p-1 text-[12px] text-white shadow-2xl backdrop-blur">
        {ALL.map(([name], j) => (
          <a key={name} href={`#${j + 1}`} className={`rounded-full px-3 py-1.5 transition-colors ${j === i ? "bg-white text-black" : "text-white/70 hover:text-white"}`}>
            <span className="sm:hidden">{j + 1}</span><span className="hidden sm:inline">{j + 1} · {name}</span>
          </a>
        ))}
      </nav>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><Gallery /></StrictMode>);
