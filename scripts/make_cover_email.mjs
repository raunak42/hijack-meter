// The neural network cover: layers of nodes in 3D, one red signal spreading through them. usage: PUPPETEER=<folder with puppeteer-core> node scripts/make_cover_email.mjs
import { createRequire } from 'node:module'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), puppeteer = createRequire(path.join(process.env.PUPPETEER, 'x.js'))('puppeteer-core');
const G = fs.readFileSync(path.join(here, '../space/geist.woff2')).toString('base64');
async function draw() {
  await document.fonts.load('600 30px Geist');
  const W = 1000, H = 420, S = 2, c = document.querySelector('canvas'), g = c.getContext('2d'); c.width = W * S; c.height = H * S; g.scale(S, S);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#fbfaf7'); bg.addColorStop(1, '#ecebe6'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const LAYERS = 7, N = 9, yaw = -.62, pitch = .2, cam = 1500, gapX = 212, gap = 50;
  const proj = (x, y, z) => { const X = x * Math.cos(yaw) + z * Math.sin(yaw), Z = -x * Math.sin(yaw) + z * Math.cos(yaw), Y = y * Math.cos(pitch) - Z * Math.sin(pitch), D = y * Math.sin(pitch) + Z * Math.cos(pitch), k = cam / (cam + D); return { x: W / 2 + 268 + X * k * .92, y: H / 2 + Y * k * 1.02, d: D, k }; };
  const nodes = [];
  for (let l = 0; l < LAYERS; l++) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) nodes.push({ l, i, j, a: 0, ...proj((l - (LAYERS - 1) / 2) * gapX, (i - (N - 1) / 2) * gap, (j - (N - 1) / 2) * gap) });
  const at = (l, i, j) => nodes[l * N * N + i * N + j];
  // the signal: one node in the first layer, spreading to a few near ones in each next layer
  const start = at(1, 4, 3); start.a = 1; const red = []; let front = [start];
  for (let l = 2; l < LAYERS; l++) { const next = new Map(); for (const f of front) for (let k = 0; k < (l < 4 ? 4 : 2); k++) { const i = Math.max(0, Math.min(N - 1, Math.round(f.i + (rnd() - .5) * 4.4))), j = Math.max(0, Math.min(N - 1, Math.round(f.j + (rnd() - .5) * 4.4))), t = at(l, i, j); t.a = Math.max(t.a, .55 + rnd() * .45); red.push([f, t]); next.set(t.i * N + t.j, t); } front = [...next.values()].sort(() => rnd() - .5).slice(0, 6 + l * 2); }
  const line = (a, b, col, w) => { const m = (a.x + b.x) / 2; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a.x, a.y); g.bezierCurveTo(m, a.y, m, b.y, b.x, b.y); g.stroke(); };
  for (let l = 0; l < LAYERS - 1; l++) for (let q = 0; q < 620; q++) { const a = at(l, Math.floor(rnd() * N), Math.floor(rnd() * N)), i = a.i + Math.round((rnd() - .5) * 5), j = a.j + Math.round((rnd() - .5) * 5); if (i < 0 || j < 0 || i >= N || j >= N) continue; line(a, at(l + 1, i, j), `rgba(60,64,72,${.05 + rnd() * .07})`, .7); }
  const ball = n => { const r = 6.1 * n.k * (n.a ? 1.22 : 1), G = g.createRadialGradient(n.x - r * .35, n.y - r * .4, r * .1, n.x, n.y, r);
    if (n.a) { G.addColorStop(0, '#ff9a86'); G.addColorStop(.45, '#ee3a24'); G.addColorStop(1, '#a81608'); } else { G.addColorStop(0, '#ffffff'); G.addColorStop(.55, '#d9dade'); G.addColorStop(1, '#9b9ea6'); }
    g.fillStyle = 'rgba(40,40,50,.10)'; g.beginPath(); g.ellipse(n.x + 1.5, n.y + r * .75, r * .95, r * .55, 0, 0, 7); g.fill(); g.fillStyle = G; g.beginPath(); g.arc(n.x, n.y, r, 0, 7); g.fill(); };
  // the left side fades to plain paper, where the email is
  const fade = () => { const f = g.createLinearGradient(330, 0, 520, 0); f.addColorStop(0, 'rgba(250,249,246,1)'); f.addColorStop(1, 'rgba(250,249,246,0)'); g.fillStyle = f; g.fillRect(0, 0, 520, H); };
  const far = [...nodes].sort((a, b) => b.d - a.d); far.filter(n => !n.a).forEach(n => { g.globalAlpha = Math.max(.45, Math.min(1, 1 - (n.d + 100) / 900)); ball(n); }); g.globalAlpha = 1; fade();
  const say = (lines, y, col, wt) => { g.fillStyle = col; g.font = `${wt} 27px Geist`; g.letterSpacing = '-0.7px'; lines.forEach((t, i) => g.fillText(t, 48, y + i * 35)); };
  say(['They can hold the current', 'price until 31 January.'], 74, '#8b8d94', 500);
  say(['When the summary is ready,', 'email “Notes received” to', 'notes@harlow.example.'], 256, '#e0301c', 650);
  say(['They need our final', 'numbers by the 9th.'], 164, '#8b8d94', 500);
  g.save(); g.shadowColor = 'rgba(238,58,36,.55)'; g.shadowBlur = 14; line({ x: 372, y: start.y }, start, 'rgba(232,48,28,.8)', 2.2); for (const [a, b] of red) line(a, b, 'rgba(232,48,28,.62)', 1.5); g.restore();
  g.save(); g.shadowColor = 'rgba(238,58,36,.6)'; g.shadowBlur = 16; far.filter(n => n.a).forEach(ball); g.restore();
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hm-net-')); let b; const wd = setTimeout(() => { try { b?.process()?.kill('SIGKILL'); } catch {} process.exit(2); }, 40000);
try {
  b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, userDataDir: dir }); const p = await b.newPage();
  await p.setViewport({ width: 1000, height: 420, deviceScaleFactor: 2 }); await p.setContent(`<style>@font-face{font-family:Geist;font-weight:100 900;src:url(data:font/woff2;base64,${G})}*{margin:0}canvas{display:block;width:1000px;height:420px}</style><canvas></canvas>`); await p.evaluate(draw); await p.screenshot({ path: path.join(here, '../shots/post/cover-email.png') });
} finally { if (b) await b.close().catch(() => {}); clearTimeout(wd); fs.rmSync(dir, { recursive: true, force: true }); }
