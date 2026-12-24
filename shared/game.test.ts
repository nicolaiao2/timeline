import { beforeEach, expect, test } from 'vitest';
import type { Card } from './cards';
import { join, lock, newGame, pointsAfter, remove, reveal, show, start, viewFor, type Game } from './game';

const card = (year: number, title = `K${year}`): Card => ({ title, year, category: 'musikk', link: `https://hemmelig.no/${year}` });
const noShuffle = <T>(list: T[]) => list;

let g: Game;
/** Anna and Bo share a line that starts with 1980. The remaining cards are shown in the given order, the first one at time 0. */
function setup(years: number[], rounds = years.length) {
  g = newGame('BCDF', 'host', rounds, [1980, ...years].map((y) => card(y)), 1950, 2020);
  join(g, 'a', 'key-a', 'Anna');
  join(g, 'b', 'key-b', 'Bo');
  start(g, noShuffle);
  show(g, 0);
}
const line = () => g.timeline.map((c) => c.year);
const scores = () => g.players.map((p) => p.score);

beforeEach(() => setup([1985, 1970, 2000]));

test('the clock does not run before the host shows the card', () => {
  const fresh = newGame('BCDF', 'host', 1, [card(1980), card(1985)], 1950, 2020);
  join(fresh, 'a', 'k', 'Anna');
  start(fresh, noShuffle);
  expect(fresh.step).toBe('waiting');
  expect(() => lock(fresh, 'a', 0, 0)).toThrow();
  show(fresh, 5000);
  lock(fresh, 'a', 1, 5000);
  expect(fresh.players[0].score).toBe(1000);
});

test('points fall from 1000 to 500 over 30 seconds and stay there', () => {
  expect([-5, 0, 15_000, 30_000, 600_000].map(pointsAfter)).toEqual([1000, 1000, 750, 500, 500]);
});

test('the last lock ends the round, and the faster player gets more', () => {
  lock(g, 'b', 1, 3000);
  expect(g.step).toBe('placing');
  expect(scores()).toEqual([0, 0]);
  lock(g, 'a', 1, 15_000);
  expect(g.step).toBe('revealed');
  expect(scores()).toEqual([750, 950]);
});

test('the card lands in the right place even when everyone is wrong', () => {
  lock(g, 'a', 0, 0);
  lock(g, 'b', 0, 0);
  expect(scores()).toEqual([0, 0]);
  expect(line()).toEqual([1980, 1985]);
  expect(g.placed).toBe(1);
  show(g, 0);
  expect(g.card?.year).toBe(1970);
  expect(g.players.every((p) => p.answer === null)).toBe(true);
});

test('equal years are correct on both sides', () => {
  setup([1980]);
  lock(g, 'a', 0, 0);
  lock(g, 'b', 1, 0);
  expect(scores()).toEqual([1000, 1000]);
});

test('an answer is locked once, in a real slot, by a player', () => {
  expect(() => lock(g, 'a', 2, 0)).toThrow();
  expect(() => lock(g, 'a', 0.5, 0)).toThrow();
  expect(() => lock(g, 'x', 0, 0)).toThrow();
  lock(g, 'a', 1, 0);
  expect(() => lock(g, 'a', 0, 0)).toThrow();
  expect(() => show(g, 0)).toThrow();
});

test('the host can end a round without the missing players', () => {
  lock(g, 'a', 1, 0);
  reveal(g);
  expect(scores()).toEqual([1000, 0]);
  expect(() => reveal(g)).toThrow();
});

test('the game ends after the last round', () => {
  setup([1985, 1990], 1);
  lock(g, 'a', 0, 0);
  lock(g, 'b', 1, 0);
  expect(g.phase).toBe('finished');
  expect(g.winners).toEqual(['b']);
  expect(() => show(g, 0)).toThrow();
});

test('equal scores share the win, and nobody wins without points', () => {
  setup([1985]);
  lock(g, 'a', 1, 0);
  lock(g, 'b', 1, 0);
  expect(g.winners).toEqual(['a', 'b']);
  setup([1985]);
  reveal(g);
  expect(g.winners).toEqual([]);
});

test('starting needs a player and one card more than there are rounds', () => {
  const few = newGame('BCDF', 'host', 2, [card(1980), card(1990)], 1950, 2020);
  expect(() => start(few, noShuffle)).toThrow();
  join(few, 'a', 'k', 'Anna');
  expect(() => start(few, noShuffle)).toThrow();
  few.rounds = 1;
  start(few, noShuffle);
  expect(few.phase).toBe('playing');
});

