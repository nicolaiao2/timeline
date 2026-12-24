import type { Card, Category } from './cards';

export const MAX_PLAYERS = 20;
export const MAX_POINTS = 1000;
/** A correct answer is worth half after this long, and never less. */
export const FADE_MS = 30_000;
export class RuleError extends Error {}

export interface Answer { slot: number; points: number }
export interface Player { id: string; key: string; name: string; score: number; answer: Answer | null }
export interface Game {
  code: string;
  hostKey: string;
  rounds: number;
  from: number;
  to: number;
  phase: 'lobby' | 'playing' | 'finished';
  players: Player[];
  /** The line everyone shares, sorted by year. */
  timeline: Card[];
  /** Cards not shown yet, last one first. */
  deck: Card[];
  /** 0 until the first card is shown. */
  round: number;
  card: Card | null;
  /** `waiting` lasts until the host shows the first card. After that, `revealed` lasts until the next one. */
  step: 'waiting' | 'placing' | 'revealed';
  shownAt: number;
  /** Where the card ended up on the line. */
  placed: number | null;
  winners: string[];
}

export interface PublicCard { title: string; category: Category; year?: number; link?: string }
export interface PublicPlayer {
  id: string;
  name: string;
  connected: boolean;
  /** Includes `points`. */
  score: number;
  locked: boolean;
  /** What the last revealed round gave. */
  points: number;
}
export interface View {
  code: string;
  rounds: number;
  from: number;
  to: number;
  phase: Game['phase'];
  /** 'host' or the player's own id. */
  me: string;
  players: PublicPlayer[];
  timeline: PublicCard[];
  round: number;
  card: PublicCard | null;
  /** The card the host is about to show. Only the host gets it. */
  next: PublicCard | null;
  step: Game['step'];
  /** Where the viewer placed the card. */
  slot: number | null;
  placed: number | null;
  /** Milliseconds since the card was shown. */
  elapsed: number;
  winners: string[];
}

function rule(ok: boolean, message: string): asserts ok {
  if (!ok) throw new RuleError(message);
}

export function newGame(code: string, hostKey: string, rounds: number, deck: Card[], from: number, to: number): Game {
  return {
    code, hostKey, rounds, from, to, deck, phase: 'lobby', players: [], timeline: [], round: 0,
    card: null, step: 'waiting', shownAt: 0, placed: null, winners: [],
  };
}

export function join(g: Game, id: string, key: string, rawName: string) {
  const name = rawName.trim().replace(/\s+/g, ' ').slice(0, 24);
  rule(g.phase === 'lobby', 'Spillet har allerede startet.');
  rule(name !== '', 'Skriv inn et navn.');
  rule(g.players.length < MAX_PLAYERS, 'Økten er full.');
  rule(!g.players.some((p) => p.name.toLowerCase() === name.toLowerCase()), 'Navnet er tatt. Velg et annet.');
  g.players.push({ id, key, name, score: 0, answer: null });
}

export function shuffled<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function start(g: Game, shuffle: <T>(list: T[]) => T[] = shuffled) {
  rule(g.phase === 'lobby', 'Spillet har allerede startet.');
  rule(g.players.length > 0, 'Vent til noen har blitt med.');
  rule(g.deck.length > g.rounds, `Dere trenger minst ${g.rounds + 1} kort, men det er bare ${g.deck.length} i perioden.`);
  g.deck = shuffle(g.deck).reverse();
  g.timeline = [g.deck.pop()!];
  g.phase = 'playing';
}

/** Shows the next card to everyone and starts the clock. */
export function show(g: Game, now: number) {
  rule(g.phase === 'playing' && g.step !== 'placing', 'Runden er ikke ferdig.');
  g.card = g.deck.pop()!;
  g.round++;
  g.step = 'placing';
  g.shownAt = now;
  g.placed = null;
  for (const p of g.players) p.answer = null;
}

export const pointsAfter = (ms: number) => Math.round(MAX_POINTS * (1 - Math.min(Math.max(ms, 0), FADE_MS) / FADE_MS / 2));

export function lock(g: Game, playerId: string, slot: number, now: number) {
  rule(g.phase === 'playing' && g.step === 'placing', 'Runden er ferdig.');
  const player = g.players.find((p) => p.id === playerId);
  rule(!!player && !player.answer, 'Svaret er allerede låst.');
  rule(Number.isInteger(slot) && slot >= 0 && slot <= g.timeline.length, 'Ugyldig plass.');
  const { year } = g.card!;
  const correct = (g.timeline[slot - 1]?.year ?? -Infinity) <= year && year <= (g.timeline[slot]?.year ?? Infinity);
  player.answer = { slot, points: correct ? pointsAfter(now - g.shownAt) : 0 };
  revealWhenAllLocked(g);
}

/** Ends the round. Players without an answer get nothing. */
export function reveal(g: Game) {
  rule(g.phase === 'playing' && g.step === 'placing', 'Runden er allerede ferdig.');
  const card = g.card!;
  for (const p of g.players) p.score += p.answer?.points ?? 0;
  g.placed = g.timeline.filter((c) => c.year <= card.year).length;
  g.timeline.splice(g.placed, 0, card);
  g.step = 'revealed';
  if (g.round >= g.rounds) finish(g);
}

export function remove(g: Game, playerId: string) {
  g.players = g.players.filter((p) => p.id !== playerId);
  g.winners = g.winners.filter((id) => id !== playerId);
  if (g.phase !== 'playing') return;
  if (!g.players.length) finish(g);
  else revealWhenAllLocked(g);
}

function revealWhenAllLocked(g: Game) {
  if (g.step === 'placing' && g.players.every((p) => p.answer)) reveal(g);
}

function finish(g: Game) {
  const most = Math.max(...g.players.map((p) => p.score));
  g.winners = most > 0 ? g.players.filter((p) => p.score === most).map((p) => p.id) : [];
  g.phase = 'finished';
}

/** What one participant may know. `viewer` is 'host' or a player id. */
export function viewFor(g: Game, viewer: string, connected: Set<string>, now: number): View {
  const open = ({ title, category, year }: Card): PublicCard => ({ title, category, year });
  const hidden = ({ title, category, link }: Card): PublicCard => ({ title, category, ...(viewer === 'host' && link ? { link } : {}) });
  const revealed = g.step === 'revealed';
  const next = g.deck.at(-1);
  return {
    code: g.code, rounds: g.rounds, from: g.from, to: g.to, phase: g.phase, me: viewer,
    players: g.players.map((p) => ({
      id: p.id, name: p.name, connected: connected.has(p.id), score: p.score,
      locked: !!p.answer, points: revealed ? p.answer?.points ?? 0 : 0,
    })),
    timeline: g.timeline.map(open), round: g.round,
    card: g.card && (revealed ? { ...hidden(g.card), year: g.card.year } : hidden(g.card)),
    next: viewer === 'host' && g.phase === 'playing' && g.step !== 'placing' && next ? hidden(next) : null,
    step: g.step, slot: g.players.find((p) => p.id === viewer)?.answer?.slot ?? null, placed: g.placed,
    elapsed: g.step === 'placing' ? now - g.shownAt : 0, winners: g.winners,
  };
}
