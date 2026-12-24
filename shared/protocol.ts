import type { Card } from './cards';
import type { View } from './game';

/** The first message on a socket must be `hello`. Messages about a round carry the round the sender was looking at. */
export type ClientMessage =
  | { type: 'hello'; key: string }
  | { type: 'start' }
  /** `slot` is the guess in `tusen`. */
  | { type: 'lock'; round: number; slot: number }
  | { type: 'show' | 'reveal'; round: number }
  | { type: 'remove'; id: string };

/** `gone` means the session or the seat no longer exists, so the client should not reconnect. */
export type ServerMessage =
  | { type: 'state'; view: View }
  | { type: 'error'; message: string }
  | { type: 'gone' };

/** `extra` holds cards the host added in the browser. */
export type NewRoom =
  | { mode: 'tidslinje'; from: number; to: number; rounds: number; extra: Card[] }
  | { mode: 'tusen'; rounds: number };
export interface Seat { code: string; key: string }
