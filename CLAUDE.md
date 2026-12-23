# Fronte 1914

Single-player WW1 strategy game for one person's iPhone. The full brief is `PROMPT.md`: decisions there are final.

## Rules
- Talk to the user in Italian, no jargon. Code, file names and commits in English.
- Zero cost: no paid services, no sign-ups, no API keys. Free licences that allow commercial use only.
- Never use Google, Bing, Apple or Esri maps as a source.
- One branch and one pull request per feature. Merge only with the user's ok.
- Do not start the next phase without the user's ok. Do not add features nobody asked for.
- Never claim something works without checking it. Provisional content goes in `docs/PLACEHOLDERS.md`.
- Every external file must be listed in `CREDITS.md` (shown in the game, checked by a test).
- No raw data, secrets or personal data in the repository. No file over 50 MB.
- UI strings live in `data/text.it.json`, never in code.

## Commands
- `npm run dev`, `npm test`, `npm run build`, `npm run preview`
- `npm run sim`, `npm run sim:battles`, `npm run train`: balance and opponents, see `docs/COMBAT.md`
- Map data: see `docs/MAP.md`

## Layout
- `battle/` 3D battle scene and figures (Three.js): shows results, never decides them.
- `map/` globe, terrain, camera. `ui/` React interface. `data/` texts and balance. `tools/` data pipelines.
- `platform/` service worker, saves. `engine/` game rules: pure, deterministic, no texts.
- `tools/sim/` simulator and training.

## Documents
- `docs/STATUS.md` where we are, read first. `docs/DECISIONS.md` choices and reasons.
- `docs/PHASE1.md` plan of the current phase.
- `docs/COMBAT.md` rules, opponents, simulator.
- `docs/MAP.md` map sources and pipeline. `docs/PLACEHOLDERS.md` provisional content.
