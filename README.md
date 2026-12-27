# One Last Job

A bluffing and dealmaking card game for 3–5 players. Built to `one-last-job-spec.md`, version 2.

**Milestone 1:** the rules engine, Set One as JSON card data, the card checker, tests and a bot-versus-bot simulator.

**Milestone 2 (this):** solo play in the browser, one human against 2–4 bots. The engine runs in the page.

## Layout

| Package | What it is |
|---|---|
| `packages/cards` | Card data. `sets/one/*.json` holds Set One: 28 gear, 18 hunters, 24 monsters, 16 traits, 6 resources (×4), and keywords. |
| `packages/engine` | The pure rules engine (`createGame`, `applyAction`, `legalActions`, `viewFor`), the card checker, bots and the simulator. It never mentions a card by name. |
| `packages/server` | Milestone 3. |
| `packages/web` | The React and Vite interface. `src/local.ts` runs the engine and bots in the browser; the screens use only `viewFor`. |

Rule interpretations are logged in [`DECISIONS.md`](DECISIONS.md).

## Commands

```bash
npm install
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
npm run cards:test -- --id one.monster.the-landlord
```

```bash
npm run sim -- --games 5000 --players 4 --sets one
```

To play in a browser:

```bash
npm run dev -w @olj/web
```

```bash
npm run build -w @olj/web
```

`build` writes a static site to `packages/web/dist`.

- `npm test`: every rules test, including 10,000 random legal games.
- `npm run cards:check`: fails on a bad card. Add `--verbose` to see each card's rules text next to its effects.
- `npm run cards:test`: 2,000 games with the card and 2,000 without, and what changed.
- `npm run sim`: bot games and balance statistics.

## Adding a card

Add it to a set's JSON using existing triggers and actions (see `packages/engine/src/registry.ts`), then run `npm run cards:check`.

`packages/engine/test/fixtures/test-set.json` is a card set made only from JSON, played in a full game by the tests.
