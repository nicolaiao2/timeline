// Plays a whole game in Chrome against a local Worker and saves screenshots in e2e/out/.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { parseCards } from '../shared/cards.ts';

const OUT = new URL('./out/', import.meta.url).pathname;
const ROOT = new URL('..', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const state = mkdtempSync(join(tmpdir(), 'tidslinje-'));
const PORT = 8799;
const url = `http://127.0.0.1:${PORT}/`;

const server = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', String(PORT), '--ip', '127.0.0.1', '--persist-to', state], {
  cwd: ROOT, stdio: 'pipe', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: state, XDG_CONFIG_HOME: state },
});
let log = '';
server.stdout.on('data', (d) => (log += d));
server.stderr.on('data', (d) => (log += d));

// The game uses the real kort.yaml. These cards are added in the browser and carry a link.
const parsed = parseCards(readFileSync(new URL('../kort.yaml', import.meta.url), 'utf8')).cards;
const OWN = { 'Mormor og morfar gifter seg': 1964, 'Hytta blir ferdig': 1988 };
const YEARS = { ...Object.fromEntries(parsed.map((c) => [c.title, c.year])), ...OWN };
const FROM = 1960;
const TO = 2000;
const expected = Object.values(YEARS).filter((y) => y >= FROM && y <= TO).length;

