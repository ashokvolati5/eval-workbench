# ADR 0001: Browser-only architecture

Status: accepted, 2026-12-05

## Context

The app needs to call an LLM API with a user's credentials. A hosted backend would need to store or proxy keys,
which adds cost, risk and operations work, and makes self-hosting harder.

## Decision

Ship a static single-page app. The browser calls the Anthropic API directly with the visitor's own key, held in
memory. Results persist in IndexedDB. Hosting is a static deploy on Vercel.

## Consequences

- No server sees keys, prompts or results. Nothing to secure or pay for.
- The official SDK needs an explicit browser opt-in because keys are visible to the page. The UI explains this and
  recommends a dedicated low-limit key.
- If browser access to the API changes, the `Provider` interface lets a thin serverless proxy replace the client
  without touching the rest of the app.
