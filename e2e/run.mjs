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
const ROUNDS = 3;
const expected = Object.values(YEARS).filter((y) => y >= FROM && y <= TO).length;

let browser;
const pages = [];
try {
  for (let i = 0; !(await fetch(url).then((r) => r.ok, () => false)); i++) {
    assert(i < 150 && server.exitCode === null, `Worker did not start:\n${log}`);
    await new Promise((r) => setTimeout(r, 200));
  }
  browser = await chromium.launch({ channel: 'chrome' });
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

  await host.getByLabel('Antall runder').fill(String(ROUNDS));
  await button(host, 'Start økt').click();
  const code = (await host.locator('.bigcode').textContent()).trim();
  assert.match(code, /^[A-Z]{4}$/);

  const players = {};
  for (const [name, size] of [['Mormor', [390, 844]], ['Lag Kjellerstua', [360, 640]], ['Onkel', [1200, 900]]]) {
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
  await host.getByText('3 har blitt med').waitFor();
  await shot(host, 'lobby');
  await button(host, 'Start spillet').click();

  const { Mormor: mormor, 'Lag Kjellerstua': lag, Onkel: onkel } = players;
  await mormor.getByText('Gjør deg klar!').waitFor();
  await shot(host, 'host-first');
  const slotFor = async (page, title, right) => {
    const years = (await page.locator('li .year').allTextContents()).map(Number).filter(Boolean);
    const slot = years.filter((y) => y < YEARS[title]).length;
    return right ? slot : slot === 0 ? years.length : 0;
  };
  const points = async (page) => Number((await page.locator('.verdict').textContent()).match(/\+(\d+)/)?.[1] ?? 0);
  const total = { mormor: 0, lag: 0, onkel: 0 };

  for (let round = 1; round <= ROUNDS; round++) {
    // Both taps carry the same round, so only one may count.
    await host.locator('.bar .btn:enabled', { hasText: 'Vis kortet' }).waitFor({ timeout: 15_000 });
    await button(host, 'Vis kortet').evaluate((b) => { b.click(); b.click(); });
    await mormor.getByText(`Runde ${round} av ${ROUNDS}`).waitFor();
    const title = await mormor.locator('.now h1').textContent();
    assert(YEARS[title] >= FROM && YEARS[title] <= TO, `${title} is outside the period`);
    assert.deepEqual(await mormor.locator('.span b').allTextContents(), [String(FROM), String(TO)]);
    assert.equal(await host.getByRole('button', { name: /^Legg / }).count(), 0);

    if (round === 1) {
      await shot(mormor, 'round');
      // The phone loses the network and reloads in the middle of the round.
      await mormor.context().setOffline(true);
      await mormor.reload().catch(() => {});
      await mormor.context().setOffline(false);
      await mormor.goto(`${url}#/spill`);
      await mormor.reload();
      await mormor.getByText(`Runde ${round} av ${ROUNDS}`).waitFor();
    }

    // Mormor taps a plus and tries the arrow keys. She is right in the first round only.
    const gap = mormor.getByRole('button', { name: /^Legg / }).nth(await slotFor(mormor, title, round === 1));
    const goal = (await gap.getAttribute('aria-label')).replace('Legg ', '');
    const where = mormor.locator('.where', { hasText: new RegExp(`^\\s*${goal}\\s*$`, 'i') });
    await gap.click();
    await where.waitFor();
    if (round === 1) {
      const [there, back] = goal.startsWith('før') ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight'];
      await mormor.keyboard.press(there);
      await where.waitFor({ state: 'hidden' });
      await mormor.keyboard.press(back);
      await where.waitFor();
    }
    await button(mormor, 'Lås svar').click();
    await mormor.getByText('Svaret er låst').waitFor();
    await lag.locator('.players li', { hasText: 'Mormor' }).getByText('låst').waitFor();
    if (round === 1) await shot(mormor, 'locked');

    // Lag Kjellerstua drags the card, and is always right.
    const lagGap = lag.getByRole('button', { name: /^Legg / }).nth(await slotFor(lag, title, true));
    const lagGoal = (await lagGap.getAttribute('aria-label')).replace('Legg ', '');
    const lagWhere = lag.locator('.where', { hasText: new RegExp(`^\\s*${lagGoal}\\s*$`, 'i') });
    // Away from the edges, where dragging scrolls the line.
    await lagGap.evaluate((el) => el.scrollIntoView({ inline: 'center', block: 'nearest' }));
    const held = lag.locator('.held button');
    await held.click({ trial: true });
    const [x, y] = await middle(held);
    const [goalX, goalY] = await middle(lagGap);
    await lag.mouse.move(x, y);
    await lag.mouse.down();
    await lag.mouse.move(goalX, y + 20, { steps: 12 });
    await lag.locator('.ghost').waitFor();
    if (round === 2) await shot(lag, 'dragging');
    await lag.mouse.move(goalX, goalY, { steps: 6 });
    await lagWhere.waitFor();
    await lag.mouse.up();
    await lag.locator('.ghost').waitFor({ state: 'detached' });
    await lagWhere.waitFor();
    await button(lag, 'Lås svar').click();
    await host.getByText('2 av 3 har låst').waitFor();
    if (round === 2) await shot(host, 'host-round');

    // Onkel taps next to a card, then on the ruler. In the last round the host stops waiting for him.
    if (round < ROUNDS) {
      const first = onkel.locator('li:not(.held, .gap) .card').first();
      const box = await first.boundingBox();
      await onkel.mouse.click(box.x + box.width * 0.2, box.y + 30);
      const firstYear = (await onkel.locator('li:not(.held, .gap) .year').first().textContent()).trim();
      await onkel.locator('.where', { hasText: `Før ${firstYear}` }).waitFor();
      const ruler = await onkel.locator('.ruler').boundingBox();
      await onkel.mouse.click(ruler.x + ruler.width - 2, ruler.y + ruler.height / 2);
      await onkel.locator('.where', { hasText: /Etter/ }).waitFor();
      await button(onkel, 'Lås svar').click();
    } else {
      await button(host, 'Avslutt runden').click();
      await onkel.getByText('du rakk ikke å svare').waitFor();
    }

    // Nobody has pressed anything to reveal the answer.
    await lag.getByText(`${YEARS[title]} – riktig!`).waitFor();
    for (const [name, page] of Object.entries({ mormor, lag, onkel })) total[name] += await points(page);
    if (round === 1) assert(total.mormor > total.lag, 'the faster answer gives more points');
    if (round <= 2) { await mormor.waitForTimeout(900); await shot(mormor, round === 1 ? 'right' : 'wrong'); await shot(onkel, `answer-wide-${round}`); }
    for (const page of [host, mormor, lag, onkel]) await page.locator('.board').waitFor({ timeout: 10_000 });
    if (round === 2) {
      const order = () => host.locator('.board .name').allTextContents();
      assert.match((await order())[0], /Mormor/);
      await shot(host, 'board-before');
      await host.getByText(/Lag Kjellerstua klatrer forbi Mormor/).waitFor();
      await host.waitForTimeout(350);
      await host.screenshot({ path: `${OUT}board-moving.png` });
      assert.match((await order())[0], /Lag Kjellerstua/);
      await host.waitForTimeout(900);
      await shot(host, 'board-after');
      await shot(mormor, 'board-player');
      await shot(onkel, 'board-wide');
    }
  }
  await host.getByText('Lag Kjellerstua vant!').waitFor();
  await host.waitForTimeout(3500);
  const scores = await host.locator('.board .score').allTextContents();
  assert.deepEqual(scores.map(Number), Object.values(total).sort((a, b) => b - a));
  assert.equal(await host.locator('.error').count(), 0);
  await host.screenshot({ path: `${OUT}result.png`, fullPage: true });

  for (const page of Object.values(players)) {
    const views = page.frames_.filter((f) => f.startsWith('{')).map((f) => JSON.parse(f).view).filter(Boolean);
    assert(views.some((v) => v.card));
    for (const v of views) {
      if (v.card && v.step !== 'revealed') assert.equal(v.card.year, undefined);
      assert.equal(v.next, null, 'the next card reached a player');
    }
    assert(!page.frames_.some((f) => f.includes('hemmelig')), 'the link reached a player');
  }
  const served = await Promise.all((await host.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name)))
    .filter((name) => name.endsWith('.js')).map((name) => fetch(name).then((r) => r.text())));
  assert(served.length && !served.some((js) => js.includes('Bohemian Rhapsody')), 'the answers are in the public files');
  for (const page of pages) assert.deepEqual(page.errors, []);
  console.log(`OK: ${ROUNDS} rounds played`);
} catch (e) {
  for (const [i, page] of pages.entries()) await page.screenshot({ path: `${OUT}failed-${i}.png` }).catch(() => {});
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
