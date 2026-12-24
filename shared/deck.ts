import { isMap, isScalar, isSeq, LineCounter, parseDocument, stringify, type Node } from 'yaml';

export type Category = 'hendelse' | 'musikk' | 'annet';
export interface Card { title: string; year: number; category: Category; link?: string }
/** `to` is null when the period follows the current year. */
export interface Deck { from: number; to: number | null; cards: Card[] }
export interface DeckError { line: number; message: string }

export const GROUPS: Record<string, Category> = { hendelser: 'hendelse', musikk: 'musikk', annet: 'annet' };
export const MAX_CARDS = 1000;

export const emptyDeck = (): Deck => ({ from: 1950, to: null, cards: [] });
export const lastYear = (deck: Deck) => deck.to ?? new Date().getFullYear();
export const inPeriod = (deck: Deck, card: Card) => card.year >= deck.from && card.year <= lastYear(deck);

function toYear(value: unknown): number | null {
  const text = String(value).trim();
  return /^\d{1,4}$/.test(text) && Number(text) > 0 ? Number(text) : null;
}

function isLink(text: string): boolean {
  try {
    return /^https?:$/.test(new URL(text).protocol);
  } catch {
    return false;
  }
}

/** Reads a deck written by hand. Callers must not save the deck when `errors` has entries. */
export function parseDeck(text: string): { deck: Deck; errors: DeckError[] } {
  const deck = emptyDeck();
  const errors: DeckError[] = [];
  const lines = new LineCounter();
  const doc = parseDocument(text, { lineCounter: lines, prettyErrors: false });
  const fail = (offset: number, message: string) => void errors.push({ line: Math.max(1, lines.linePos(offset).line), message });
  const at = (node: unknown, fallback: number) => (node as Node | null)?.range?.[0] ?? fallback;

  for (const e of doc.errors) {
    fail(e.pos[0], e.code === 'DUPLICATE_KEY'
      ? 'Samme felt står to ganger.'
      : 'Klarte ikke å lese linjen. Sjekk innrykket. Titler med kolon eller anførselstegn må ha enkle anførselstegn rundt seg.');
  }
  if (errors.length || doc.contents === null || (isScalar(doc.contents) && doc.contents.value === null)) return { deck, errors };
  if (!isMap(doc.contents)) {
    fail(at(doc.contents, 0), 'Filen må ha overskriftene hendelser, musikk eller annet.');
    return { deck, errors };
  }

  let start = 0;
  for (const { key, value } of doc.contents.items) {
    const keyAt = at(key, 0);
    const name = isScalar(key) ? String(key.value) : '';
    if (name === 'fra' || name === 'til') {
      const year = isScalar(value) ? toYear(value.value) : null;
      if (year === null) fail(keyAt, `«${name}» må være et årstall.`);
      else if (name === 'fra') deck.from = year;
      else deck.to = year;
      start = keyAt;
    } else if (Object.hasOwn(GROUPS, name)) {
      if (value === null || (isScalar(value) && value.value === null)) continue;
      if (!isSeq(value)) { fail(keyAt, `Kortene under «${name}» må stå på egne linjer som begynner med bindestrek.`); continue; }
      for (const item of value.items) readCard(item, GROUPS[name], at(item, keyAt));
    } else {
      fail(keyAt, `Kjenner ikke «${name}». Bruk hendelser, musikk eller annet.`);
    }
  }
  if (deck.from > lastYear(deck)) fail(start, '«fra» kan ikke være senere enn «til».');
  if (deck.cards.length > MAX_CARDS) fail(0, `Kortstokken kan ha høyst ${MAX_CARDS} kort.`);
  errors.sort((a, b) => a.line - b.line);
  return { deck, errors };

  function readCard(item: unknown, category: Category, itemAt: number) {
    if (!isMap(item)) return fail(itemAt, 'Kortet må ha år og tittel, for eksempel: - 1969: Månelandingen');
    let card: Card | null = null;
    let link = '';
    const before = errors.length;
    for (const { key, value } of item.items) {
      const keyAt = at(key, itemAt);
      const name = isScalar(key) ? String(key.value) : '';
      // The source keeps titles such as 007 and 1.10 as they were written.
      const content = isScalar(value) && value.value !== null
        ? String(typeof value.value === 'string' ? value.value : value.source ?? value.value).trim()
        : '';
      if (name === 'lenke') {
        if (!isLink(content) || content.length > 500) fail(keyAt, 'Lenken må begynne med https:// eller http://.');
        link = content;
        continue;
      }
      const year = toYear(name);
      // YAML drops everything after ` #`. Ordinary comments have a space after the sign.
      if (isScalar(value) && value.comment && !value.comment.startsWith(' ')) {
        fail(keyAt, 'Titler med # må ha enkle anførselstegn rundt seg.');
      } else if (year === null) fail(keyAt, `«${name}» er ikke et årstall.`);
      else if (card) fail(keyAt, 'Kortet har to årstall. Begynn hvert kort med bindestrek.');
      else if (!content) fail(keyAt, 'Kortet mangler tittel.');
      else if (content.length > 200) fail(keyAt, 'Tittelen kan ha høyst 200 tegn.');
      else card = { title: content, year, category };
    }
    if (card) deck.cards.push(link ? { ...card, link } : card);
    else if (errors.length === before) fail(itemAt, 'Kortet mangler år og tittel.');
  }
}

export function toYaml(deck: Deck): string {
  const parts = [stringify(deck.to === null ? { fra: deck.from } : { fra: deck.from, til: deck.to })];
  for (const [group, category] of Object.entries(GROUPS)) {
    const cards = deck.cards.filter((c) => c.category === category);
    if (!cards.length) continue;
    const items = cards.map((c) => new Map<number | string, string>([[c.year, c.title], ...(c.link ? [['lenke', c.link] as const] : [])]));
    parts.push(stringify({ [group]: items }, { lineWidth: 0 }));
  }
  return parts.join('\n');
}
