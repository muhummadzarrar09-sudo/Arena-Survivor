# Arena Survivor

A client-rendered canvas survival roguelite built with React, TypeScript, and Vite. The static production build is hosted on Vercel; the score gate runs as a Supabase Edge Function.

## Run locally

```sh
npm ci
npm run dev
```

The checked-in `.env.local` contains only the public Supabase publishable key and score-gate URL for this game. Never expose a Supabase `service_role` or secret key in a `VITE_` variable or browser bundle.

## Deploy to Vercel

Import this repository into Vercel. `vercel.json` configures `npm ci`, `npm run build`, and `dist` as the static output directory. The public score-gate URL and Supabase publishable key are configured as client-safe defaults, so no Vercel secrets are required. Forks can override them with `VITE_SCORE_GATE_URL` and `VITE_SCORE_GATE_KEY`. Never expose a `service_role` or secret key in a `VITE_` variable or browser bundle. The browser game remains client-rendered; score checkpoints and leaderboard reads use the serverless score gate. The game is also an installable PWA, and its service worker caches the shell for offline play after the first successful load. Device-local scores remain available offline.

## Score checkpoints and anti-cheat limits

Each completed wave writes a local checkpoint immediately, then asks the `score-gate` Edge Function to save the run's checkpoint and return the current global rank. The menu shows the last saved wave/rank, and the in-game status says when the score was saved. A server-generated per-run token, database row-level security, monotonic wave/stat checks, rate limits, and generous plausibility checks prevent direct table edits and malformed submissions. Only the Edge Function has database write access.

**This is not full deterministic replay verification yet.** A player controls their browser and can still modify JavaScript or submit plausible fake run data through the public function. Blocking DevTools cannot solve that. To make scores substantially harder to forge, extract the gameplay simulation into a deterministic fixed-tick module, record inputs/upgrades, and have the server replay each run before marking it fully verified. The current board is explicitly a checkpoint-validated community board, not an invulnerable anti-cheat system.
