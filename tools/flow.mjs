/**
 * Deeper browser flow: drives the vertical slice through the real UI,
 * including the scripture picker and the four-phase boss encounter.
 * Usage: node tools/flow.mjs [baseUrl]
 */
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:4173';
const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

const settle = () => page.waitForTimeout(180);

async function runEncounter(label, prefer = []) {
  let guard = 0;
  const taken = [];
  while (guard < 60) {
    guard += 1;
    if (await page.$('.result-title')) break;
    const choices = await page.$$('.choices .choice:not(.locked)');
    if (choices.length > 0) {
      let picked = choices[0];
      for (const wanted of prefer) {
        const match = await page.$(`.choices .choice:not(.locked):has-text("${wanted}")`);
        if (match) { picked = match; break; }
      }
      taken.push((await picked.textContent()).replace(/\s+/g, ' ').trim().slice(0, 48));
      await picked.click();
      await settle();
      continue;
    }
    if (await page.$('.dialogue-box')) {
      await page.click('.dialogue-box');
      await settle();
      continue;
    }
    break;
  }
  await page.waitForSelector('.result-title', { timeout: 5000 });
  const outcome = (await page.textContent('.result-sub')).trim();
  const lines = await page.$$eval('.result-line', (n) => n.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
  console.log(`\n${label}`);
  console.log('  chose:   ' + taken.join(' | '));
  console.log('  outcome: ' + outcome);
  console.log('  effects: ' + lines.join(', '));
  const note = await page.$('.result-note');
  if (note) console.log('  note:    ' + (await note.textContent()).trim());
  await page.click('.panel button:has-text("Continue"), .panel button:has-text("Continuar")');
  await settle();
}

async function trigger(encounterId) {
  await page.click('.hud-top button:has-text("Menu")');
  await page.waitForSelector('.menu-tabs');
  await page.click('.menu-tabs button:has-text("Settings")');
  await page.click('.menu-body button:has-text("Open developer tools")');
  await page.waitForSelector('.menu-tabs button:has-text("Encounters")');
  await page.click('.menu-tabs button:has-text("Encounters")');
  await page.waitForSelector('.card h4');
  await page.click(`.card:has-text("${encounterId}") button:has-text("Trigger")`);
  await page.waitForSelector('.dialogue-box', { timeout: 5000 });
}

await page.goto(base + '/?dev=1', { waitUntil: 'networkidle' });
await page.click('.title-screen button:has-text("New journey")');
await page.waitForSelector('.panel input[type=text]');
await page.fill('.panel input[type=text]', 'Ana');
await page.click('button:has-text("Begin")');
await page.waitForSelector('.hud');

await trigger('ENC_MORNING');
await runEncounter('Prologue — the day begins', ['Read a few verses']);

await trigger('ENC_INVITATION');
await runEncounter('Bad associations — the invitation', ['Go along with them', 'Bad Associations']);

await trigger('ENC_GATHERING');
await runEncounter('Chain stage 1 — the gathering', ['Stay', 'Excessive Entertainment']);

await trigger('ENC_MORNING_AFTER');
await runEncounter('Chain stage 2 — guilt (scripture picker)', ['Remember something you have read']);

await trigger('ENC_CLAIM');
await runEncounter('Deception — the claim', ['Check where', 'Deception']);

await trigger('ENC_RESULT');
await runEncounter('Discouragement — the result', ['Pray about it', 'Discouragement']);

await trigger('BOSS_ACCUSER');
const phases = [];
let guard = 0;
while (guard < 80) {
  guard += 1;
  if (await page.$('.result-title')) break;
  const banner = await page.$('.phase-banner span');
  if (banner) {
    const text = (await banner.textContent()).trim();
    if (text && phases[phases.length - 1] !== text) phases.push(text);
  }
  const choices = await page.$$('.choices .choice:not(.locked)');
  if (choices.length > 0) { await choices[Math.min(1, choices.length - 1)].click(); await settle(); continue; }
  if (await page.$('.dialogue-box')) { await page.click('.dialogue-box'); await settle(); continue; }
  break;
}
await page.waitForSelector('.result-title', { timeout: 5000 });
console.log('\nBoss — the voice at the end of the day');
console.log('  phases seen: ' + phases.join(' → '));
console.log('  outcome:     ' + (await page.textContent('.result-sub')).trim());
await page.click('.panel button:has-text("Continue")');
await page.waitForSelector('.hud');

await page.click('.hud-top button:has-text("Menu")');
await page.waitForSelector('.menu-tabs');
await page.click('.menu-tabs button:has-text("Methods")');
console.log('\nEncyclopedia: ' + (await page.textContent('.menu-body .counter')).trim());
await page.click('.menu-tabs button:has-text("Journey")');
const journey = await page.$$eval('.menu-body .card', (c) => c.slice(0, 3).map((x) => x.textContent.replace(/\s+/g, ' ').trim().slice(0, 90)));
console.log('Journey: ' + journey.join(' || '));

await browser.close();
console.log('\nconsole errors: ' + errors.length);
for (const e of errors) console.log('  - ' + e);
process.exit(errors.length ? 1 : 0);
