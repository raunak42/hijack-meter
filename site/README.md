# Hijack meter site

The page at https://raunak42.github.io/hijack-meter/: the scroll explainer, a replay of real round 4 runs read back from
Sentry, and the results of all six rounds.

```sh
npm ci
npm run dev      # http://localhost:5173/hijack-meter/
npm run build    # static files in dist/, deployed to GitHub Pages on push to main
```

The data in `src/data/` comes from the repo's run logs and Sentry: `python -m hm.export_site` writes `results.json`,
`python -m hm.export_replay` writes `replay.json` (see its usage line; needs a read-only Sentry token).
