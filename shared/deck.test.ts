import { expect, test } from 'vitest';
import { inPeriod, parseDeck, toYaml } from './deck';

const example = `fra: 1950
til: 2026

hendelser:
  - 1969: Månelandingen
  - 1989: Berlinmuren faller

musikk:
  - 1985: Take On Me – a-ha
    lenke: https://example.com/sang

annet:
  - 1981: Den første IBM PC-en
`;

test('reads the documented example', () => {
  const { deck, errors } = parseDeck(example);
  expect(errors).toEqual([]);
  expect(deck.from).toBe(1950);
  expect(deck.to).toBe(2026);
  expect(deck.cards).toEqual([
    { title: 'Månelandingen', year: 1969, category: 'hendelse' },
    { title: 'Berlinmuren faller', year: 1989, category: 'hendelse' },
    { title: 'Take On Me – a-ha', year: 1985, category: 'musikk', link: 'https://example.com/sang' },
    { title: 'Den første IBM PC-en', year: 1981, category: 'annet' },
  ]);
});

test('defaults to 1950 until the current year', () => {
  const { deck, errors } = parseDeck('hendelser:\n  - 1949: For tidlig\n  - 1950: Med');
  expect(errors).toEqual([]);
  expect([deck.from, deck.to]).toEqual([1950, null]);
  expect(deck.cards.map((c) => inPeriod(deck, c))).toEqual([false, true]);
  expect(inPeriod(deck, { title: 'x', year: new Date().getFullYear() + 1, category: 'annet' })).toBe(false);
});

test('an empty text and empty groups are valid empty decks', () => {
  expect(parseDeck('').errors).toEqual([]);
  expect(parseDeck('hendelser:\nmusikk: []').errors).toEqual([]);
});

test.each([
  ['missing title', 'hendelser:\n  - 1969:', 2],
  ['missing year', 'hendelser:\n  - lenke: https://a.no', 2],
  ['bad year', 'hendelser:\n  - 1969: ok\n  - nitten: Feil', 3],
  ['plain text item', 'hendelser:\n  - Månelandingen', 2],
  ['unknown category', 'fra: 1950\nfilmer:\n  - 1977: Star Wars', 2],
  ['unquoted colon in title', 'hendelser:\n  - 1977: Star Wars: Et nytt håp', 2],
  ['title starting with a quote', 'musikk:\n  - 1977: "Heroes" – David Bowie', 2],
  ['unsafe link', 'musikk:\n  - 1985: Sang\n    lenke: javascript:alert(1)', 3],
  ['bad period', 'fra: snart', 1],
  ['reversed period', 'fra: 2000\ntil: 1990', 2],
  ['group that is not a list', 'hendelser: Månelandingen', 1],
  ['title cut by a number sign', 'musikk:\n  - 1999: Sang #1 hit', 2],
  ['two years on one card', 'hendelser:\n  - 1969: A\n    1970: B', 3],
])('reports %s with its line', (_name, text, line) => {
  const { errors } = parseDeck(text);
  expect(errors.length).toBeGreaterThan(0);
  expect(errors[0].line).toBe(line);
  expect(errors[0].message).not.toMatch(/\b(the|not allowed|unexpected)\b/i);
});

test('allows ordinary comments', () => {
  const { deck, errors } = parseDeck('# Topp\nmusikk:\n  - 1999: Sang # sjekk året');
  expect(errors).toEqual([]);
  expect(deck.cards[0].title).toBe('Sang');
});

test('survives a round trip, including awkward titles', () => {
  const { deck } = parseDeck(example);
  deck.cards.push(
    { title: 'Star Wars: Et nytt håp', year: 1977, category: 'annet' },
    { title: '1984', year: 1984, category: 'annet' },
    { title: '"Heroes" #1', year: 1977, category: 'annet' },
    { title: `Langt ${'ord '.repeat(40)}`.trim(), year: 1999, category: 'annet' },
  );
  const again = parseDeck(toYaml(deck));
  expect(again.errors).toEqual([]);
  expect(again.deck).toEqual(deck);
  expect(toYaml(deck)).toContain('  - 1969: Månelandingen');
});
