import { expect, test } from 'vitest';
import kort from '../kort.yaml?raw';
import { checkCard, parseCards } from './cards';

test('kort.yaml has no errors', () => {
  const { cards, errors } = parseCards(kort);
  expect(errors).toEqual([]);
  expect(cards.length).toBeGreaterThan(0);
});

test('reads cards from every group', () => {
  const { cards, errors } = parseCards(`hendelser:
  - 1969: Månelandingen

musikk:
  - 1985: Take On Me – a-ha
    lenke: https://example.com/sang

annet:
  - 1977: 'Star Wars: Et nytt håp'
  - 1984: 1984
`);
  expect(errors).toEqual([]);
  expect(cards).toEqual([
    { title: 'Månelandingen', year: 1969, category: 'hendelse' },
    { title: 'Take On Me – a-ha', year: 1985, category: 'musikk', link: 'https://example.com/sang' },
    { title: 'Star Wars: Et nytt håp', year: 1977, category: 'annet' },
    { title: '1984', year: 1984, category: 'annet' },
  ]);
});

test('empty groups are allowed', () => {
  expect(parseCards('hendelser:\nmusikk: []').errors).toEqual([]);
});

test.each([
  ['missing title', 'hendelser:\n  - 1969:', 2],
  ['missing year', 'hendelser:\n  - lenke: https://a.no', 2],
  ['bad year', 'hendelser:\n  - 1969: ok\n  - nitten: Feil', 3],
  ['plain text item', 'hendelser:\n  - Månelandingen', 2],
  ['unknown category', 'musikk:\nfilmer:\n  - 1977: Star Wars', 2],
  ['unquoted colon in title', 'hendelser:\n  - 1977: Star Wars: Et nytt håp', 2],
  ['title starting with a quote', 'musikk:\n  - 1977: "Heroes" – David Bowie', 2],
  ['unsafe link', 'musikk:\n  - 1985: Sang\n    lenke: javascript:alert(1)', 3],
  ['group that is not a list', 'hendelser: Månelandingen', 1],
  ['title cut by a number sign', 'musikk:\n  - 1999: Sang #1 hit', 2],
  ['two years on one card', 'hendelser:\n  - 1969: A\n    1970: B', 3],
])('reports %s with its line', (_name, text, line) => {
  const { errors } = parseCards(text);
  expect(errors.length).toBeGreaterThan(0);
  expect(errors[0].line).toBe(line);
  expect(errors[0].message).not.toMatch(/\b(the|not allowed|unexpected)\b/i);
});

test('allows ordinary comments', () => {
  const { cards, errors } = parseCards('# Topp\nmusikk:\n  - 1999: Sang # sjekk året');
  expect(errors).toEqual([]);
  expect(cards[0].title).toBe('Sang');
});

test('checks cards from the browser', () => {
  expect(checkCard({ title: ' Bryllupet ', year: '1998', category: 'annet', link: '', extra: 1 }))
    .toEqual({ title: 'Bryllupet', year: 1998, category: 'annet' });
  for (const bad of [null, {}, { title: 'A', year: 'x', category: 'annet' }, { title: '', year: 1998, category: 'annet' },
    { title: 'A', year: 1998, category: 'film' }, { title: 'A', year: 1998, category: 'annet', link: 'javascript:alert(1)' }]) {
    expect(typeof checkCard(bad)).toBe('string');
  }
});
