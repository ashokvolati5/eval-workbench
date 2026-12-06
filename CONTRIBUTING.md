# Contributing

Thanks for helping. This project is MIT licensed and contributions are welcome.

## Setup

```bash
git clone https://github.com/ashokvolati5/eval-workbench
cd eval-workbench
npm install
npm run dev
```

## Before opening a pull request

```bash
npm run typecheck
npm test
npm run build
npm run licenses
```

## Ground rules

- **Engine first.** Logic lives in `src/engine` as pure TypeScript with no UI imports, and ships with tests.
- **Permissive licenses only.** New dependencies must be MIT, ISC, Apache-2.0, BSD or similar. CI enforces this.
- **No secrets, no servers.** The app must keep working with no backend and no environment variables.
- **Accessible by default.** Keyboard operable, readable in light and dark, respects reduced motion.
- **Small pull requests** with a clear description are easiest to review.

## Adding a provider

Implement the `Provider` interface in `src/engine/provider.ts` and add a test with a mocked client. The UI needs no
changes beyond a model entry in `src/engine/pricing.ts`.

Good first issues are labeled `good first issue`.
