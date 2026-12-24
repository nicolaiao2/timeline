import { DurableObject } from 'cloudflare:workers';
import kort from '../kort.yaml';
import sporsmal from '../sporsmal.yaml';
import { checkCard, MAX_EXTRA, parseCards, type Card } from '../shared/cards';
import * as game from '../shared/game';
import { MAX_ANSWER, parseQuestions } from '../shared/questions';
import type { ClientMessage, ServerMessage } from '../shared/protocol';

interface Env {
  ROOMS: DurableObjectNamespace<Room>;
}

const DAY = 24 * 60 * 60 * 1000;
const MAX_BODY = 500_000;
const CARDS = parseCards(kort).cards;
const QUESTIONS = parseQuestions(sporsmal);
/** No vowels, so a code never spells a word. */
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';

const secret = () => crypto.randomUUID().replaceAll('-', '');
const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error: string, status: number) => json({ error }, status);

export class Room extends DurableObject<Env> {
  private game: game.Game | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const stored = ctx.storage.kv.get<game.Game>('game');
    // Sessions from before the shared timeline have no rounds and cannot be continued.
    if (stored?.rounds) this.game = stored;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  /** Returns the host key, or null when the code is taken. */
  async create(code: string, rounds: number, cards: Card[], from: number, to: number, mode: game.Mode): Promise<string | null> {
    if (this.game) return null;
    const key = secret();
    this.game = game.newGame(code, key, rounds, cards, from, to, mode);
    await this.changed();
    return key;
  }

  async join(name: string): Promise<{ key: string } | { error: string }> {
    if (!this.game) return { error: 'Fant ingen økt med den koden.' };
    const key = secret();
    try {
      game.join(this.game, crypto.randomUUID(), key, name);
    } catch (e) {
      if (e instanceof game.RuleError) return { error: e.message };
      throw e;
    }
    await this.changed();
    return { key };
  }

  override fetch(): Response {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    let message: ClientMessage;
    try {
      message = JSON.parse(String(raw));
    } catch {
      return ws.close(1003);
    }
    if (message?.type === 'hello') {
      const g = this.game;
      const viewer = g && (message.key === g.hostKey ? 'host' : g.players.find((p) => p.key === message.key)?.id);
      if (!viewer) return this.dismiss(ws);
      ws.serializeAttachment(viewer);
      return this.broadcast();
    }
    const viewer = ws.deserializeAttachment() as string | null;
    if (!viewer || !this.game) return this.dismiss(ws);
    try {
      if (this.apply(this.game, viewer, message)) await this.changed();
    } catch (e) {
      if (!(e instanceof game.RuleError)) throw e;
      this.send(ws, { type: 'error', message: e.message });
    }
  }

  override webSocketClose(ws: WebSocket) {
    this.broadcast(ws);
  }

  override webSocketError(ws: WebSocket) {
    this.broadcast(ws);
  }

  override async alarm() {
    for (const ws of this.ctx.getWebSockets()) this.dismiss(ws);
    this.game = undefined;
    await this.ctx.storage.deleteAll();
  }