test('names are unique, and nobody joins a started or full game', () => {
  expect(() => join(g, 'c', 'k', 'Cato')).toThrow();
  const lobby = newGame('BCDF', 'host', 10, [], 1950, 2020);
  join(lobby, 'a', 'k', 'Anna');
  expect(() => join(lobby, 'b', 'k2', ' anna ')).toThrow();
  expect(() => join(lobby, 'b', 'k2', '  ')).toThrow();
  for (let i = 1; i < 20; i++) join(lobby, `p${i}`, `k${i}`, `Spiller ${i}`);
  expect(() => join(lobby, 'z', 'kz', 'En til')).toThrow();
});

test('removing the player everyone waits for ends the round', () => {
  lock(g, 'a', 1, 0);
  remove(g, 'b');
  expect(g.step).toBe('revealed');
  expect(scores()).toEqual([1000]);
});

test('removing a player between rounds changes nothing else', () => {
  reveal(g);
  remove(g, 'b');
  expect([g.step, g.round, line().length]).toEqual(['revealed', 1, 2]);
});

test('removing the last player ends the game without a winner', () => {
  remove(g, 'a');
  remove(g, 'b');
  expect(g.phase).toBe('finished');
  expect(g.winners).toEqual([]);
});

test('nobody receives a hidden year, and players never see links, keys, the next card or other answers', () => {
  const view = (who: string) => viewFor(g, who, new Set(), 0);
  lock(g, 'a', 1, 0);
  for (const who of ['a', 'b', 'host']) expect(view(who).card).not.toHaveProperty('year');
  expect(view('a').slot).toBe(1);
  expect(view('b').slot).toBeNull();
  expect(view('host').slot).toBeNull();
  // Points before the reveal would tell whether the answer was right.
  expect(view('a').players[0]).toMatchObject({ locked: true, points: 0, score: 0 });
  expect(JSON.stringify(view('b'))).not.toMatch(/hemmelig|key-|K1970/);
  reveal(g);
  expect(view('b').card?.year).toBe(1985);
  expect(JSON.stringify(view('b'))).not.toMatch(/hemmelig|key-|K1970/);
  expect(view('host').next).toEqual({ title: 'K1970', category: 'musikk', link: 'https://hemmelig.no/1970' });
});

/** Questions with these answers, in this order, in a started game. */
function tusen(answers: number[], rounds = answers.length) {
  g = newGame('BCDF', 'host', rounds, answers.map((y) => card(y)), 0, 1000, 'tusen');
  join(g, 'a', 'key-a', 'Anna');
  join(g, 'b', 'key-b', 'Bo');
  start(g, noShuffle);
  show(g, 0);
}

test('tusen: the distance is the points, time does not count, and the lowest score wins', () => {
  tusen([200, 0]);
  lock(g, 'a', 230, 0);
  lock(g, 'b', 100, 60_000);
  expect(scores()).toEqual([30, 100]);
  expect(g.timeline).toEqual([]);
  show(g, 0);
  lock(g, 'a', 1000, 0);
  lock(g, 'b', 0, 0);
  expect(scores()).toEqual([1030, 100]);
  expect([g.phase, g.winners]).toEqual(['finished', ['b']]);
});

test('tusen: a missing answer costs 1000, and equal scores share the win', () => {
  tusen([500, 500]);
  lock(g, 'a', 500, 0);
  reveal(g);
  expect(scores()).toEqual([0, 1000]);
  expect(viewFor(g, 'b', new Set(), 0).players.map((p) => [p.guess, p.points])).toEqual([[500, 0], [null, 1000]]);
  tusen([500]);
  lock(g, 'a', 490, 0);
  lock(g, 'b', 510, 0);
  expect(g.winners).toEqual(['a', 'b']);
});

test('tusen: guesses are whole numbers from 0 to 1000, and enough questions are needed', () => {
  tusen([500]);
  for (const bad of [-1, 1001, 1.5, NaN, '5' as unknown as number]) expect(() => lock(g, 'a', bad, 0)).toThrow();
  expect(() => tusen([500], 2)).toThrow();
});

test('tusen: the answer and the guesses of others stay hidden until the reveal', () => {
  tusen([777]);
  lock(g, 'a', 123, 0);
  for (const who of ['b', 'host']) {
    const { card: shown, players, slot } = viewFor(g, who, new Set(), 0);
    expect(shown).not.toHaveProperty('year');
    expect(slot).toBeNull();
    expect(players[0]).toMatchObject({ locked: true, guess: null, points: 0 });
  }
  expect(viewFor(g, 'a', new Set(), 0).slot).toBe(123);
});
