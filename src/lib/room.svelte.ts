import type { View } from '../../shared/game';
import type { ClientMessage, Seat, ServerMessage } from '../../shared/protocol';

const PING_MS = 5_000;
const SILENCE_MS = 12_000;

/** Keeps one seat connected through screen locks and network loss. */
export class RoomConnection {
  view = $state.raw<View | null>(null);
  online = $state(false);
  gone = $state(false);
  error = $state('');

  #seat: Seat;
  #socket: WebSocket | null = null;
  #heard = 0;
  #timer: ReturnType<typeof setInterval>;

  constructor(seat: Seat) {
    this.#seat = seat;
    this.#timer = setInterval(() => this.#check(), PING_MS);
    document.addEventListener('visibilitychange', this.#wake);
    window.addEventListener('online', this.#wake);
    this.#connect();
  }

  send(message: ClientMessage) {
    this.error = '';
    if (this.#socket?.readyState === WebSocket.OPEN) this.#socket.send(JSON.stringify(message));
  }

  close() {
    clearInterval(this.#timer);
    document.removeEventListener('visibilitychange', this.#wake);
    window.removeEventListener('online', this.#wake);
    this.#drop();
  }

  // A socket often looks open after a phone has slept, so waking up always makes a new one.
  #wake = () => {
    if (document.visibilityState === 'visible' && !this.gone) this.#connect();
  };

  #check() {
    if (this.gone || document.visibilityState !== 'visible') return;
    if (Date.now() - this.#heard > SILENCE_MS || this.#socket?.readyState === WebSocket.CLOSED) this.#connect();
    else if (this.#socket?.readyState === WebSocket.OPEN) this.#socket.send('ping');
  }

  #drop() {
    const old = this.#socket;
    this.#socket = null;
    this.online = false;
    old?.close();
  }

  #connect() {
    this.#drop();
    this.#heard = Date.now();
    const url = new URL(`/api/room/${this.#seat.code}/ws`, location.href);
    url.protocol = url.protocol.replace('http', 'ws');
    const socket = new WebSocket(url);
    this.#socket = socket;
    socket.onopen = () => socket.send(JSON.stringify({ type: 'hello', key: this.#seat.key } satisfies ClientMessage));
    socket.onmessage = ({ data }) => {
      if (socket !== this.#socket) return;
      this.#heard = Date.now();
      if (data === 'pong') return;
      const message = JSON.parse(data) as ServerMessage;
      if (message.type === 'state') {
        this.view = message.view;
        this.error = '';
        this.online = true;
      } else if (message.type === 'error') {
        this.error = message.message;
      } else {
        this.gone = true;
        this.#drop();
      }
    };
    socket.onclose = () => {
      if (socket === this.#socket) this.online = false;
    };
  }
}

/** Keeps the screen on while a game is showing, on browsers that support it. */
export function keepAwake(): () => void {
  let lock: WakeLockSentinel | undefined;
  const ask = async () => {
    if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
  };
  document.addEventListener('visibilitychange', ask);
  void ask();
  return () => {
    document.removeEventListener('visibilitychange', ask);
    void lock?.release();
  };
}
