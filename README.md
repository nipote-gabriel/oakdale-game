# One Last Job

A two-card bluffing game: Hold'em-style hands with GOPS-style secret bids. The rules and build plan are in [`one-last-job-spec.md`](one-last-job-spec.md) (version 3). Rule interpretations are in [`DECISIONS.md`](DECISIONS.md).

You can play solo in the browser against 1–4 bots. The engine runs in the page.

## Layout

| Package | What it is |
|---|---|
| `packages/cards` | Card data. `sets/one/*.json` holds Set One: 18 hunters, 40 gear, 19 monsters, 16 traits. |
| `packages/engine` | The pure rules engine (`createGame`, `applyAction`, `legalActions`, `viewFor`), scoring, the card checker, bots and the simulator. It never mentions a card by name. |
| `packages/web` | The React and Vite poker table. `src/local.ts` runs the engine and bots in the browser; the screens use only `viewFor`. |

## Commands

```bash
npm install
```

```bash
npm run dev -w @olj/web
```

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run cards:check
```

```bash
npm run sim -- --games 3000 --players 4
```

- `npm run dev -w @olj/web`: play in a browser. `npm run build -w @olj/web` writes a static site to `packages/web/dist`.
- `npm test`: the scoring and rules tests, plus 10,000 bot games that must finish and conserve cash.
- `npm run sim`: bot games and balance statistics. The latest run is in `docs/sim-v3.txt`.

## Adding a card

Add a trait to a set's `traits.json` or a hunter to `hunters.json`, using the effects listed in `packages/engine/src/validate.ts`, or add a monster to `monsters.json`. Then run `npm run cards:check`, and `npm run sim` to see the new card's win rate.
