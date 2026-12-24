import type { Card, Category } from './cards';

export const MAX_PLAYERS = 20;
export class RuleError extends Error {}

export interface Player { id: string; key: string; name: string; timeline: Card[] }
export interface Game {
  code: string;
  hostKey: string;
  goal: number;
  /** The period the cards come from. Missing in sessions stored before it was added. */
  from?: number;
  to?: number;
  phase: 'lobby' | 'playing' | 'finished';
  players: Player[];
  /** Cards not drawn yet, last one first. */
  deck: Card[];
  /** Players still to play this round. The first one has the turn. */
  queue: string[];
  /** Grows with every turn, so a repeated tap can be told from a new one. */
  turn: number;
  card: Card | null;
  step: 'placing' | 'locked' | 'revealed';
  slot: number | null;
  correct: boolean | null;
  winners: string[];
}

export interface PublicCard { title: string; category: Category; year?: number; link?: string }
export interface View {
  code: string;
  goal: number;
  from?: number;
  to?: number;
  phase: Game['phase'];
  /** 'host' or the player's own id. */
  me: string;
  players: { id: string; name: string; connected: boolean; timeline: PublicCard[] }[];
  currentId: string | null;
  turn: number;
  card: PublicCard | null;
  step: Game['step'];
  slot: number | null;
  correct: boolean | null;
  cardsLeft: number;
  winners: string[];
}

function rule(ok: boolean, message: string): asserts ok {
  if (!ok) throw new RuleError(message);
}

export const currentId = (g: Game): string | null => (g.phase === 'playing' ? g.queue[0] ?? null : null);

export function newGame(code: string, hostKey: string, goal: number, deck: Card[], from?: number, to?: number): Game {
  return {
    code, hostKey, goal, from, to, deck, phase: 'lobby', players: [], queue: [], turn: 0,
    card: null, step: 'placing', slot: null, correct: null, winners: [],
  };
}

export function join(g: Game, id: string, key: string, rawName: string) {
  const name = rawName.trim().replace(/\s+/g, ' ').slice(0, 24);
  rule(g.phase === 'lobby', 'Spillet har allerede startet.');
  rule(name !== '', 'Skriv inn et navn.');
  rule(g.players.length < MAX_PLAYERS, 'Økten er full.');
  rule(!g.players.some((p) => p.name.toLowerCase() === name.toLowerCase()), 'Navnet er tatt. Velg et annet.');
  g.players.push({ id, key, name, timeline: [] });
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
  const needed = g.players.length * 2;
  rule(g.deck.length >= needed, `Dere trenger minst ${needed} kort, men det er bare ${g.deck.length} i perioden.`);
  g.deck = shuffle(g.deck).reverse();
  for (const p of g.players) p.timeline = [g.deck.pop()!];
  g.phase = 'playing';
  startRound(g);
}

export function lock(g: Game, playerId: string, slot: number) {
  rule(currentId(g) === playerId, 'Det er ikke din tur.');
  rule(g.step === 'placing', 'Svaret er allerede låst.');
  const size = g.players.find((p) => p.id === playerId)!.timeline.length;
  rule(Number.isInteger(slot) && slot >= 0 && slot <= size, 'Ugyldig plass.');
  g.slot = slot;
  g.step = 'locked';
}

export function reveal(g: Game) {
  rule(g.phase === 'playing' && g.step === 'locked', 'Vent til svaret er låst.');
  const { timeline } = g.players.find((p) => p.id === currentId(g))!;
  const { slot, card } = g as { slot: number; card: Card };
  g.correct = (timeline[slot - 1]?.year ?? -Infinity) <= card.year && card.year <= (timeline[slot]?.year ?? Infinity);
  if (g.correct) timeline.splice(slot, 0, card);
  g.step = 'revealed';
}

export function next(g: Game) {
  rule(g.phase === 'playing' && g.step === 'revealed', 'Avslør kortet først.');
  endTurn(g);
}

export function skip(g: Game) {
  rule(g.phase === 'playing' && g.step !== 'revealed', 'Turen er allerede ferdig.');
  endTurn(g);
}

export function remove(g: Game, playerId: string) {
  const hadTurn = currentId(g) === playerId;
  g.players = g.players.filter((p) => p.id !== playerId);
  g.winners = g.winners.filter((id) => id !== playerId);
  if (hadTurn) endTurn(g);
  else g.queue = g.queue.filter((id) => id !== playerId);
}

function endTurn(g: Game) {
  g.queue.shift();
  if (g.queue.length) return draw(g);
  if (g.players.some((p) => p.timeline.length >= g.goal) || !g.players.length || g.deck.length < g.players.length) {
    return finish(g);
  }
  startRound(g);
}

function startRound(g: Game) {
  g.queue = g.players.map((p) => p.id);
  draw(g);
}

function draw(g: Game) {
  g.card = g.deck.pop()!;
  g.turn++;
  g.step = 'placing';
  g.slot = g.correct = null;
}

function finish(g: Game) {
  const most = Math.max(0, ...g.players.map((p) => p.timeline.length));
  g.winners = g.players.filter((p) => p.timeline.length === most).map((p) => p.id);
  g.phase = 'finished';
  g.turn++;
  g.card = null;
}

/** What one participant may know. `viewer` is 'host' or a player id. */
export function viewFor(g: Game, viewer: string, connected: Set<string>): View {
  const open = ({ title, category, year }: Card): PublicCard => ({ title, category, year });
  let card: PublicCard | null = null;
  if (g.card) {
    card = { title: g.card.title, category: g.card.category };
    if (g.step === 'revealed') card.year = g.card.year;
    if (viewer === 'host' && g.card.link) card.link = g.card.link;
  }
  return {
    code: g.code, goal: g.goal, from: g.from, to: g.to, phase: g.phase, me: viewer,
    players: g.players.map((p) => ({ id: p.id, name: p.name, connected: connected.has(p.id), timeline: p.timeline.map(open) })),
    currentId: currentId(g), turn: g.turn, card, step: g.step, slot: g.slot, correct: g.correct,
    cardsLeft: g.deck.length, winners: g.winners,
  };
}