  /** Returns false for messages that arrive too late to matter, such as the second half of a double tap. */
  private apply(g: game.Game, viewer: string, message: ClientMessage): boolean {
    if ('round' in message && message.round !== g.round) return false;
    if (message.type === 'lock') {
      if (g.step !== 'placing' || g.players.find((p) => p.id === viewer)?.answer) return false;
      game.lock(g, viewer, message.slot, Date.now());
      return true;
    }
    if (viewer !== 'host') return false;
    switch (message.type) {
      case 'start':
        if (g.phase !== 'lobby') return false;
        game.start(g);
        return true;
      case 'show':
        game.show(g, Date.now());
        return true;
      case 'reveal':
        if (g.step !== 'placing') return false;
        game.reveal(g);
        return true;
      case 'remove':
        game.remove(g, message.id);
        for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment() === message.id) this.dismiss(ws);
        return true;
      default: return false;
    }
  }

  private async changed() {
    this.ctx.storage.kv.put('game', this.game!);
    await this.ctx.storage.setAlarm(Date.now() + DAY);
    this.broadcast();
  }

  private broadcast(closing?: WebSocket) {
    if (!this.game) return;
    const sockets = this.ctx.getWebSockets().filter((ws) => ws !== closing && ws.deserializeAttachment());
    const connected = new Set(sockets.map((ws) => ws.deserializeAttachment() as string));
    for (const ws of sockets) {
      this.send(ws, { type: 'state', view: game.viewFor(this.game, ws.deserializeAttachment() as string, connected, Date.now()) });
    }
  }

  private dismiss(ws: WebSocket) {
    ws.serializeAttachment(null);
    this.send(ws, { type: 'gone' });
    try { ws.close(1000); } catch { /* already closed */ }
  }

  private send(ws: WebSocket, message: ServerMessage) {
    try { ws.send(JSON.stringify(message)); } catch { /* the close event updates the others */ }
  }
}

async function handle(request: Request, env: Env): Promise<Response> {
  const [, , kind, id, action] = new URL(request.url).pathname.split('/');
  const route = `${request.method} ${kind}${id ? '/:id' : ''}${action ? `/${action}` : ''}`;
  const room = (code: string) => env.ROOMS.get(env.ROOMS.idFromName(code.toUpperCase()));

  async function open(rounds: number, cards: Card[], from: number, to: number, mode: game.Mode) {
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = newCode();
      const key = await room(code).create(code, rounds, cards, from, to, mode);
      if (key) return json({ code, key });
    }
    return fail('Fant ingen ledig kode. Prøv igjen.', 503);
  }

  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) return fail('For mange kort.', 413);
  const body = request.method === 'GET' ? {} : ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

  switch (route) {
    // Years alone let the host see how many cards a period has without giving any answers away.
    case 'GET years':
      return json(CARDS.map((c) => c.year));
    case 'GET questions':
      return json(QUESTIONS.length);
    case 'POST room': {
      const { mode, from, to, rounds, extra } = body;
      const whole = (n: unknown, min: number, max: number): n is number => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
      if (mode === 'tusen') {
        if (!whole(rounds, 1, QUESTIONS.length)) return fail(`Antall runder må være mellom 1 og ${QUESTIONS.length}.`, 400);
        return open(rounds, QUESTIONS, 0, MAX_ANSWER, mode);
      }
      if (!whole(from, 1, 9999) || !whole(to, 1, 9999) || from > to) return fail('Fra-året kan ikke være senere enn til-året.', 400);
      if (!whole(rounds, 1, 100)) return fail('Antall runder må være mellom 1 og 100.', 400);
      if (!Array.isArray(extra) || extra.length > MAX_EXTRA) return fail(`Du kan legge til høyst ${MAX_EXTRA} egne kort.`, 400);
      const own = extra.map(checkCard);
      const problem = own.find((c) => typeof c === 'string');
      if (problem) return fail(problem, 400);
      const cards = [...CARDS, ...(own as Card[])].filter((c) => c.year >= from && c.year <= to);
      if (cards.length <= rounds) return fail(`${rounds} runder krever minst ${rounds + 1} kort, men perioden har ${cards.length}.`, 400);
      return open(rounds, cards, from, to, 'tidslinje');
    }
    case 'POST room/:id/join': {
      const result = await room(id).join(String(body.name ?? ''));
      return 'error' in result ? fail(result.error, 400) : json({ code: id.toUpperCase(), key: result.key });
    }
    case 'GET room/:id/ws':
      if (request.headers.get('Upgrade') !== 'websocket') return fail('Forventet WebSocket.', 426);
      return room(id).fetch(request);
    default:
      return fail('Finnes ikke.', 404);
  }
}

export default { fetch: handle } satisfies ExportedHandler<Env>;
