import type { Card } from './cards';
import type { View } from './game';

/** The first message on a socket must be `hello`. Turn messages carry the turn they were meant for. */
export type ClientMessage =
  | { type: 'hello'; key: string }
  | { type: 'start' }
  | { type: 'lock'; turn: number; slot: number }
  | { type: 'reveal' | 'next' | 'skip'; turn: number }
  | { type: 'remove'; id: string };

/** `gone` means the session or the seat no longer exists, so the client should not reconnect. */
export type ServerMessage =
  | { type: 'state'; view: View }
  | { type: 'error'; message: string }
  | { type: 'gone' };

/** `extra` holds cards the host added in the browser. */
export interface NewRoom { from: number; to: number; goal: number; extra: Card[] }
export interface Seat { code: string; key: string }
