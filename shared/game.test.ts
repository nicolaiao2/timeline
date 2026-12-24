import { beforeEach, expect, test } from 'vitest';
import type { Card } from './cards';
import { currentId, join, lock, newGame, next, remove, reveal, skip, start, viewFor, type Game } from './game';

const card = (year: number, title = `K${year}`): Card => ({ title, year, category: 'musikk', link: `https://hemmelig.no/${year}` });
const noShuffle = <T>(list: T[]) => list;

let g: Game;
/** Players a and b start with 1980 and 1990. The remaining cards are drawn in the given order. */
function setup(years: number[], goal = 10) {
  g = newGame('BCDF', 'host', goal, [1980, 1990, ...years].map((y) => card(y)));
  join(g, 'a', 'key-a', 'Anna');
  join(g, 'b', 'key-b', 'Bo');
  start(g, noShuffle);
}
const play = (slot: number) => { lock(g, currentId(g)!, slot); reveal(g); };
const years = (i: number) => g.players[i].timeline.map((c) => c.year);

beforeEach(() => setup([1985, 1970, 1980, 2000]));

test('deals one start card each and draws for the first player', () => {
  expect([years(0), years(1)]).toEqual([[1980], [1990]]);
  expect(currentId(g)).toBe('a');
  expect(g.card?.year).toBe(1985);
});

test('a correct card stays in place, a wrong one is discarded', () => {
  play(1);
  expect(g.correct).toBe(true);
  expect(years(0)).toEqual([1980, 1985]);
  next(g);
  expect(currentId(g)).toBe('b');
  play(1);
  expect(g.correct).toBe(false);
  expect(years(1)).toEqual([1990]);
});

test.each([0, 1])('equal years are correct in slot %i', (slot) => {
  setup([1980, 1970]);
  play(slot);
  expect(g.correct).toBe(true);
});

test('only the current player can lock, once, in a real slot', () => {
  expect(() => lock(g, 'b', 0)).toThrow();
  expect(() => lock(g, 'a', 2)).toThrow();
  expect(() => lock(g, 'a', 0.5)).toThrow();
  expect(() => reveal(g)).toThrow();
  lock(g, 'a', 1);
  expect(() => lock(g, 'a', 0)).toThrow();
  expect(() => next(g)).toThrow();
});

test('the round is finished before players share the win', () => {
  setup([1985, 1995, 1970, 1970], 2);
  play(1); next(g);
  expect(g.phase).toBe('playing');
  play(1); next(g);
  expect(g.phase).toBe('finished');
  expect(g.winners).toEqual(['a', 'b']);
  expect(g.turn).toBe(3);
});

test('without cards for a full round the longest timeline wins', () => {
  setup([1985, 1970, 1999]);
  play(1); next(g);
  play(1); next(g);
  expect(g.phase).toBe('finished');
  expect(g.winners).toEqual(['a']);
});

test('starting needs two cards per player and at least one player', () => {
  const few = newGame('BCDF', 'host', 10, [card(1980), card(1990), card(2000)]);
  expect(() => start(few, noShuffle)).toThrow();
  join(few, 'a', 'k', 'Anna');
  join(few, 'b', 'k2', 'Bo');
  expect(() => start(few, noShuffle)).toThrow();
});

test('names are unique, and nobody joins a started or full game', () => {
  expect(() => join(g, 'c', 'k', 'Cato')).toThrow();
  const lobby = newGame('BCDF', 'host', 10, []);
  join(lobby, 'a', 'k', 'Anna');
  expect(() => join(lobby, 'b', 'k2', ' anna ')).toThrow();
  expect(() => join(lobby, 'b', 'k2', '  ')).toThrow();
  for (let i = 1; i < 20; i++) join(lobby, `p${i}`, `k${i}`, `Spiller ${i}`);
  expect(() => join(lobby, 'z', 'kz', 'En til')).toThrow();
});

test('skipping passes the turn and changes the turn number', () => {
  const before = g.turn;
  skip(g);
  expect(currentId(g)).toBe('b');
  expect(g.turn).not.toBe(before);
  expect(years(0)).toEqual([1980]);
});

test('removing the current player moves the turn on', () => {
  remove(g, 'a');
  expect(g.players.map((p) => p.id)).toEqual(['b']);
  expect(currentId(g)).toBe('b');
  expect(g.card?.year).toBe(1970);
});

test('removing a waiting player leaves the current turn alone', () => {
  const turn = g.turn;
  remove(g, 'b');
  expect([currentId(g), g.turn]).toEqual(['a', turn]);
});

test('removing the last player ends the game without a winner', () => {
  remove(g, 'a');
  remove(g, 'b');
  expect(g.phase).toBe('finished');
  expect(g.winners).toEqual([]);
});

test('players never receive a hidden year, a link or a key', () => {
  const seen = () => JSON.stringify(viewFor(g, 'b', new Set()));
  expect(seen()).toContain('K1985');
  for (const step of [() => {}, () => lock(g, 'a', 1)]) {
    step();
    expect(viewFor(g, 'b', new Set()).card?.year).toBeUndefined();
    expect(viewFor(g, 'a', new Set()).card?.year).toBeUndefined();
    expect(seen()).not.toMatch(/hemmelig|key-/);
  }
  reveal(g);
  expect(viewFor(g, 'b', new Set()).card?.year).toBe(1985);
  expect(seen()).not.toMatch(/hemmelig|key-/);
  expect(viewFor(g, 'host', new Set()).card?.link).toContain('hemmelig');
});
