import type { Seat, StoredDeck } from '../../shared/protocol';

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Får ikke kontakt med serveren. Sjekk nettet og prøv igjen.');
  }
  const result = await response.json().catch(() => ({ error: 'Noe gikk galt. Prøv igjen.' }));
  if (!response.ok) throw new Error(result.error);
  return result;
}

export const createDeck = () => call<{ id: string }>('POST', 'deck', {});
export const loadDeck = (id: string) => call<StoredDeck>('GET', `deck/${encodeURIComponent(id)}`);
export const saveDeck = (id: string, deck: StoredDeck) => call<{ version: number }>('PUT', `deck/${encodeURIComponent(id)}`, deck);
export const createRoom = (deckId: string, goal: number) => call<Seat>('POST', 'room', { deckId, goal });
export const joinRoom = (code: string, name: string) => call<Seat>('POST', `room/${encodeURIComponent(code)}/join`, { name });

export const message = (e: unknown) => (e instanceof Error ? e.message : 'Noe gikk galt. Prøv igjen.');

const SEAT = 'tidslinje.plass';
const DECK = 'tidslinje.kortstokk';
export const seat = {
  get: (): Seat | null => JSON.parse(localStorage.getItem(SEAT) ?? 'null'),
  set: (s: Seat) => localStorage.setItem(SEAT, JSON.stringify(s)),
  clear: () => localStorage.removeItem(SEAT),
  /** Asks before the only key to another session is replaced. */
  mayReplace: () => {
    const now = seat.get();
    return !now || confirm(`Du er allerede med i økten ${now.code}. Forlate den? Du kan ikke komme inn igjen på samme plass.`);
  },
};
/** Deck text that is not saved yet, kept so a closed page does not lose it. */
export const draftText = {
  get: (id: string) => localStorage.getItem(`tidslinje.utkast.${id}`),
  set: (id: string, text: string) => localStorage.setItem(`tidslinje.utkast.${id}`, text),
  clear: (id: string) => localStorage.removeItem(`tidslinje.utkast.${id}`),
};
export const myDeck = {
  get: () => localStorage.getItem(DECK),
  set: (id: string) => localStorage.setItem(DECK, id),
};
