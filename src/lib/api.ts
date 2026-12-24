import type { Card } from '../../shared/cards';
import type { NewRoom, Seat } from '../../shared/protocol';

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

/** The year of every card in `kort.yaml`. */
export const loadYears = () => call<number[]>('GET', 'years');
/** How many questions `sporsmal.yaml` has. */
export const loadQuestionCount = () => call<number>('GET', 'questions');
export const createRoom = (room: NewRoom) => call<Seat>('POST', 'room', room);
export const joinRoom = (code: string, name: string) => call<Seat>('POST', `room/${encodeURIComponent(code)}/join`, { name });

export const message = (e: unknown) => (e instanceof Error ? e.message : 'Noe gikk galt. Prøv igjen.');

const SEAT = 'tidslinje.plass';
const EXTRA = 'tidslinje.egnekort';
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
/** Cards the host has added on this device. */
export const extraCards = {
  get: (): Card[] => JSON.parse(localStorage.getItem(EXTRA) ?? '[]'),
  set: (cards: Card[]) => localStorage.setItem(EXTRA, JSON.stringify(cards)),
};
