import { chromium } from 'playwright-core';

const URL_BASE = process.argv[2] ?? 'http://localhost:4173';
const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  args: ['--no-sandbox'],
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },       // iPhone-class portrait
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

const step = async (label, fn) => {
  try { await fn(); console.log('  ok   ' + label); }
  catch (e) { console.log('  FAIL ' + label + ' :: ' + e.message); errors.push(label + ': ' + e.message); }
};

console.log('— boot —');
await page.goto(URL_BASE + '/?dev=1', { waitUntil: 'networkidle' });
await step('title screen renders', async () => {
  await page.waitForSelector('.title-screen h1', { timeout: 5000 });
  const title = await page.textContent('.title-screen h1');
  if (!title.trim()) throw new Error('empty title');
  console.log('       title: ' + title);
});

await step('language switch to Spanish', async () => {
  await page.click('button:has-text("Español")');
  const p = await page.textContent('.title-screen p');
  if (!/Recorre|promesa/i.test(p)) throw new Error('tagline not translated: ' + p);
  console.log('       es tagline ok');
});
await step('language switch back to English', async () => {
  await page.click('button:has-text("English")');
  const p = await page.textContent('.title-screen p');
  if (!/ordinary life|methods/i.test(p)) throw new Error('tagline not English: ' + p);
});

await step('start a new journey', async () => {
  await page.click('.title-screen button:has-text("New journey")');
  await page.waitForSelector('.panel input[type=text]', { timeout: 5000 });
  await page.fill('.panel input[type=text]', 'Ana');
  await page.click('button:has-text("Begin")');
  await page.waitForSelector('.hud', { timeout: 5000 });
});

await step('HUD shows strength + objective', async () => {
  const objective = await page.textContent('.objective');
  if (!objective.trim()) throw new Error('no objective');
  console.log('       objective: ' + objective.replace(/\s+/g, ' ').trim());
});

await step('walking reveals an interact prompt', async () => {
  await page.waitForFunction(() => {
    const b = document.querySelector('.interact-btn');
    return b && !b.hidden;
  }, { timeout: 5000 });
  console.log('       prompt: ' + (await page.textContent('.interact-btn')));
});

await step('canvas is drawing', async () => {
  const painted = await page.evaluate(() => {
    const c = document.getElementById('world-canvas');
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(10, 10, 1, 1).data;
    return d[3] > 0 && (d[0] + d[1] + d[2]) > 0;
  });
  if (!painted) throw new Error('canvas blank');
});

await step('run the opening encounter and reach a choice', async () => {
  await page.click('.interact-btn');
  await page.waitForSelector('.dialogue-box', { timeout: 5000 });
  for (let i = 0; i < 6; i += 1) {
    if (await page.$('.choices .choice')) break;
    await page.click('.dialogue-box');
    await page.waitForTimeout(250);
  }
  const choices = await page.$$('.choices .choice');
  if (choices.length === 0) throw new Error('no choices offered');
  console.log('       choices offered: ' + choices.length);
});

await step('choose, see the results screen, continue', async () => {
  await page.click('.choices .choice');
  await page.waitForTimeout(300);
  for (let i = 0; i < 8; i += 1) {
    if (await page.$('.result-title')) break;
    if (await page.$('.dialogue-box')) await page.click('.dialogue-box');
    await page.waitForTimeout(250);
  }
  await page.waitForSelector('.result-title', { timeout: 5000 });
  const lines = await page.$$eval('.result-line', (n) => n.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
  console.log('       results: ' + JSON.stringify(lines).slice(0, 160));
  await page.click('.panel button:has-text("Continue")');
  await page.waitForSelector('.hud', { timeout: 5000 });
});

await step('menu opens with methods encyclopedia', async () => {
  await page.click('.hud-top button:has-text("Menu")');
  await page.waitForSelector('.menu-tabs', { timeout: 5000 });
  await page.click('.menu-tabs button:has-text("Methods")');
  const counter = await page.textContent('.menu-body .counter');
  if (!/\/\s*69/.test(counter)) throw new Error('encyclopedia total wrong: ' + counter);
  console.log('       ' + counter.trim());
  const locked = await page.$$('.card.locked');
  console.log('       hidden methods: ' + locked.length);
});

await step('scriptures + qualities tabs render', async () => {
  await page.click('.menu-tabs button:has-text("Scriptures")');
  await page.waitForSelector('.menu-body .card', { timeout: 3000 });
  await page.click('.menu-tabs button:has-text("Qualities")');
  await page.waitForSelector('.meter', { timeout: 3000 });
});

await step('switching language mid-game re-renders UI', async () => {
  await page.click('.menu-tabs button:has-text("Settings")');
  await page.click('.menu-body button:has-text("Español")');
  await page.waitForTimeout(200);
  const tabs = await page.textContent('.menu-tabs');
  if (!/Cualidades|Métodos/.test(tabs)) throw new Error('tabs not translated: ' + tabs);
  console.log('       menu in Spanish ok');
  await page.click('.menu-body button:has-text("English")');
});

await step('dev tools: method debugger computes difficulty', async () => {
  await page.click('.menu-body button:has-text("Open developer tools")');
  await page.waitForSelector('.dev-line', { timeout: 5000 });
  const lines = await page.$$eval('.dev-line', (n) => n.map((x) => x.textContent.trim()));
  const final = lines.find((l) => l.startsWith('= final difficulty'));
  if (!final) throw new Error('no difficulty breakdown');
  console.log('       ' + final);
  await page.click('.panel button:has-text("Close")');
  await page.waitForSelector('.hud', { timeout: 5000 });
});

await step('save persists across reload', async () => {
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.title-screen', { timeout: 5000 });
  const hasContinue = await page.$('button:has-text("Continue journey")');
  if (!hasContinue) throw new Error('no continue option after reload');
  await hasContinue.click();
  await page.waitForSelector('.hud', { timeout: 5000 });
  await page.click('.hud-top button:has-text("Menu")');
  await page.waitForSelector('.menu-body', { timeout: 3000 });
  const journey = await page.textContent('.menu-body');
  if (!/Ana/.test(journey)) throw new Error('player name not restored');
  console.log('       restored player: Ana');
  await page.click('.panel button:has-text("Close")');
});

await step('in-app systems test scene passes', async () => {
  await page.goto(URL_BASE + '/?test=1', { waitUntil: 'networkidle' });
  await page.waitForSelector('.panel h3', { timeout: 5000 });
  const heading = await page.textContent('.panel h3');
  console.log('       ' + heading);
  const fails = await page.$$('.delta.down');
  if (fails.length > 0) {
    const names = await page.$$eval('.card', (cards) =>
      cards.filter((c) => c.querySelector('.delta.down')).map((c) => c.querySelector('h4').textContent));
    throw new Error('failing checks: ' + names.join('; '));
  }
});

await step('tablet layout has no horizontal overflow', async () => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(URL_BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) throw new Error('page scrolls horizontally');
});

await step('small-phone layout keeps touch targets >= 44px', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(URL_BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.title-screen button', { timeout: 5000 });
  const small = await page.$$eval('.title-screen button', (btns) =>
    btns.map((b) => b.getBoundingClientRect().height).filter((h) => h < 44));
  if (small.length) throw new Error('buttons too small: ' + small.join(','));
});

await browser.close();
console.log('\nerrors: ' + errors.length);
for (const e of errors) console.log('  - ' + e);
process.exit(errors.length ? 1 : 0);
