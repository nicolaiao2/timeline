import { parse } from 'yaml';
import type { Card } from './cards';

export const MAX_ANSWER = 1000;

/** Reads `sporsmal.yaml`. Each question becomes a card whose `year` is the answer. Throws on the first mistake. */
export function parseQuestions(text: string): Card[] {
  const list: unknown = parse(text);
  if (!Array.isArray(list)) throw new Error('Hvert spørsmål må stå på en egen linje som begynner med bindestrek.');
  return list.map((item, i) => {
    const entries = Object.entries(item ?? {});
    const [answer, title] = entries[0] ?? [];
    const where = `Spørsmål ${i + 1} (${JSON.stringify(item)})`;
    if (entries.length !== 1 || !/^\d{1,4}$/.test(answer) || Number(answer) > MAX_ANSWER) {
      throw new Error(`${where} må ha ett svar fra 0 til ${MAX_ANSWER}.`);
    }
    // YAML drops everything after ` #`, and then the question mark is gone too.
    if (typeof title !== 'string' || !title.endsWith('?') || title.length > 200) {
      throw new Error(`${where} må slutte med spørsmålstegn og ha høyst 200 tegn.`);
    }
    return { title, year: Number(answer), category: 'annet' };
  });
}
