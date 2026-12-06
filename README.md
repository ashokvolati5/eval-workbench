# Eval Workbench

Compare prompts and Claude models on your own test cases. See quality, latency and cost side by side, then get a
recommendation you can defend.

Open source (MIT). Runs entirely in your browser: no account, no backend, and your API key never leaves your device
except to call the Anthropic API.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/ashokvolati5/eval-workbench)

## Status

| Milestone | Scope | State |
| --- | --- | --- |
| M0 Foundation | Vite, React, TypeScript, Tailwind, design tokens, themes, CI, Vercel config | Done |
| M1 Engine | Provider, parallel runner with retries, scorers, blinded judge, stats, recommendation | Done, 19 tests |
| M2 Setup UI | Task editor, CSV import, variant cards, pre-run estimate | Done |
| M3 Race and results | Streaming race lanes, matrix, scorecards, Pareto chart with draggable floor, verdict, JSON and CSV export | Done |
| M4 Demo mode | One-click demo with no key. Currently a simulated provider (synthetic outputs, labeled as such) | Done. Replays a real recording when `public/demo-fixture.json` exists, otherwise a labeled simulation |
| M5 Polish | Command palette, result card PNG, run history, accessibility and performance audit | Planned |

Not built yet: saving runs between visits, the live-key test call, and end-to-end browser tests. Live runs against
the real API are implemented but have not been exercised with a real key yet.

## How it works

1. Define a task with a prompt template (`{{variables}}`) and test cases.
2. Configure two to four variants: model, prompt, temperature, max tokens.
3. Run them in parallel with streaming. Failures are isolated per cell and rate limits retry with backoff.
4. Score with deterministic checks (contains, exact, regex) and an LLM judge that never sees which variant produced
   an answer.
5. Read the verdict: the cheapest variant that clears your quality floor, with projected monthly cost.

## Develop

```bash
npm install
npm run dev        # local dev server
npm test           # engine unit tests
npm run typecheck
npm run build      # static output in dist/
npm run licenses   # fails on non-permissive production dependencies
```

The engine in `src/engine` is pure TypeScript with no UI imports. Add another provider by implementing the
`Provider` interface in `src/engine/provider.ts`.

## Deploy

Push to GitHub and import the repo in Vercel. No environment variables are required. Any static host works:
`npm run build` produces a `dist/` folder.

## Pricing

Default per-million-token prices live in `src/engine/pricing.ts` with an "as of" date. Rates change, so check
[Anthropic's pricing page](https://platform.claude.com/docs/en/about-claude/pricing) and override them in settings.

## Security

See [SECURITY.md](SECURITY.md). Use a dedicated API key with a low spend limit.

## Providers and cost safety

Live runs work with **Anthropic** or **Groq** (open models, free tier available). Pick the provider in Setup, paste that provider's key, and set a **spend cap**. A run whose worst-case cost is above the cap will not start, a running one stops if it passes the cap, and live runs need a second tap to confirm. Keys stay in memory and go only to the provider's own API. To add another provider, implement `Provider` in `src/engine/`.

Groq's model catalog changes often, so check the model IDs and prices in `src/engine/pricing.ts` against groq.com/pricing.

## Recording the demo

The no-key demo can replay a real run instead of simulated data.

1. Run a live race with your own key (use the sample tickets or your own task).
2. On the results screen, click **Save as demo fixture**. The file holds the task, variants and results only. It never contains your key.
3. Move it to `public/demo-fixture.json` and commit.

Visitors then see "Recorded run, <date>" and the demo replays those real outputs, latencies and costs. Delete the file to fall back to the labeled simulation.

## License

MIT. See [LICENSE](LICENSE). The synthetic demo dataset will be released under CC0.
