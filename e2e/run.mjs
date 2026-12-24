// Plays a whole game in Chrome against a local Worker and saves screenshots in e2e/out/.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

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

const YEARS = { Månelandingen: 1969, 'Berlinmuren faller': 1989, 'OL på Lillehammer': 1994, 'Take On Me – a-ha': 1985, 'Den første IBM PC-en': 1981, 'Star Wars: Et nytt håp': 1977, 'Euroen tas i bruk som kontanter i tolv land': 2002, 'Beatles gir ut sin første plate': 1962 };
const yaml = `fra: 1950\nhendelser:\n${Object.entries(YEARS).map(([t, y]) => `  - ${y}: '${t}'\n    lenke: https://example.com/hemmelig`).join('\n')}\n  - 1901: For gammel\n`;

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

  const host = await phone();
  await shot(host, 'home');
  await button(host, 'Lag ny kortstokk').click();
  const editor = host.getByLabel('Kortstokken som tekst');
  await editor.fill('hendelser:\n  - 1977: Star Wars: Et nytt håp');
  await host.getByText('Linje 2:').waitFor();
  assert(await button(host, 'Lagre teksten').isDisabled());
  await shot(host, 'deck-error');
  await editor.fill(yaml);
  await host.getByRole('link', { name: 'Til forsiden' }).click();
  await host.getByRole('link', { name: 'Åpne kortstokken' }).click();
  await host.getByText('ikke lagret i kortstokken').waitFor();
  await button(host, 'Lagre teksten').click();
  await host.getByText('8 kort er med').waitFor();
  await host.getByText('Utenfor perioden').waitFor();

  // A second device with the secret link. The host then saves from an outdated page.
  const pc = await phone([1280, 800]);
  await pc.goto(host.url());
  await pc.getByLabel('År', { exact: true }).fill('2010');
  await pc.getByLabel('Tittel').fill('Lagt til fra PC');
  await button(pc, 'Legg til').click();
  await pc.getByText('9 kort er med').waitFor();
  await shot(pc, 'deck-pc');
  await host.getByLabel('År', { exact: true }).fill('2011');
  await host.getByLabel('Tittel').fill('Foreldet');
  await button(host, 'Legg til').click();
  await host.getByText('endret et annet sted').waitFor();
  await host.reload();
  await button(host, 'Endre Lagt til fra PC').click();
  await button(host, 'Slett').click();
  await host.getByText('8 kort er med').waitFor();
  await host.screenshot({ path: `${OUT}deck.png`, fullPage: true });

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
    const placed = (await me.locator('li .year').allTextContents()).filter(Boolean).map(Number);
    let slot = placed.filter((y) => y < YEARS[title]).length;
    const miss = turns === 1;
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
    await me.getByRole('button', { name: /^Legg / }).nth(slot).click();
    if (turns === 0) await shot(me, 'picked');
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
