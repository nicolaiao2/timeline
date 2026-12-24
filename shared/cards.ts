import { isMap, isScalar, isSeq, LineCounter, parseDocument, type Node } from 'yaml';

export type Category = 'hendelse' | 'musikk' | 'annet';
export interface Card { title: string; year: number; category: Category; link?: string }
export interface CardError { line: number; message: string }

export const GROUPS: Record<string, Category> = { hendelser: 'hendelse', musikk: 'musikk', annet: 'annet' };
export const FIRST_YEAR = 1900;
export const MAX_EXTRA = 200;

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

/** Reads `kort.yaml`. */
export function parseCards(text: string): { cards: Card[]; errors: CardError[] } {
  const cards: Card[] = [];
  const errors: CardError[] = [];
  const lines = new LineCounter();
  const doc = parseDocument(text, { lineCounter: lines, prettyErrors: false });
  const fail = (offset: number, message: string) => void errors.push({ line: Math.max(1, lines.linePos(offset).line), message });
  const at = (node: unknown, fallback: number) => (node as Node | null)?.range?.[0] ?? fallback;

  for (const e of doc.errors) {
    fail(e.pos[0], e.code === 'DUPLICATE_KEY'
      ? 'Samme felt står to ganger.'
      : 'Klarte ikke å lese linjen. Sjekk innrykket. Titler med kolon eller anførselstegn må ha enkle anførselstegn rundt seg.');
  }
  if (errors.length || doc.contents === null || (isScalar(doc.contents) && doc.contents.value === null)) return { cards, errors };
  if (!isMap(doc.contents)) {
    fail(at(doc.contents, 0), 'Filen må ha overskriftene hendelser, musikk eller annet.');
    return { cards, errors };
  }

  for (const { key, value } of doc.contents.items) {
    const keyAt = at(key, 0);
    const name = isScalar(key) ? String(key.value) : '';
    if (Object.hasOwn(GROUPS, name)) {
      if (value === null || (isScalar(value) && value.value === null)) continue;
      if (!isSeq(value)) { fail(keyAt, `Kortene under «${name}» må stå på egne linjer som begynner med bindestrek.`); continue; }
      for (const item of value.items) readCard(item, GROUPS[name], at(item, keyAt));
    } else {
      fail(keyAt, `Kjenner ikke «${name}». Bruk hendelser, musikk eller annet.`);
    }
  }
  errors.sort((a, b) => a.line - b.line);
  return { cards, errors };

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
    if (card) cards.push(link ? { ...card, link } : card);
    else if (errors.length === before) fail(itemAt, 'Kortet mangler år og tittel.');
  }
}

/** Checks a card made in the browser. Returns the clean card or what is wrong with it. */
export function checkCard(raw: unknown): Card | string {
  const { title, year, category, link } = (raw ?? {}) as Record<string, unknown>;
  const text = typeof title === 'string' ? title.trim() : '';
  const wholeYear = toYear(year);
  if (wholeYear === null) return 'Skriv et årstall, for eksempel 1969.';
  if (!text) return 'Skriv en tittel.';
  if (text.length > 200) return 'Tittelen kan ha høyst 200 tegn.';
  if (!Object.values(GROUPS).includes(category as Category)) return 'Velg en kategori.';
  const card: Card = { title: text, year: wholeYear, category: category as Category };
  const address = typeof link === 'string' ? link.trim() : '';
  if (address && (address.length > 500 || !isLink(address))) return 'Lenken må begynne med https:// eller http://.';
  return address ? { ...card, link: address } : card;
}
