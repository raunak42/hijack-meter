import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const BASE = '/hijack-meter/' // served from GitHub Pages at https://raunak42.github.io/hijack-meter/
const DEMO = fileURLToPath(new URL('../space/', import.meta.url)) // the page the Hugging Face Space serves
const FILES: Record<string, string> = { 'ready.json': 'application/json', 'geist.woff2': 'font/woff2', 'geistmono.woff2': 'font/woff2' }

/** Puts the Space's own page at the top of index.html, so the demo is one file that both places serve. */
function demo(): Plugin {
  const cut = (s: string, a: string, b: string) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw Error(`demo page: ${a} not found`); return s.slice(i, j + b.length) }
  return {
    name: 'demo-page',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes('<!--demo-->')) return
        const page = readFileSync(DEMO + 'index.html', 'utf8').replaceAll(/url\((geist\w*\.woff2)\)/g, `url(${BASE}$1)`)
        // here the demo is one section of the page: its title is an h2, and the links to the explainer and the code are in the page's own bar
        const swap = (t: string, a: RegExp, b: string) => { if (!a.test(t)) throw Error(`demo page: ${a} not found`); return t.replace(a, b) }
        let main = cut(page, '<main id="demo">', '</main>')
        main = swap(main, /<h1>(.*?)<\/h1>/, '<h2 class="title">$1</h2>')
        main = swap(main, /<a class="code" id="tour".*?<\/a>/, '')
        main = swap(main, /<a class="code" href="https:\/\/github.*?<\/a>/, '')
        return html.replace('<!--demo-css-->', () => cut(page, '<style>', '</style>')).replace('<!--demo-->', () => main).replace('<!--demo-js-->', () => cut(page, '<script type="module">', '</script>'))
      },
    },
    configureServer(server) {
      server.watcher.add(DEMO + 'index.html')
      server.watcher.on('change', f => { if (f === DEMO + 'index.html') server.ws.send({ type: 'full-reload' }) })
      server.middlewares.use((req, res, next) => {
        const f = (req.url ?? '').split('?')[0].replace(BASE, '')
        if (!Object.hasOwn(FILES, f)) return next()
        res.setHeader('content-type', FILES[f]); res.end(readFileSync(DEMO + f))
      })
    },
    generateBundle() {
      for (const f of Object.keys(FILES)) this.emitFile({ type: 'asset', fileName: f, source: readFileSync(DEMO + f) })
    },
  }
}

export default defineConfig({
  base: BASE,
  plugins: [demo(), react(), tailwindcss()],
  build: { rollupOptions: { input: { index: 'index.html', results: 'results.html' } } },
})
