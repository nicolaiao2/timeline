// Plays a whole game of 0–1000: two players type and one uses the slider.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { play } from './setup.mjs';

await play('tusen', 8798, async ({ phone, shot, button }) => {
  const ANSWERS = Object.fromEntries(parse(readFileSync(new URL('../sporsmal.yaml', import.meta.url), 'utf8'))
    .map((q) => Object.entries(q)[0]).map(([answer, title]) => [title, Number(answer)]));
  const quiz = await phone();
  await quiz.getByRole('link', { name: 'Start 0–1000' }).click();
  await quiz.getByText(`${Object.keys(ANSWERS).length} spørsmål`).waitFor();
  await shot(quiz, 'tusen-new');
  await quiz.getByLabel('Antall runder').fill('2');
  await button(quiz, 'Start økt').click();
  const quizCode = (await quiz.locator('.bigcode').textContent()).trim();
  const guessers = [];
  for (const [name, size] of [['Tante', [390, 844]], ['Fetter', [320, 568]], ['Nevø', [390, 844]]]) {
    const page = await phone(size);
    await page.getByLabel('Kode').fill(quizCode);
    await page.getByLabel('Navn').fill(name);
    await button(page, 'Bli med').click();
    await page.getByText(`${name} (deg)`).waitFor();
    guessers.push(page);
  }
  const [tante, fetter, nevo] = guessers;
  await quiz.getByText('3 har blitt med').waitFor();
  await tante.reload();
  await tante.getByText('Tante (deg)').waitFor();
  await button(quiz, 'Start spillet').click();
  const sums = [0, 0, 0];
  for (let round = 1; round <= 2; round++) {
    await quiz.locator('.bar .btn:enabled', { hasText: 'Vis spørsmålet' }).waitFor({ timeout: 15_000 });
    if (round === 1) await shot(quiz, 'tusen-host');
    await button(quiz, 'Vis spørsmålet').click();
    await tante.getByText(`Runde ${round} av 2`).waitFor();
    const answer = ANSWERS[await tante.locator('.now h1').textContent()];
    assert(Number.isInteger(answer));
    const typed = tante.getByLabel('Svaret ditt');
    if (round === 1) {
      await shot(tante, 'tusen-empty');
      for (const bad of ['1001', '-1', '2.5']) {
        await typed.fill(bad);
        assert(await button(tante, 'Velg et tall').isDisabled(), `${bad} was accepted`);
      }
    }
    await typed.fill(String(answer));
    assert.equal(await tante.locator('input[type=range]').inputValue(), String(answer));
    await button(tante, `Lås ${answer}`).click();
    await tante.getByText(`Svaret er låst på ${answer}`).waitFor();

    await nevo.getByLabel('Svaret ditt').fill('500');
    await button(nevo, 'Lås 500').click();
    await nevo.getByText('Svaret er låst på 500').waitFor();
    sums[2] += Math.abs(500 - answer);

    const slider = fetter.locator('input[type=range]');
    const box = await slider.boundingBox();
    await fetter.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await fetter.mouse.down();
    await fetter.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 8 });
    await fetter.mouse.up();
    const dragged = Number(await fetter.getByLabel('Svaret ditt').inputValue());
    assert(dragged > 700 && dragged < 820, `the slider gave ${dragged}`);
    await button(fetter, 'Én opp').click();
    await button(fetter, 'Én opp').click();
    await button(fetter, 'Én ned').click();
    if (round === 1) await shot(fetter, 'tusen-slider');
    await button(fetter, `Lås ${dragged + 1}`).click();
    sums[1] += Math.abs(dragged + 1 - answer);
    await tante.getByText('Midt i blinken!').waitFor();
    if (round === 1) { await shot(tante, 'tusen-answer'); await shot(fetter, 'tusen-answer-small'); }
    await quiz.locator('.board').waitFor({ timeout: 10_000 });
  }
  await quiz.getByText('Tante vant!').waitFor();
  await quiz.waitForTimeout(3500);
  assert.deepEqual((await quiz.locator('.board .score').allTextContents()).map(Number), sums.sort((a, b) => a - b));
  await shot(quiz, 'tusen-result');
  for (const page of [quiz, ...guessers]) {
    for (const f of page.frames_.filter((x) => x.startsWith('{'))) {
      const v = JSON.parse(f).view;
      if (v?.card && v.step !== 'revealed') assert.equal(v.card.year, undefined);
      if (v?.next) assert.equal(v.next.year, undefined);
    }
  }
});