let browser;
try {
  for (let i = 0; !(await fetch(url).then((r) => r.ok, () => false)); i++) {
    assert(i < 150 && server.exitCode === null, `Worker did not start:\n${log}`);
    await new Promise((r) => setTimeout(r, 200));
  }
  browser = await chromium.launch({ channel: 'chrome' });
  const pages = [];
  async function phone(size = [390, 844]) {
    const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.errors = [];
    page.frames_ = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !/status of 4|ERR_INTERNET|WebSocket/.test(m.text()) && page.errors.push(m.text()));
    page.on('websocket', (ws) => ws.on('framereceived', (f) => page.frames_.push(String(f.payload))));
    page.on('dialog', (d) => d.accept());
    await page.goto(url);
    pages.push(page);
    return page;
  }
  const shot = async (page, name) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(over <= 0, `${name}: ${over}px horizontal overflow`);
    await page.screenshot({ path: `${OUT}${name}.png`, animations: 'disabled' });
  };
  const button = (page, name) => page.getByRole('button', { name });
  const middle = async (locator) => {
    const box = await locator.boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };

  const host = await phone();
  await shot(host, 'home');
  await host.getByRole('link', { name: 'Start en ny økt' }).click();
  await host.getByText(`${parsed.length} kort`).waitFor();
  await shot(host, 'new');
  await host.getByText('Legg til egne kort').click();
  for (const [title, year] of [...Object.entries(OWN), ['Feil kort', 1970]]) {
    await host.getByLabel('År', { exact: true }).fill(String(year));
    await host.getByLabel('Tittel').fill(title);
    await host.getByLabel('Lenke').fill('https://example.com/hemmelig');
    await button(host, 'Legg til').click();
    await button(host, `Endre ${title}`).waitFor();
  }
  await button(host, 'Endre Feil kort').click();
  await button(host, 'Slett').click();
  await host.reload();
  await button(host, 'Endre Hytta blir ferdig').waitFor();
  await host.getByLabel('Fra år').fill(String(FROM));
  await host.getByLabel('Til år').fill(String(TO));
  await host.getByText(`${expected} kort`).waitFor();
  await host.screenshot({ path: `${OUT}new-own-cards.png`, fullPage: true });

  await host.getByLabel('Kort for å vinne').fill('3');
  await button(host, 'Start økt').click();
  const code = (await host.locator('.bigcode').textContent()).trim();
  assert.match(code, /^[A-Z]{4}$/);

  const players = {};
  for (const [name, size] of [['Mormor', [390, 844]], ['Lag Kjellerstua', [360, 640]]]) {
    const page = await phone(size);
    await page.goto(`${url}#/spill`);
    await page.getByLabel('Kode').fill(code.toLowerCase());
    await page.getByLabel('Navn').fill(name);
    await button(page, 'Bli med').click();
    await page.getByText(`${name} (deg)`).waitFor();
    players[name] = page;
  }
  const late = await phone();
  await late.getByLabel('Kode').fill(code);
  await late.getByLabel('Navn').fill('mormor');
  await button(late, 'Bli med').click();
  await late.getByText('Navnet er tatt').waitFor();
  await host.getByText('2 har blitt med').waitFor();
  await shot(host, 'lobby');
  await button(host, 'Start spillet').click();

  let turns = 0;
  while (true) {
    await host.locator('.now, header.paper').first().waitFor();
    if (await host.getByText('Spillet er slutt').isVisible()) break;
    const line = await host.locator('.now p').first().textContent();
    const [name] = Object.keys(players).filter((n) => line.startsWith(n));
    const me = players[name];
    const other = Object.values(players).find((p) => p !== me);
    await me.getByText('Din tur').waitFor();
    const title = await me.locator('.now h1').textContent();
    assert(YEARS[title] >= FROM && YEARS[title] <= TO, `${title} is outside the period`);
    const placed = (await me.locator('li .year').allTextContents()).filter(Boolean).map(Number);
    let slot = placed.filter((y) => y < YEARS[title]).length;
    const miss = turns === 1 && placed.some((y) => y !== YEARS[title]);
    if (miss) slot = slot === 0 ? placed.length : 0;
    assert.equal(await other.getByRole('button', { name: /^Legg / }).count(), 0);
    if (turns === 0) {
      await shot(me, 'turn');
      // The phone loses the network and reloads in the middle of the turn.
      await me.context().setOffline(true);
      await me.reload().catch(() => {});
      await me.context().setOffline(false);
      await me.goto(`${url}#/spill`);
      await me.reload();
      await me.getByText('Din tur').waitFor();
    }
    assert.deepEqual(await me.locator('.span b').allTextContents(), [String(FROM), String(TO)]);
    const gap = me.getByRole('button', { name: /^Legg / }).nth(slot);
    const goal = (await gap.getAttribute('aria-label')).replace('Legg ', '');
    const where = me.locator('.where', { hasText: new RegExp(`^\\s*${goal}\\s*$`, 'i') });
    if (turns === 0) {
      await gap.click();
      await where.waitFor();
      await shot(me, 'picked');
      // The arrow keys move the card away and back.
      const [there, back] = slot === 0 ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight'];
      await me.keyboard.press(there);
      await where.waitFor({ state: 'hidden' });
      await me.keyboard.press(back);
    } else {
      const held = me.locator('.held button');
      await held.click({ trial: true });
      const [x, y] = await middle(held);
      const [goalX, goalY] = await middle(gap);
      await me.mouse.move(x, y);
      await me.mouse.down();
      await me.mouse.move(goalX, y + 20, { steps: 12 });
      await me.locator('.ghost').waitFor();
      await where.waitFor();
      if (turns === 1) await shot(me, 'dragging');
      await me.mouse.move(goalX, goalY, { steps: 6 });
      await me.mouse.up();
      await me.locator('.ghost').waitFor({ state: 'detached' });
    }
    await where.waitFor();
    await button(me, 'Lås svar').click();
    await button(host, 'Avslør').waitFor();
    if (turns === 0) await shot(host, 'host-locked');
    await button(host, 'Avslør').dblclick();
    await other.getByText(miss ? `${YEARS[title]} – feil plass` : `${YEARS[title]} – riktig!`).waitFor();
    if (turns < 2) await shot(other, miss ? 'wrong' : 'right');
    // Both taps carry the same turn, so only one may count.
    await host.locator('.bar .btn:enabled', { hasText: 'Neste' }).waitFor();
    await button(host, 'Neste').evaluate((b) => { b.click(); b.click(); });
    turns++;
    await host.waitForFunction((old) => document.querySelector('.now h1')?.textContent !== old, title);
    assert(turns < 10);
  }
  assert.equal(turns, 4, 'both players get equally many turns');
  await host.getByText('vant!').waitFor();
  assert.equal(await host.locator('.error').count(), 0);
  await host.screenshot({ path: `${OUT}result.png`, fullPage: true });

  for (const page of Object.values(players)) {
    const views = page.frames_.filter((f) => f.startsWith('{')).map((f) => JSON.parse(f).view).filter(Boolean);
    assert(views.some((v) => v.card));
    for (const v of views) if (v.card && v.step !== 'revealed') assert.equal(v.card.year, undefined);
    assert(!page.frames_.some((f) => f.includes('hemmelig')), 'the link reached a player');
  }
  const served = await Promise.all((await host.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name)))
    .filter((name) => name.endsWith('.js')).map((name) => fetch(name).then((r) => r.text())));
  assert(served.length && !served.some((js) => js.includes('Bohemian Rhapsody')), 'the answers are in the public files');
  for (const page of pages) assert.deepEqual(page.errors, []);
  console.log(`OK: ${turns} turns played`);
} catch (e) {
  console.error(log.slice(-3000));
  throw e;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const stopped = new Promise((r) => server.once('exit', r));
    server.kill();
    await stopped;
  }
  rmSync(state, { recursive: true, force: true });
}
