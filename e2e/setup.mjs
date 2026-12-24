// Runs a play-through in Chrome against a local Worker and saves screenshots in e2e/out/.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

export const OUT = new URL('./out/', import.meta.url).pathname;
const ROOT = new URL('..', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

/** Every script needs its own port, so they can run at the same time. */
export async function play(name, port, game) {
  const url = `http://127.0.0.1:${port}/`;
  const state = mkdtempSync(join(tmpdir(), 'tidslinje-'));

  const server = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', String(port), '--ip', '127.0.0.1', '--persist-to', state], {
    cwd: ROOT, stdio: 'pipe', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: state, XDG_CONFIG_HOME: state },
  });
  let log = '';
  server.stdout.on('data', (d) => (log += d));
  server.stderr.on('data', (d) => (log += d));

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

    await game({ url, phone, shot, button });

    const page = pages[0];
    const served = await Promise.all((await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name)))
      .filter((file) => file.endsWith('.js')).map((file) => fetch(file).then((r) => r.text())));
    assert(served.length && !served.some((js) => /Bohemian Rhapsody|Lysefjorden/.test(js)), 'the answers are in the public files');
    for (const p of pages) assert.deepEqual(p.errors, []);
    console.log(`OK: ${name}`);
  } catch (e) {
    for (const [i, page] of pages.entries()) await page.screenshot({ path: `${OUT}failed-${name}-${i}.png` }).catch(() => {});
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
}
