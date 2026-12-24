import { DurableObject } from 'cloudflare:workers';
import { inPeriod, parseDeck, type Card } from '../shared/deck';
import * as game from '../shared/game';
import type { ClientMessage, ServerMessage, StoredDeck } from '../shared/protocol';

interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  DECKS: DurableObjectNamespace<DeckStore>;
}

const DAY = 24 * 60 * 60 * 1000;
const MAX_BODY = 500_000;
/** No vowels, so a code never spells a word. */
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';

const secret = () => crypto.randomUUID().replaceAll('-', '');
const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error: string, status: number) => json({ error }, status);

export class DeckStore extends DurableObject<Env> {
  read(): StoredDeck | null {
    return this.ctx.storage.kv.get<StoredDeck>('deck') ?? null;
  }

  create(yaml: string) {
    this.ctx.storage.kv.put('deck', { yaml, version: 1 } satisfies StoredDeck);
  }

  /** Returns the new version, or null when someone else has saved since `version`. */
  save(yaml: string, version: number): number | null {
    if (this.read()?.version !== version) return null;
    this.ctx.storage.kv.put('deck', { yaml, version: version + 1 } satisfies StoredDeck);
    return version + 1;
  }
}

export class Room extends DurableObject<Env> {
  private game: game.Game | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.game = ctx.storage.kv.get<game.Game>('game');
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  /** Returns the host key, or null when the code is taken. */
  async create(code: string, goal: number, cards: Card[]): Promise<string | null> {
    if (this.game) return null;
    const key = secret();
    this.game = game.newGame(code, key, goal, cards);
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
    if ('turn' in message && message.turn !== g.turn) return false;
    if (message.type === 'lock') {
      if (game.currentId(g) === viewer && g.step !== 'placing') return false;
      game.lock(g, viewer, message.slot);
      return true;
    }
    if (viewer !== 'host') return false;
    switch (message.type) {
      case 'start':
        if (g.phase !== 'lobby') return false;
        game.start(g);
        return true;
      case 'reveal':
        if (g.step === 'revealed') return false;
        game.reveal(g);
        return true;
      case 'next': game.next(g); return true;
      case 'skip': game.skip(g); return true;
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
      this.send(ws, { type: 'state', view: game.viewFor(this.game, ws.deserializeAttachment() as string, connected) });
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
  const deck = (deckId: string) => env.DECKS.get(env.DECKS.idFromName(deckId));
  const room = (code: string) => env.ROOMS.get(env.ROOMS.idFromName(code.toUpperCase()));

  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) return fail('Filen er for stor.', 413);
  const body = request.method === 'GET' ? {} : ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

  switch (route) {
    case 'POST deck': {
      const deckId = secret();
      await deck(deckId).create('');
      return json({ id: deckId });
    }
    case 'GET deck/:id': {
      const stored = await deck(id).read();
      return stored ? json(stored) : fail('Fant ikke kortstokken.', 404);
    }
    case 'PUT deck/:id': {
      const { yaml, version } = body;
      if (typeof yaml !== 'string' || yaml.length > MAX_BODY || typeof version !== 'number') return fail('Ugyldig kortstokk.', 400);
      const { errors } = parseDeck(yaml);
      if (errors.length) return fail(`Linje ${errors[0].line}: ${errors[0].message}`, 400);
      const saved = await deck(id).save(yaml, version);
      return saved === null
        ? fail('Kortstokken er endret et annet sted. Last siden på nytt før du lagrer.', 409)
        : json({ version: saved });
    }
    case 'POST room': {
      const { deckId, goal } = body;
      if (typeof deckId !== 'string' || !Number.isInteger(goal) || (goal as number) < 2 || (goal as number) > 100) {
        return fail('Antall kort for seier må være mellom 2 og 100.', 400);
      }
      const stored = await deck(deckId).read();
      if (!stored) return fail('Fant ikke kortstokken.', 404);
      const parsed = parseDeck(stored.yaml).deck;
      const cards = parsed.cards.filter((c) => inPeriod(parsed, c));
      if (cards.length < 2) return fail('Legg inn minst to kort i perioden først.', 400);
      for (let attempt = 0; attempt < 10; attempt++) {
        const code = newCode();
        const key = await room(code).create(code, goal as number, cards);
        if (key) return json({ code, key });
      }
      return fail('Fant ingen ledig kode. Prøv igjen.', 503);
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
