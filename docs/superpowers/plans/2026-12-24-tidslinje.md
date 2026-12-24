# Tidslinje Implementation Plan

> **For agentic workers:** Implement task by task with superpowers:executing-plans.

> The deck format, `DeckStore` and the deck page below were replaced by `kort.yaml` and a session setup page. The spec describes the current design.

**Goal:** A mobile web game where a host runs a session and players place cards on their own timeline.

**Architecture:** Pure rules and YAML parsing in `shared/`, used by both sides. A Worker routes `/api/*` to two Durable Object classes: `DeckStore` (one per deck) and `Room` (one per session, hibernating WebSockets). A Svelte client renders the role-specific view that `Room` sends.

**Tech Stack:** Svelte, Vite, TypeScript, Vitest, `yaml`, Wrangler, playwright-core with installed Chrome.

**Spec:** `docs/superpowers/specs/2026-12-24-tidslinje-design.md`

## Global Constraints

- Interface text in Norwegian (bokmål). Portrait phone first, from 360 px. The deck page also works on PC.
- Default period 1950 to the current year, default goal 10, at most 20 players, 4-letter code, 24 h expiry.
- An unrevealed year or a link never reaches a player.
- Never deploy without asking the user.

## Review Focus

- Title containing `: ` or starting with a quote: line-numbered Norwegian error, nothing saved (Task 1).
- Double tap on Neste or Hopp over: only one turn passes (Tasks 2 and 3, `turn` counter).
- The current player is removed: the turn moves on, the round stays fair (Task 2).
- Phone locks mid-turn: reconnects to the same seat (Task 5).
- Deck open on PC and phone: a stale save is refused instead of overwriting (Tasks 3 and 5).

### Task 1: Deck format

**Files:** `shared/deck.ts`, `shared/deck.test.ts`

**Produces:** `Card {title, year, category, link?}`, `Deck {from, to: number|null, cards}`, `parseDeck(text): {deck, errors: {line, message}[]}`, `toYaml(deck): string`, `inPeriod(deck, card): boolean`

- [x] Tests: the spec example, defaults, missing title, bad year, unknown category, bad link, colon in title with line number, round trip
- [x] Implement, run `npm test`, commit

### Task 2: Rules

**Files:** `shared/game.ts`, `shared/game.test.ts`

**Produces:** `newGame`, `join`, `start`, `lock`, `reveal`, `next`, `skip`, `remove`, each mutating a `Game` or throwing `RuleError`; `viewFor(game, viewer, connected): View`

- [x] Tests: placement, equal years, last round and shared win, empty deck, too few cards, removed current player, no year or link in a player's view
- [x] Implement, run `npm test`, commit

### Task 3: Server

**Files:** `worker/index.ts`, `wrangler.jsonc`

**Produces:** `POST /api/deck`, `GET|PUT /api/deck/:id` (YAML text, 409 on stale version), `POST /api/room`, `POST /api/room/:code/join`, `GET /api/room/:code/ws` (first message `{type:'hello', key}`)

- [x] Implement, type check, commit

### Task 4: Client

**Files:** `src/App.svelte`, `src/components/{Home,Deck,Room,Timeline}.svelte`, `src/lib/{api,room.svelte}.ts`, `src/app.css`

- [x] Implement, type check, build, commit

### Task 5: Play-through and docs

**Files:** `e2e/run.mjs`, `README.md`, `eksempel.yaml`

- [x] Host and two players at 390x844 through a whole game, reconnect, stale save, hidden year in raw frames, no horizontal overflow at 360 px
- [x] Inspect screenshots, run everything, independent review, commit
