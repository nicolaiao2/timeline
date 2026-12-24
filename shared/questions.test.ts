import { expect, test } from 'vitest';
import sporsmal from '../sporsmal.yaml?raw';
import { parseQuestions } from './questions';

test('sporsmal.yaml is valid and has no repeated questions', () => {
  const titles = parseQuestions(sporsmal).map((q) => q.title);
  expect(titles.length).toBeGreaterThanOrEqual(10);
  expect(new Set(titles).size).toBe(titles.length);
});

test('answers may be anything from 0 to 1000', () => {
  expect(parseQuestions('- 0: Ingen?\n- 1000: Alle?').map((q) => q.year)).toEqual([0, 1000]);
});

test.each(['- 1001: For mye?', '- -1: For lite?', '- 1.5: Halvt?', '- 5: Uten spørsmålstegn', '- 5: Hvem er #1 her?', '- Bare tekst?', '- 5:', 'a: 1'])(
  'rejects %s', (text) => expect(() => parseQuestions(text)).toThrow(),
);
